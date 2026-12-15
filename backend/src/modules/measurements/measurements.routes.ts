import { Router } from 'express';
import { z } from 'zod';
import { MeasurementStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requireProjectScope } from '../../middleware/rbac';
import { recordAuditLog } from '../../middleware/audit';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../auth/permissions';

const router = Router();

const createMeasurementSchema = z.object({
  boqItemId: z.string().uuid(),
  reportId: z.string().uuid().optional().nullable(),
  serialNo: z.coerce.number().int().positive().optional().nullable(),
  measurementDate: z.string(),
  rfiNumber: z.string().max(100).optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  locationFrom: z.coerce.number().optional().nullable(),
  locationTo: z.coerce.number().optional().nullable(),
  side: z.string().max(50).optional().nullable(),
  nos: z.coerce.number().min(0).optional().nullable(),
  length: z.coerce.number().min(0).optional().nullable(),
  breadth: z.coerce.number().min(0).optional().nullable(),
  depth: z.coerce.number().min(0).optional().nullable(),
  quantity: z.coerce.number().min(0).optional(),
  remarks: z.string().max(300).optional().nullable(),
  clientSyncId: z.string().max(100).optional().nullable(),
});

// GET /api/measurements/projects/:projectId
router.get(
  '/projects/:projectId',
  authenticate,
  authorize(PERMISSIONS.MEASUREMENT_READ),
  requireProjectScope('projectId'),
  async (req, res) => {
    const { boqItemId, status } = req.query;
    const rows = await prisma.measurementEntry.findMany({
      where: {
        projectId: req.params.projectId,
        ...(typeof boqItemId === 'string' && boqItemId ? { boqItemId } : {}),
        ...(typeof status === 'string' && status ? { status: status as MeasurementStatus } : {}),
      },
      orderBy: [{ measurementDate: 'desc' }, { serialNo: 'asc' }],
      include: {
        boqItem: { select: { id: true, itemCode: true, description: true, unit: true, plannedQuantity: true } },
        raBill: { select: { id: true, raCode: true, raNumber: true } },
      },
    });
    res.json({ success: true, data: rows });
  }
);

// POST /api/measurements/projects/:projectId
router.post(
  '/projects/:projectId',
  authenticate,
  authorize(PERMISSIONS.MEASUREMENT_WRITE),
  requireProjectScope('projectId'),
  validate({ body: createMeasurementSchema }),
  async (req, res) => {
    const projectId = req.params.projectId;
    const body = req.body as z.infer<typeof createMeasurementSchema>;

    if (body.clientSyncId) {
      const existing = await prisma.measurementEntry.findUnique({
        where: { clientSyncId: body.clientSyncId },
      });
      if (existing) {
        res.status(200).json({ success: true, deduplicated: true, data: existing });
        return;
      }
    }

    const boqItem = await prisma.boqItem.findFirst({
      where: { id: body.boqItemId, projectId },
    });
    if (!boqItem) {
      res.status(404).json({ success: false, error: 'BOQ item not found in this project' });
      return;
    }

    // Auto-calculate quantity from dimensions if dimensions provided and explicit qty omitted
    const hasDims =
      body.nos !== undefined ||
      body.length !== undefined ||
      body.breadth !== undefined ||
      body.depth !== undefined;

    const computedQty =
      body.quantity !== undefined
        ? body.quantity
        : hasDims
          ? Math.round(
              (body.nos ?? 1) *
                (body.length ?? 1) *
                (body.breadth ?? 1) *
                (body.depth ?? 1) *
                10000
            ) / 10000
          : 0;

    if (computedQty <= 0) {
      res.status(400).json({ success: false, error: 'Computed or provided quantity must be > 0' });
      return;
    }

    const entry = await prisma.measurementEntry.create({
      data: {
        projectId,
        boqItemId: boqItem.id,
        reportId: body.reportId ?? null,
        serialNo: body.serialNo ?? null,
        measurementDate: new Date(body.measurementDate),
        rfiNumber: body.rfiNumber ?? null,
        description: body.description ?? null,
        locationFrom: body.locationFrom ?? null,
        locationTo: body.locationTo ?? null,
        side: body.side ?? null,
        nos: body.nos ?? null,
        length: body.length ?? null,
        breadth: body.breadth ?? null,
        depth: body.depth ?? null,
        quantity: computedQty,
        remarks: body.remarks ?? null,
        status: MeasurementStatus.DRAFT,
        createdById: req.auth!.userId,
        clientSyncId: body.clientSyncId ?? null,
      },
      include: {
        boqItem: { select: { itemCode: true, description: true, unit: true } },
      },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'MEASUREMENT_RECORDED',
      resourceType: 'MeasurementEntry',
      resourceId: entry.id,
      projectId,
      afterState: { itemCode: boqItem.itemCode, quantity: computedQty },
      req,
    });

    res.status(201).json({ success: true, data: entry });
  }
);

// PATCH /api/measurements/projects/:projectId/:measurementId/verify
router.patch(
  '/projects/:projectId/:measurementId/verify',
  authenticate,
  authorize(PERMISSIONS.MEASUREMENT_VERIFY),
  requireProjectScope('projectId'),
  async (req, res) => {
    const entry = await prisma.measurementEntry.findFirst({
      where: { id: req.params.measurementId, projectId: req.params.projectId },
    });
    if (!entry) {
      res.status(404).json({ success: false, error: 'Measurement entry not found' });
      return;
    }
    if (entry.status === MeasurementStatus.BILLED) {
      res.status(400).json({ success: false, error: 'Measurement already billed' });
      return;
    }

    const updated = await prisma.measurementEntry.update({
      where: { id: entry.id },
      data: {
        status: MeasurementStatus.VERIFIED,
        verifiedById: req.auth!.userId,
      },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'MEASUREMENT_VERIFIED',
      resourceType: 'MeasurementEntry',
      resourceId: entry.id,
      projectId: req.params.projectId,
      beforeState: { status: entry.status },
      afterState: { status: updated.status },
      req,
    });

    res.json({ success: true, data: updated });
  }
);

export default router;
