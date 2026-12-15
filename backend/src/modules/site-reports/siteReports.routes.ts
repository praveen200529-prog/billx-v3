import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { AttachmentType, ReportStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requireProjectScope } from '../../middleware/rbac';
import { recordAuditLog } from '../../middleware/audit';
import { validate } from '../../middleware/validate';
import { PERMISSIONS } from '../auth/permissions';

const router = Router();

export const PREDEFINED_SITE_PHRASES = [
  { id: 'concrete_done', en: 'Concrete pouring completed as per mix design', ta: 'கான்கிரீட் ஊற்றும் பணி திட்டப்படி முடிந்தது' },
  { id: 'excavation_progress', en: 'Excavation work in progress', ta: 'மண் அகழ்வு பணி நடைபெற்று வருகிறது' },
  { id: 'rain_delay', en: 'Work slowed due to rain / wet ground', ta: 'மழை காரணமாக பணி தாமதமானது' },
  { id: 'material_shortage', en: 'Material shortage reported at site', ta: 'தளத்தில் பொருட்கள் பற்றாக்குறை உள்ளது' },
  { id: 'equipment_issue', en: 'Machinery breakdown / maintenance needed', ta: 'இயந்திரம் பழுது / பராமரிப்பு தேவை' },
  { id: 'quality_ok', en: 'Quality check and slump/cube test passed', ta: 'தர சோதனை வெற்றிகரமாக முடிந்தது' },
];

const attachmentDir = path.resolve(env.UPLOAD_DIR, 'site-reports');
if (!fs.existsSync(attachmentDir)) {
  fs.mkdirSync(attachmentDir, { recursive: true });
}

const allowedMimes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
]);

const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, attachmentDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.bin';
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (allowedMimes.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported attachment MIME type: ${file.mimetype}`));
    }
  },
});

const createReportSchema = z.object({
  reportDate: z.string(),
  weather: z.string().max(60).optional().nullable(),
  summaryEn: z.string().max(2000).optional().nullable(),
  summaryTa: z.string().max(2000).optional().nullable(),
  predefinedTags: z.array(z.string()).default([]),
  status: z.enum(['DRAFT', 'SUBMITTED']).default('SUBMITTED'),
  clientSyncId: z.string().max(100).optional().nullable(),
  clientUpdatedAt: z.string().optional().nullable(),
  workEntries: z
    .array(
      z.object({
        boqItemId: z.string().uuid(),
        quantityDone: z.coerce.number().min(0),
        cycleMinutes: z.coerce.number().int().min(0).optional().nullable(),
        notes: z.string().max(500).optional().nullable(),
      })
    )
    .default([]),
});

// GET /api/site-reports/phrases
router.get('/phrases', authenticate, (_req, res) => {
  res.json({ success: true, data: PREDEFINED_SITE_PHRASES });
});

// GET /api/site-reports/projects/:projectId
router.get(
  '/projects/:projectId',
  authenticate,
  authorize(PERMISSIONS.DSR_READ),
  requireProjectScope('projectId'),
  async (req, res) => {
    const reports = await prisma.dailySiteReport.findMany({
      where: { projectId: req.params.projectId },
      orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        submittedBy: { select: { id: true, name: true, role: true } },
        approvedBy: { select: { id: true, name: true, role: true } },
        workEntries: {
          include: {
            boqItem: { select: { id: true, itemCode: true, description: true, unit: true } },
          },
        },
        attachments: true,
      },
    });
    res.json({ success: true, data: reports });
  }
);

// POST /api/site-reports/projects/:projectId
router.post(
  '/projects/:projectId',
  authenticate,
  authorize(PERMISSIONS.DSR_WRITE),
  requireProjectScope('projectId'),
  validate({ body: createReportSchema }),
  async (req, res) => {
    const projectId = req.params.projectId;
    const body = req.body as z.infer<typeof createReportSchema>;

    // Idempotent offline sync support
    if (body.clientSyncId) {
      const existing = await prisma.dailySiteReport.findUnique({
        where: { clientSyncId: body.clientSyncId },
        include: { workEntries: true, attachments: true },
      });
      if (existing) {
        res.status(200).json({ success: true, deduplicated: true, data: existing });
        return;
      }
    }

    const report = await prisma.$transaction(async (tx) => {
      const created = await tx.dailySiteReport.create({
        data: {
          projectId,
          reportDate: new Date(body.reportDate),
          weather: body.weather ?? null,
          summaryEn: body.summaryEn ?? null,
          summaryTa: body.summaryTa ?? null,
          predefinedTags: body.predefinedTags,
          status: body.status === 'DRAFT' ? ReportStatus.DRAFT : ReportStatus.SUBMITTED,
          submittedById: req.auth!.userId,
          clientSyncId: body.clientSyncId ?? null,
          clientUpdatedAt: body.clientUpdatedAt ? new Date(body.clientUpdatedAt) : null,
          workEntries: {
            create: body.workEntries.map((w) => ({
              projectId,
              boqItemId: w.boqItemId,
              quantityDone: w.quantityDone,
              cycleMinutes: w.cycleMinutes ?? null,
              notes: w.notes ?? null,
            })),
          },
        },
        include: {
          workEntries: {
            include: { boqItem: { select: { itemCode: true, description: true, unit: true } } },
          },
          attachments: true,
        },
      });

      await recordAuditLog({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'DSR_CREATED',
        resourceType: 'DailySiteReport',
        resourceId: created.id,
        projectId,
        afterState: { reportDate: body.reportDate, entries: body.workEntries.length },
        req,
        tx,
      });

      return created;
    });

    res.status(201).json({ success: true, data: report });
  }
);

// POST /api/site-reports/projects/:projectId/:reportId/attachments
router.post(
  '/projects/:projectId/:reportId/attachments',
  authenticate,
  authorize(PERMISSIONS.DSR_WRITE),
  requireProjectScope('projectId'),
  mediaUpload.single('file'),
  async (req, res) => {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Attachment file is required' });
      return;
    }

    const report = await prisma.dailySiteReport.findFirst({
      where: { id: req.params.reportId, projectId: req.params.projectId },
    });
    if (!report) {
      res.status(404).json({ success: false, error: 'Site report not found' });
      return;
    }

    const isAudio = req.file.mimetype.startsWith('audio/');
    const attachment = await prisma.mediaAttachment.create({
      data: {
        projectId: req.params.projectId,
        reportId: report.id,
        attachmentType: isAudio ? AttachmentType.VOICE_NOTE : AttachmentType.PHOTO,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        storagePath: req.file.filename,
        transcript: typeof req.body.transcript === 'string' ? req.body.transcript : null,
        createdById: req.auth!.userId,
      },
    });

    res.status(201).json({ success: true, data: attachment });
  }
);

// GET /api/site-reports/projects/:projectId/attachments/:attachmentId/file
router.get(
  '/projects/:projectId/attachments/:attachmentId/file',
  authenticate,
  authorize(PERMISSIONS.DSR_READ),
  requireProjectScope('projectId'),
  async (req, res) => {
    const attachment = await prisma.mediaAttachment.findFirst({
      where: { id: req.params.attachmentId, projectId: req.params.projectId },
    });
    if (!attachment) {
      res.status(404).json({ success: false, error: 'Attachment not found' });
      return;
    }
    const safePath = path.resolve(attachmentDir, path.basename(attachment.storagePath));
    if (!fs.existsSync(safePath)) {
      res.status(404).json({ success: false, error: 'Attachment file missing on disk' });
      return;
    }
    res.setHeader('Content-Type', attachment.mimeType);
    res.sendFile(safePath);
  }
);

// PATCH /api/site-reports/projects/:projectId/:reportId/approve
router.patch(
  '/projects/:projectId/:reportId/approve',
  authenticate,
  authorize(PERMISSIONS.DSR_APPROVE),
  requireProjectScope('projectId'),
  async (req, res) => {
    const report = await prisma.dailySiteReport.findFirst({
      where: { id: req.params.reportId, projectId: req.params.projectId },
    });
    if (!report) {
      res.status(404).json({ success: false, error: 'Site report not found' });
      return;
    }

    const updated = await prisma.dailySiteReport.update({
      where: { id: report.id },
      data: {
        status: ReportStatus.APPROVED,
        approvedById: req.auth!.userId,
        approvedAt: new Date(),
      },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'DSR_APPROVED',
      resourceType: 'DailySiteReport',
      resourceId: report.id,
      projectId: req.params.projectId,
      beforeState: { status: report.status },
      afterState: { status: updated.status },
      req,
    });

    res.json({ success: true, data: updated });
  }
);

export default router;
