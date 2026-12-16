import { Router } from 'express';
import { z } from 'zod';
import { EquipmentStatus, OwnershipType, StockMovementType } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/authenticate';
import { authorize, userHasProjectAccess } from '../../middleware/rbac';
import { validateBoqItemsInProject } from '../../middleware/projectScopeValidation';
import { recordAuditLog } from '../../middleware/audit';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../auth/permissions';
import {
  computeCompanyPoolSummary,
  computeProjectPoolMaterialSummary,
  normalizeLedgerDelta,
} from '../inventory/inventoryLedger';

const router = Router();

const companyMaterialSchema = z.object({
  code: z.string().min(1).max(50),
  name: z.string().min(2).max(200),
  nameTa: z.string().max(200).optional().nullable(),
  category: z.string().min(1).max(80),
  unit: z.string().min(1).max(20),
  standardRate: z.coerce.number().min(0).default(0),
  reorderLevel: z.coerce.number().min(0).default(0),
  openingStock: z.coerce.number().min(0).default(0),
});

const companyReceiptSchema = z.object({
  materialId: z.string().uuid(),
  quantity: z.coerce.number().positive(),
  unitRate: z.coerce.number().min(0).optional(),
  remarks: z.string().max(300).optional().nullable(),
});

const allocateMaterialSchema = z.object({
  materialId: z.string().uuid(),
  projectId: z.string().uuid(),
  quantity: z.coerce.number().positive(),
  unitRate: z.coerce.number().min(0).optional(),
  remarks: z.string().max(300).optional().nullable(),
});

const companyEquipmentSchema = z.object({
  assetCode: z.string().min(2).max(50),
  name: z.string().min(2).max(150),
  make: z.string().max(100).optional().nullable(),
  model: z.string().max(100).optional().nullable(),
  capacity: z.string().max(80).optional().nullable(),
  ownership: z.enum(['OWNED', 'RENTED']).default('OWNED'),
  hourlyRate: z.coerce.number().min(0).default(0),
  serviceIntervalHours: z.coerce.number().positive().default(250),
});

const allocateEquipmentSchema = z.object({
  projectId: z.string().uuid(),
  boqItemId: z.string().uuid().optional().nullable(),
  assignedFrom: z.string(),
  assignedTo: z.string().optional().nullable(),
  operatorName: z.string().max(120).optional().nullable(),
});

const createWorkerSchema = z.object({
  employeeCode: z.string().min(2).max(50),
  name: z.string().min(2).max(150),
  nameTa: z.string().max(150).optional().nullable(),
  skill: z.string().min(2).max(100),
  dailyWageRate: z.coerce.number().min(0),
  phone: z.string().max(20).optional().nullable(),
});

const allocateWorkerSchema = z.object({
  projectId: z.string().uuid(),
  fromDate: z.string(),
  toDate: z.string().optional().nullable(),
  assignedTask: z.string().max(200).optional().nullable(),
});

function datesOverlap(aStart: Date, aEnd: Date | null, bStart: Date, bEnd: Date | null): boolean {
  const effectiveAEnd = aEnd ? aEnd.getTime() : Number.MAX_SAFE_INTEGER;
  const effectiveBEnd = bEnd ? bEnd.getTime() : Number.MAX_SAFE_INTEGER;
  return aStart.getTime() <= effectiveBEnd && bStart.getTime() <= effectiveAEnd;
}

// ============================================================
// COMPANY MATERIAL POOL & PROJECT ALLOCATIONS
// ============================================================

router.get(
  '/materials',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_READ),
  async (_req, res) => {
    const materials = await prisma.material.findMany({
      where: { projectId: null },
      orderBy: { code: 'asc' },
      include: {
        stockLedger: {
          orderBy: { occurredAt: 'desc' },
        },
      },
    });

    const data = materials.map((m) => {
      const poolSummary = computeCompanyPoolSummary(m.stockLedger);
      return {
        id: m.id,
        code: m.code,
        name: m.name,
        nameTa: m.nameTa,
        category: m.category,
        unit: m.unit,
        standardRate: Number(m.standardRate),
        reorderLevel: Number(m.reorderLevel),
        ...poolSummary,
        lowStock: poolSummary.companyRemainingQty <= Number(m.reorderLevel),
      };
    });

    res.json({ success: true, data });
  }
);

router.post(
  '/materials',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_REQ_PO),
  validate({ body: companyMaterialSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof companyMaterialSchema>;
    const existing = await prisma.material.findFirst({
      where: { projectId: null, code: body.code.toUpperCase() },
    });
    if (existing) {
      res.status(409).json({ success: false, error: `Company material ${body.code} already exists.` });
      return;
    }

    const created = await prisma.$transaction(async (tx) => {
      const mat = await tx.material.create({
        data: {
          projectId: null,
          code: body.code.toUpperCase(),
          name: body.name,
          nameTa: body.nameTa || null,
          category: body.category,
          unit: body.unit,
          standardRate: body.standardRate,
          reorderLevel: body.reorderLevel,
        },
      });

      if (body.openingStock > 0) {
        await tx.materialStockLedger.create({
          data: {
            projectId: null,
            materialId: mat.id,
            movementType: StockMovementType.OPENING,
            quantityDelta: body.openingStock,
            unitRate: body.standardRate,
            totalCost: Math.round(body.openingStock * body.standardRate * 100) / 100,
            referenceType: 'COMPANY_OPENING',
            remarks: 'Initial company warehouse stock',
            recordedById: req.auth!.userId,
          },
        });
      }
      return mat;
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'COMPANY_MATERIAL_CREATE',
      resourceType: 'Material',
      resourceId: created.id,
      status: 'SUCCESS',
      req,
    });

    res.status(201).json({ success: true, data: created });
  }
);

router.post(
  '/materials/receipt',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_GRN_ISSUE),
  validate({ body: companyReceiptSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof companyReceiptSchema>;
    const material = await prisma.material.findFirst({
      where: { id: body.materialId, projectId: null },
    });
    if (!material) {
      res.status(404).json({ success: false, error: 'Company material not found.' });
      return;
    }

    const unitRate = body.unitRate ?? Number(material.standardRate);
    const txRow = await prisma.materialStockLedger.create({
      data: {
        projectId: null,
        materialId: material.id,
        movementType: StockMovementType.GRN_RECEIPT,
        quantityDelta: normalizeLedgerDelta(StockMovementType.GRN_RECEIPT, body.quantity),
        unitRate,
        totalCost: Math.round(body.quantity * unitRate * 100) / 100,
        referenceType: 'COMPANY_PURCHASE',
        remarks: body.remarks || 'Company warehouse purchase receipt',
        recordedById: req.auth!.userId,
      },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'COMPANY_MATERIAL_RECEIPT',
      resourceType: 'MaterialStockLedger',
      resourceId: txRow.id,
      status: 'SUCCESS',
      req,
      metadata: { materialCode: material.code, quantity: body.quantity },
    });

    res.status(201).json({ success: true, data: txRow });
  }
);

router.post(
  '/materials/allocate',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_REQ_PO),
  validate({ body: allocateMaterialSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof allocateMaterialSchema>;
    const hasAccess = await userHasProjectAccess(req.auth!.userId, req.auth!.role, body.projectId);
    if (!hasAccess) {
      res.status(403).json({ success: false, error: 'Forbidden for target project.' });
      return;
    }

    const material = await prisma.material.findFirst({
      where: { id: body.materialId, projectId: null },
      include: { stockLedger: true },
    });
    if (!material) {
      res.status(404).json({ success: false, error: 'Company material not found.' });
      return;
    }

    const companySummary = computeCompanyPoolSummary(material.stockLedger);
    if (body.quantity > companySummary.companyRemainingQty + 0.0001) {
      res.status(400).json({
        success: false,
        error: `Cannot allocate ${body.quantity} ${material.unit}: only ${companySummary.companyRemainingQty} ${material.unit} remaining in company pool.`,
      });
      return;
    }

    const rate = body.unitRate ?? (companySummary.avgUnitRate || Number(material.standardRate));
    const txRow = await prisma.materialStockLedger.create({
      data: {
        projectId: body.projectId,
        fromProjectId: null,
        toProjectId: body.projectId,
        materialId: material.id,
        movementType: StockMovementType.ALLOCATE,
        quantityDelta: normalizeLedgerDelta(StockMovementType.ALLOCATE, body.quantity),
        unitRate: rate,
        totalCost: Math.round(body.quantity * rate * 100) / 100,
        referenceType: 'POOL_ALLOCATE',
        remarks: body.remarks || 'Allocated from company pool to project',
        recordedById: req.auth!.userId,
      },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      projectId: body.projectId,
      action: 'MATERIAL_POOL_ALLOCATE',
      resourceType: 'MaterialStockLedger',
      resourceId: txRow.id,
      status: 'SUCCESS',
      req,
      metadata: { materialCode: material.code, quantity: body.quantity },
    });

    res.status(201).json({ success: true, data: txRow });
  }
);

// Undo / Reverse an inventory ledger transaction immutably (Test I)
router.post(
  '/transactions/:txId/reverse',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_GRN_ISSUE),
  async (req, res) => {
    const txId = req.params.txId;
    const orig = await prisma.materialStockLedger.findUnique({ where: { id: txId } });
    if (!orig) {
      res.status(404).json({ success: false, error: 'Ledger transaction not found.' });
      return;
    }
    if (orig.projectId) {
      const hasAccess = await userHasProjectAccess(req.auth!.userId, req.auth!.role, orig.projectId);
      if (!hasAccess) {
        res.status(403).json({ success: false, error: 'Forbidden for target project transaction.' });
        return;
      }
    }
    if (orig.isReversed || orig.movementType === StockMovementType.REVERSAL) {
      res.status(400).json({ success: false, error: 'Transaction is already reversed.' });
      return;
    }

    const reversal = await prisma.$transaction(async (tx) => {
      await tx.materialStockLedger.update({
        where: { id: orig.id },
        data: { isReversed: true },
      });

      return tx.materialStockLedger.create({
        data: {
          projectId: orig.projectId,
          fromProjectId: orig.fromProjectId,
          toProjectId: orig.toProjectId,
          materialId: orig.materialId,
          boqItemId: orig.boqItemId,
          movementType: StockMovementType.REVERSAL,
          quantityDelta: Math.round(-Number(orig.quantityDelta) * 1000) / 1000,
          unitRate: Number(orig.unitRate),
          totalCost: Math.round(-Number(orig.totalCost) * 100) / 100,
          referenceType: orig.movementType,
          reversedTransactionId: orig.id,
          remarks: `Undo / Reversal of ${orig.movementType} (${orig.id})`,
          recordedById: req.auth!.userId,
        },
      });
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      projectId: orig.projectId,
      action: 'STOCK_TRANSACTION_REVERSE',
      resourceType: 'MaterialStockLedger',
      resourceId: reversal.id,
      status: 'SUCCESS',
      req,
      beforeState: orig,
      afterState: reversal,
    });

    res.status(201).json({ success: true, data: reversal });
  }
);

router.get(
  '/transactions',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_READ),
  async (_req, res) => {
    const rows = await prisma.materialStockLedger.findMany({
      orderBy: { occurredAt: 'desc' },
      take: 200,
      include: {
        material: { select: { code: true, name: true, unit: true } },
        project: { select: { code: true, name: true } },
      },
    });
    res.json({ success: true, data: rows });
  }
);

// Helper endpoint returning project-level view of pool allocations + direct stock (Test B)
router.get(
  '/projects/:projectId/materials-summary',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_READ),
  async (req, res) => {
    const projectId = req.params.projectId;
    const hasAccess = await userHasProjectAccess(req.auth!.userId, req.auth!.role, projectId);
    if (!hasAccess) {
      res.status(403).json({ success: false, error: 'Forbidden for target project.' });
      return;
    }

    const materials = await prisma.material.findMany({
      where: {
        OR: [
          { projectId },
          {
            projectId: null,
            stockLedger: {
              some: {
                OR: [{ projectId }, { toProjectId: projectId }, { fromProjectId: projectId }],
              },
            },
          },
        ],
      },
      include: { stockLedger: true },
      orderBy: { code: 'asc' },
    });

    const data = materials.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      nameTa: m.nameTa,
      unit: m.unit,
      isCompanyPool: m.projectId === null,
      ...computeProjectPoolMaterialSummary(m.stockLedger, projectId),
    }));

    res.json({ success: true, data });
  }
);

// ============================================================
// COMPANY-WIDE FLEET / EQUIPMENT POOL & ALLOCATIONS (Test A)
// ============================================================

router.get(
  '/equipment',
  authenticate,
  authorize(PERMISSIONS.FLEET_READ),
  async (_req, res) => {
    const items = await prisma.equipment.findMany({
      where: { projectId: null },
      orderBy: { assetCode: 'asc' },
      include: {
        assignments: {
          where: { status: 'ACTIVE' },
          include: { project: { select: { id: true, code: true, name: true } } },
        },
        logs: { select: { productiveHours: true, fuelLitres: true, rentalOrOpCost: true } },
      },
    });

    const totalCount = items.length;
    let allocatedCount = 0;
    let maintenanceCount = 0;

    const data = items.map((eq) => {
      const activeAlloc = eq.assignments[0] || null;
      if (eq.status === EquipmentStatus.MAINTENANCE) maintenanceCount++;
      else if (activeAlloc) allocatedCount++;

      return {
        id: eq.id,
        assetCode: eq.assetCode,
        name: eq.name,
        make: eq.make,
        model: eq.model,
        capacity: eq.capacity,
        ownership: eq.ownership,
        hourlyRate: Number(eq.hourlyRate),
        status: eq.status,
        activeAllocation: activeAlloc,
        totalLoggedHours: eq.logs.reduce((s, l) => s + Number(l.productiveHours), 0),
      };
    });

    const unallocatedCount = totalCount - allocatedCount;
    const availableCount = Math.max(0, totalCount - allocatedCount - maintenanceCount);

    res.json({
      success: true,
      summary: {
        totalCount,
        allocatedCount,
        maintenanceCount,
        unallocatedCount,
        availableCount,
      },
      data,
    });
  }
);

router.post(
  '/equipment',
  authenticate,
  authorize(PERMISSIONS.FLEET_MANAGE),
  validate({ body: companyEquipmentSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof companyEquipmentSchema>;
    const dup = await prisma.equipment.findFirst({
      where: { projectId: null, assetCode: body.assetCode.toUpperCase() },
    });
    if (dup) {
      res.status(409).json({ success: false, error: `Asset ${body.assetCode} already exists in pool.` });
      return;
    }

    const eq = await prisma.equipment.create({
      data: {
        projectId: null,
        assetCode: body.assetCode.toUpperCase(),
        name: body.name,
        make: body.make || null,
        model: body.model || null,
        capacity: body.capacity || null,
        ownership: body.ownership as OwnershipType,
        hourlyRate: body.hourlyRate,
        serviceIntervalHours: body.serviceIntervalHours,
        nextServiceHours: body.serviceIntervalHours,
        status: EquipmentStatus.ACTIVE,
      },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'COMPANY_EQUIPMENT_CREATE',
      resourceType: 'Equipment',
      resourceId: eq.id,
      status: 'SUCCESS',
      req,
    });

    res.status(201).json({ success: true, data: eq });
  }
);

router.post(
  '/equipment/:equipmentId/allocate',
  authenticate,
  authorize(PERMISSIONS.FLEET_MANAGE),
  validate({ body: allocateEquipmentSchema }),
  async (req, res) => {
    const equipmentId = req.params.equipmentId;
    const body = req.body as z.infer<typeof allocateEquipmentSchema>;
    const hasAccess = await userHasProjectAccess(req.auth!.userId, req.auth!.role, body.projectId);
    if (!hasAccess) {
      res.status(403).json({ success: false, error: 'Forbidden for target project.' });
      return;
    }

    const eq = await prisma.equipment.findUnique({
      where: { id: equipmentId },
      include: { assignments: { where: { status: 'ACTIVE' } } },
    });
    if (!eq) {
      res.status(404).json({ success: false, error: 'Equipment not found.' });
      return;
    }
    if (eq.status === EquipmentStatus.MAINTENANCE || eq.status === EquipmentStatus.RETIRED) {
      res.status(400).json({
        success: false,
        error: `Asset ${eq.assetCode} is currently ${eq.status} and cannot be allocated.`,
      });
      return;
    }

    const reqFrom = new Date(body.assignedFrom);
    const reqTo = body.assignedTo ? new Date(body.assignedTo) : null;
    const conflict = eq.assignments.find((a) =>
      datesOverlap(new Date(a.assignedFrom), a.assignedTo ? new Date(a.assignedTo) : null, reqFrom, reqTo)
    );
    if (conflict) {
      res.status(409).json({
        success: false,
        error: `Double-booking prevented: ${eq.assetCode} is already allocated to another project during overlapping dates.`,
      });
      return;
    }

    const boqCheck = await validateBoqItemsInProject(body.projectId, [body.boqItemId]);
    if (!boqCheck.valid) {
      res.status(400).json({ success: false, error: boqCheck.error });
      return;
    }

    const alloc = await prisma.equipmentAssignment.create({
      data: {
        projectId: body.projectId,
        equipmentId: eq.id,
        boqItemId: body.boqItemId || null,
        assignedFrom: reqFrom,
        assignedTo: reqTo,
        operatorName: body.operatorName || null,
        status: 'ACTIVE',
      },
      include: { project: { select: { code: true, name: true } }, equipment: true },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      projectId: body.projectId,
      action: 'EQUIPMENT_ALLOCATE',
      resourceType: 'EquipmentAssignment',
      resourceId: alloc.id,
      status: 'SUCCESS',
      req,
    });

    res.status(201).json({ success: true, data: alloc });
  }
);

router.patch(
  '/equipment/:equipmentId/status',
  authenticate,
  authorize(PERMISSIONS.FLEET_MANAGE),
  validate({ body: z.object({ status: z.enum(['ACTIVE', 'MAINTENANCE', 'IDLE', 'RETIRED']) }) }),
  async (req, res) => {
    const equipmentId = req.params.equipmentId;
    const nextStatus = req.body.status as EquipmentStatus;
    const eq = await prisma.equipment.findUnique({ where: { id: equipmentId } });
    if (!eq) {
      res.status(404).json({ success: false, error: 'Equipment not found.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (nextStatus === EquipmentStatus.MAINTENANCE || nextStatus === EquipmentStatus.RETIRED || nextStatus === EquipmentStatus.IDLE) {
        await tx.equipmentAssignment.updateMany({
          where: { equipmentId, status: 'ACTIVE' },
          data: { status: nextStatus === EquipmentStatus.MAINTENANCE ? 'RELEASED_MAINTENANCE' : 'COMPLETED', assignedTo: new Date() },
        });
      }
      return tx.equipment.update({
        where: { id: equipmentId },
        data: { status: nextStatus },
      });
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'EQUIPMENT_STATUS_CHANGE',
      resourceType: 'Equipment',
      resourceId: equipmentId,
      status: 'SUCCESS',
      req,
      metadata: { from: eq.status, to: nextStatus },
    });

    res.json({ success: true, data: updated });
  }
);

// ============================================================
// COMPANY MANPOWER WORKER POOL & ALLOCATIONS
// ============================================================

router.get(
  '/workers',
  authenticate,
  authorize(PERMISSIONS.MANPOWER_READ),
  async (_req, res) => {
    const workers = await prisma.worker.findMany({
      orderBy: { employeeCode: 'asc' },
      include: {
        allocations: {
          where: { status: 'ACTIVE' },
          include: { project: { select: { id: true, code: true, name: true } } },
        },
      },
    });
    res.json({ success: true, data: workers });
  }
);

router.post(
  '/workers',
  authenticate,
  authorize(PERMISSIONS.MANPOWER_LOG),
  validate({ body: createWorkerSchema }),
  async (req, res) => {
    const body = req.body as z.infer<typeof createWorkerSchema>;
    const worker = await prisma.worker.create({
      data: {
        employeeCode: body.employeeCode.toUpperCase(),
        name: body.name,
        nameTa: body.nameTa || null,
        skill: body.skill,
        dailyWageRate: body.dailyWageRate,
        phone: body.phone || null,
        organizationId: req.auth!.organizationId,
      },
    });
    res.status(201).json({ success: true, data: worker });
  }
);

router.post(
  '/workers/:workerId/allocate',
  authenticate,
  authorize(PERMISSIONS.MANPOWER_LOG),
  validate({ body: allocateWorkerSchema }),
  async (req, res) => {
    const workerId = req.params.workerId;
    const body = req.body as z.infer<typeof allocateWorkerSchema>;
    const hasAccess = await userHasProjectAccess(req.auth!.userId, req.auth!.role, body.projectId);
    if (!hasAccess) {
      res.status(403).json({ success: false, error: 'Forbidden for target project.' });
      return;
    }

    const worker = await prisma.worker.findUnique({
      where: { id: workerId },
      include: { allocations: { where: { status: 'ACTIVE' } } },
    });
    if (!worker) {
      res.status(404).json({ success: false, error: 'Worker not found.' });
      return;
    }

    const reqFrom = new Date(body.fromDate);
    const reqTo = body.toDate ? new Date(body.toDate) : null;
    const overlap = worker.allocations.find((a) =>
      datesOverlap(new Date(a.fromDate), a.toDate ? new Date(a.toDate) : null, reqFrom, reqTo)
    );
    if (overlap) {
      res.status(409).json({
        success: false,
        error: `Worker ${worker.employeeCode} is already allocated during overlapping dates.`,
      });
      return;
    }

    const alloc = await prisma.$transaction(async (tx) => {
      await tx.worker.update({ where: { id: workerId }, data: { status: 'ASSIGNED' } });
      return tx.manpowerAllocation.create({
        data: {
          projectId: body.projectId,
          workerId,
          fromDate: reqFrom,
          toDate: reqTo,
          assignedTask: body.assignedTask || null,
          status: 'ACTIVE',
        },
      });
    });

    res.status(201).json({ success: true, data: alloc });
  }
);

export default router;
