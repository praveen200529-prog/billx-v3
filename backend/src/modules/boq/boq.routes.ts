import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { MeasurementStatus, ProjectType, RaBillStage } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requireProjectScope } from '../../middleware/rbac';
import { recordAuditLog } from '../../middleware/audit';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../auth/permissions';
import { getDefaultBoqSections, IS1200_UNITS, STANDARD_WORK_CATALOG } from './catalogData';
import { generateProjectBoqTemplate } from './boqTemplates';
import { BoqColumnMapping, inspectBoqColumns, parseBoqWorkbook } from './boqParser';

const router = Router();

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.originalname.toLowerCase().endsWith('.xlsx') ||
      file.mimetype.includes('spreadsheetml')
    ) {
      cb(null, true);
    } else {
      cb(new Error('Only .xlsx Excel workbooks are accepted'));
    }
  },
});

const boqItemInputSchema = z.object({
  sectionName: z.string().min(1).max(200).default('General Scope'),
  itemNo: z.coerce.number().int().positive().optional(),
  itemCode: z.string().min(1).max(60),
  dsrCode: z.string().max(40).optional().nullable(),
  description: z.string().min(1),
  unit: z.string().min(1).max(30),
  plannedQuantity: z.coerce.number().min(0),
  unitRate: z.coerce.number().min(0),
  isNonBoq: z.boolean().default(false),
  plannedStartDate: z.string().optional().nullable(),
  plannedEndDate: z.string().optional().nullable(),
});

const commitBoqSchema = z.object({
  label: z.string().min(1).max(100).default('Baseline BOQ'),
  sourceFileName: z.string().max(300).optional(),
  makeBaseline: z.boolean().default(true),
  items: z.array(boqItemInputSchema).min(1),
});

const manualSaveBoqSchema = z.object({
  label: z.string().min(1).max(100).default('Manual BOQ'),
  makeBaseline: z.boolean().default(true),
  sections: z
    .array(
      z.object({
        code: z.string().max(40).optional(),
        title: z.string().min(1).max(200),
        items: z.array(boqItemInputSchema.omit({ sectionName: true })).min(1),
      })
    )
    .min(1),
});

const columnMappingSchema = z.object({
  sheetName: z.string().optional(),
  headerRowIdx: z.coerce.number().int().min(0).optional(),
  itemNoCol: z.coerce.number().int().min(-1).optional(),
  itemCodeCol: z.coerce.number().int().min(-1).optional(),
  descriptionCol: z.coerce.number().int().min(0),
  unitCol: z.coerce.number().int().min(0),
  quantityCol: z.coerce.number().int().min(0),
  rateCol: z.coerce.number().int().min(0),
  amountCol: z.coerce.number().int().min(-1).optional(),
  sectionCol: z.coerce.number().int().min(-1).optional(),
});

async function saveBoqVersionInTransaction(params: {
  projectId: string;
  actorId: string;
  actorRole: any;
  label: string;
  sourceFileName: string | null;
  makeBaseline: boolean;
  actionName: 'BOQ_VERSION_COMMITTED' | 'BOQ_MANUAL_SAVED';
  items: Array<z.infer<typeof boqItemInputSchema>>;
  req: any;
}) {
  const { projectId, actorId, actorRole, label, sourceFileName, makeBaseline, actionName, items, req } = params;
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      boqVersions: { orderBy: { versionNumber: 'desc' } },
      contracts: { where: { contractType: 'MAIN' }, take: 1 },
    },
  });
  if (!project) {
    return null;
  }

  const hasBaseline = project.boqVersions.some((v) => v.isBaseline);
  const nextVersionNumber = (project.boqVersions[0]?.versionNumber ?? 0) + 1;
  const mainContractId = project.contracts[0]?.id ?? null;

  return prisma.$transaction(async (tx) => {
    // Deactivate previous versions (never delete or overwrite baseline)
    await tx.boqVersion.updateMany({
      where: { projectId, isActive: true },
      data: { isActive: false },
    });

    const version = await tx.boqVersion.create({
      data: {
        projectId,
        versionNumber: nextVersionNumber,
        label,
        isBaseline: !hasBaseline && makeBaseline,
        isActive: true,
        sourceFileName,
        createdById: actorId,
      },
    });

    const sectionCache = new Map<string, string>();
    let sortOrder = 1;
    const createdItems = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let sectionId = sectionCache.get(item.sectionName);
      if (!sectionId) {
        const sec = await tx.boqSection.create({
          data: {
            projectId,
            versionId: version.id,
            code: `SEC-${sortOrder}`,
            title: item.sectionName,
            sortOrder: sortOrder++,
          },
        });
        sectionId = sec.id;
        sectionCache.set(item.sectionName, sectionId);
      }

      const plannedAmount = Math.round(item.plannedQuantity * item.unitRate * 100) / 100;
      const boqItem = await tx.boqItem.create({
        data: {
          projectId,
          versionId: version.id,
          sectionId,
          contractId: mainContractId,
          itemNo: item.itemNo ?? i + 1,
          itemCode: item.itemCode,
          dsrCode: item.dsrCode ?? null,
          description: item.description,
          unit: item.unit,
          plannedQuantity: item.plannedQuantity,
          unitRate: item.unitRate,
          plannedAmount,
          isNonBoq: item.isNonBoq,
          plannedStartDate: item.plannedStartDate ? new Date(item.plannedStartDate) : project.startDate,
          plannedEndDate: item.plannedEndDate ? new Date(item.plannedEndDate) : project.endDate,
        },
      });
      createdItems.push(boqItem);

      const start = boqItem.plannedStartDate ?? project.startDate;
      const end = boqItem.plannedEndDate ?? project.endDate;
      if (start && end && start <= end) {
        const totalMonths = Math.max(
          1,
          (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
            (end.getUTCMonth() - start.getUTCMonth()) +
            1
        );
        const monthlyQty = Math.round((item.plannedQuantity / totalMonths) * 10000) / 10000;
        const monthlyAmt = Math.round((plannedAmount / totalMonths) * 100) / 100;

        let cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
        const endMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
        while (cur <= endMonth) {
          const pStart = new Date(cur);
          const pEnd = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 0));
          await tx.boqSchedule.create({
            data: {
              projectId,
              boqItemId: boqItem.id,
              periodStart: pStart,
              periodEnd: pEnd,
              plannedQty: monthlyQty,
              plannedAmount: monthlyAmt,
            },
          });
          cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1));
        }
      }
    }

    await recordAuditLog({
      actorId,
      actorRole,
      action: actionName,
      resourceType: 'BoqVersion',
      resourceId: version.id,
      projectId,
      afterState: {
        versionNumber: version.versionNumber,
        isBaseline: version.isBaseline,
        itemCount: createdItems.length,
      },
      req,
      tx,
    });

    return { version, itemCount: createdItems.length };
  });
}

// GET /api/boq/default-sections/:projectType — Project-type default BOQ sections (Test D)
router.get(
  '/default-sections/:projectType',
  authenticate,
  validate({ params: z.object({ projectType: z.nativeEnum(ProjectType) }) }),
  async (req, res) => {
    const projectType = req.params.projectType as ProjectType;
    res.json({
      success: true,
      projectType,
      data: getDefaultBoqSections(projectType),
    });
  }
);

// GET /api/boq/catalog
router.get('/catalog', authenticate, async (req, res) => {
  const projectType = req.query.projectType as ProjectType | undefined;
  const dbRows = await prisma.standardWorkCatalog.findMany({
    where: projectType ? { projectType } : undefined,
    orderBy: [{ projectType: 'asc' }, { dsrCode: 'asc' }],
  });

  const data =
    dbRows.length > 0
      ? dbRows
      : STANDARD_WORK_CATALOG.filter((c) => !projectType || c.projectType === projectType);

  res.json({ success: true, data, units: IS1200_UNITS });
});

// GET /api/boq/templates/:projectType
router.get(
  '/templates/:projectType',
  authenticate,
  validate({ params: z.object({ projectType: z.nativeEnum(ProjectType) }) }),
  async (req, res) => {
    const projectType = req.params.projectType as ProjectType;
    const buffer = await generateProjectBoqTemplate(projectType);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="BillX_V3_BOQ_Template_${projectType}.xlsx"`
    );
    res.send(buffer);
  }
);

// GET /api/boq/projects/:projectId/versions
router.get(
  '/projects/:projectId/versions',
  authenticate,
  authorize(PERMISSIONS.BOQ_READ),
  requireProjectScope('projectId'),
  async (req, res) => {
    const versions = await prisma.boqVersion.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { versionNumber: 'desc' },
      include: { _count: { select: { items: true } } },
    });
    res.json({ success: true, data: versions });
  }
);

// GET /api/boq/projects/:projectId/items
router.get(
  '/projects/:projectId/items',
  authenticate,
  authorize(PERMISSIONS.BOQ_READ),
  requireProjectScope('projectId'),
  async (req, res) => {
    const projectId = req.params.projectId;
    const rawVer = req.query.versionId;
    const requestedVersionId =
      typeof rawVer === 'string' && rawVer.trim() ? rawVer.trim() : undefined;

    const version = requestedVersionId
      ? await prisma.boqVersion.findFirst({ where: { id: requestedVersionId, projectId } })
      : await prisma.boqVersion.findFirst({
          where: { projectId, isActive: true },
          orderBy: { versionNumber: 'desc' },
        });

    if (requestedVersionId && !version) {
      res.status(404).json({ success: false, error: 'BOQ version not found for this project.' });
      return;
    }

    if (!version) {
      res.json({ success: true, version: null, data: [] });
      return;
    }

    const items = await prisma.boqItem.findMany({
      where: { projectId, versionId: version.id },
      orderBy: [{ itemNo: 'asc' }, { itemCode: 'asc' }],
      include: {
        section: { select: { id: true, code: true, title: true } },
        raBillItems: {
          include: { raBill: { select: { stage: true, raNumber: true } } },
        },
        measurements: {
          where: { raBillId: null, status: MeasurementStatus.VERIFIED },
          select: { quantity: true },
        },
      },
    });

    const normalized = items.map((item) => {
      const billedRows = item.raBillItems.filter((r) => r.raBill.stage !== RaBillStage.REJECTED);
      const qtyUptoPrev = billedRows.reduce((s, r) => s + Number(r.qtyThisBill), 0);
      const amtUptoPrev = billedRows.reduce((s, r) => s + Number(r.amtThisBill), 0);
      const qtyThisPeriod = item.measurements.reduce((s, m) => s + Number(m.quantity), 0);
      const qtyUptoDate = qtyUptoPrev + qtyThisPeriod;
      const plannedQty = Number(item.plannedQuantity);
      const unitRate = Number(item.unitRate);
      const plannedAmt = Number(item.plannedAmount);
      const amtThisPeriod = Math.round(qtyThisPeriod * unitRate * 100) / 100;
      const amtUptoDate = Math.round((amtUptoPrev + amtThisPeriod) * 100) / 100;
      const completionPct =
        plannedQty > 0 ? Math.round((qtyUptoDate / plannedQty) * 10000) / 100 : 0;

      return {
        id: item.id,
        itemNo: item.itemNo,
        itemCode: item.itemCode,
        dsrCode: item.dsrCode,
        description: item.description,
        unit: item.unit,
        section: item.section?.title ?? 'General Scope',
        plannedQuantity: plannedQty,
        unitRate,
        plannedAmount: plannedAmt,
        qtyUptoPrev,
        qtyThisPeriod,
        qtyUptoDate,
        qtyBalance: Math.round((plannedQty - qtyUptoDate) * 10000) / 10000,
        amtUptoPrev,
        amtThisPeriod,
        amtUptoDate,
        amtBalance: Math.round((plannedAmt - amtUptoDate) * 100) / 100,
        completionPct,
        isNonBoq: item.isNonBoq,
      };
    });

    res.json({ success: true, version, data: normalized });
  }
);

// POST /api/boq/projects/:projectId/inspect-columns — Inspect spreadsheet headers & preview rows for mapping UI (Test F)
router.post(
  '/projects/:projectId/inspect-columns',
  authenticate,
  authorize(PERMISSIONS.BOQ_WRITE),
  requireProjectScope('projectId'),
  memoryUpload.single('file'),
  async (req, res) => {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Excel .xlsx file is required' });
      return;
    }

    try {
      const sheet = typeof req.body?.sheetName === 'string' ? req.body.sheetName : undefined;
      const headerRow =
        req.body?.headerRowIdx !== undefined && req.body.headerRowIdx !== ''
          ? Number(req.body.headerRowIdx)
          : undefined;
      const inspection = inspectBoqColumns(
        req.file.buffer,
        sheet,
        Number.isFinite(headerRow) ? headerRow : undefined
      );
      res.json({
        success: true,
        fileName: req.file.originalname,
        data: inspection,
      });
    } catch (err) {
      res.status(400).json({
        success: false,
        error: err instanceof Error ? err.message : 'Failed to inspect Excel columns',
      });
    }
  }
);

// POST /api/boq/projects/:projectId/parse — Parse Excel without saving (supports custom column mapping)
router.post(
  '/projects/:projectId/parse',
  authenticate,
  authorize(PERMISSIONS.BOQ_WRITE),
  requireProjectScope('projectId'),
  memoryUpload.single('file'),
  async (req, res) => {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Excel .xlsx file is required' });
      return;
    }

    const project = await prisma.project.findUnique({
      where: { id: req.params.projectId },
      select: { projectType: true },
    });

    let columnMapping: BoqColumnMapping | undefined;
    if (req.body?.columnMapping) {
      try {
        const rawMapping =
          typeof req.body.columnMapping === 'string'
            ? JSON.parse(req.body.columnMapping)
            : req.body.columnMapping;
        const parsedMap = columnMappingSchema.safeParse(rawMapping);
        if (!parsedMap.success) {
          res.status(400).json({
            success: false,
            error: 'Invalid column mapping payload',
            details: parsedMap.error.flatten(),
          });
          return;
        }
        columnMapping = parsedMap.data;
      } catch {
        res.status(400).json({ success: false, error: 'Malformed columnMapping JSON' });
        return;
      }
    }

    try {
      const parsed = parseBoqWorkbook(req.file.buffer, project!.projectType, undefined, columnMapping);
      res.json({
        success: true,
        fileName: req.file.originalname,
        data: parsed,
      });
    } catch (err) {
      res.status(400).json({
        success: false,
        error: err instanceof Error ? err.message : 'Failed to parse BOQ Excel file',
      });
    }
  }
);

// POST /api/boq/projects/:projectId/commit — Save reviewed BOQ as a new version (preserving baseline)
router.post(
  '/projects/:projectId/commit',
  authenticate,
  authorize(PERMISSIONS.BOQ_WRITE),
  requireProjectScope('projectId'),
  validate({ body: commitBoqSchema }),
  async (req, res) => {
    const projectId = req.params.projectId;
    const body = req.body as z.infer<typeof commitBoqSchema>;

    const result = await saveBoqVersionInTransaction({
      projectId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      label: body.label,
      sourceFileName: body.sourceFileName ?? null,
      makeBaseline: body.makeBaseline,
      actionName: 'BOQ_VERSION_COMMITTED',
      items: body.items,
      req,
    });
    if (!result) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    res.status(201).json({ success: true, data: result });
  }
);

// POST /api/boq/projects/:projectId/manual-save — Create or replace BOQ directly via in-app Manual Editor (Test E)
router.post(
  '/projects/:projectId/manual-save',
  authenticate,
  authorize(PERMISSIONS.BOQ_WRITE),
  requireProjectScope('projectId'),
  validate({ body: manualSaveBoqSchema }),
  async (req, res) => {
    const projectId = req.params.projectId;
    const body = req.body as z.infer<typeof manualSaveBoqSchema>;
    const flattenedItems: Array<z.infer<typeof boqItemInputSchema>> = [];
    let seq = 1;
    for (const sec of body.sections) {
      for (const item of sec.items) {
        flattenedItems.push({
          ...item,
          sectionName: sec.title,
          itemNo: item.itemNo ?? seq++,
        });
      }
    }

    const result = await saveBoqVersionInTransaction({
      projectId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      label: body.label,
      sourceFileName: 'Manual In-App BOQ Editor',
      makeBaseline: body.makeBaseline,
      actionName: 'BOQ_MANUAL_SAVED',
      items: flattenedItems,
      req,
    });
    if (!result) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    res.status(201).json({ success: true, data: result });
  }
);

// POST /api/boq/projects/:projectId/versions/:versionId/lock
router.post(
  '/projects/:projectId/versions/:versionId/lock',
  authenticate,
  authorize(PERMISSIONS.BOQ_LOCK_BASELINE),
  requireProjectScope('projectId'),
  async (req, res) => {
    const version = await prisma.boqVersion.findFirst({
      where: { id: req.params.versionId, projectId: req.params.projectId },
    });
    if (!version) {
      res.status(404).json({ success: false, error: 'BOQ version not found' });
      return;
    }

    const updated = await prisma.boqVersion.update({
      where: { id: version.id },
      data: { isBaseline: true },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'BOQ_BASELINE_LOCKED',
      resourceType: 'BoqVersion',
      resourceId: version.id,
      projectId: req.params.projectId,
      afterState: updated,
      req,
    });

    res.json({ success: true, data: updated });
  }
);

export default router;
