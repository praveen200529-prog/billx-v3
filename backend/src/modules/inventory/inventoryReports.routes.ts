import { Router, Response } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { EquipmentStatus, Prisma, RequisitionStatus, StockMovementType, UserRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { authenticate } from '../../middleware/authenticate';
import { authorize, userHasProjectAccess } from '../../middleware/rbac';
import { PERMISSIONS } from '../auth/permissions';
import { computeCompanyPoolSummary, computeProjectPoolMaterialSummary, computeStockSummary } from './inventoryLedger';
import { canViewInventoryValuation, isStorekeeperFinancialRedacted } from './inventoryPermissions';

const router = Router();
const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

const REPORT_TITLES: Record<string, string> = {
  'current-stock': 'Current Stock Summary',
  'warehouse-stock': 'Warehouse-Wise Stock',
  'project-stock': 'Project-Wise Stock',
  'purchase-history': 'Material Purchase History',
  'issue-history': 'Material Issue & Allocation History',
  consumption: 'Material Consumption Report',
  returns: 'Material Return Report',
  waste: 'Material Waste Report',
  'low-stock': 'Low Stock Alert Report',
  valuation: 'Stock Valuation Report',
  'vendor-purchases': 'Vendor Purchase Report',
  ledger: 'Complete Material Movement Ledger',
  register: 'Machinery Register',
  available: 'Available Machinery',
  'project-allocation': 'Project-Wise Machinery Allocation',
  usage: 'Machinery Usage & Operating Hours',
  fuel: 'Fuel Consumption Report',
  maintenance: 'Machinery Maintenance History',
  downtime: 'Machinery Downtime Report',
  'owned-vs-hired': 'Owned vs Hired Machinery',
  cost: 'Machinery Cost Report',
};

function projectMaterialScopeWhere(projectId: string | undefined, accessibleProjectIds: string[]) {
  if (!projectId) {
    return { OR: [{ projectId: null }, { projectId: { in: accessibleProjectIds } }] };
  }
  return {
    OR: [
      { projectId },
      {
        projectId: null,
        stockLedger: {
          some: {
            isReversed: false,
            OR: [{ projectId }, { toProjectId: projectId }, { fromProjectId: projectId }],
          },
        },
      },
    ],
  };
}

function isMaterialInProjectScope(
  m: {
    projectId: string | null;
    stockLedger: Array<{
      projectId?: string | null;
      fromProjectId?: string | null;
      toProjectId?: string | null;
      isReversed?: boolean;
    }>;
  },
  projectId: string
): boolean {
  if (m.projectId === projectId) return true;
  if (m.projectId !== null) return false;
  return m.stockLedger.some(
    (l) => !l.isReversed && (l.projectId === projectId || l.toProjectId === projectId || l.fromProjectId === projectId)
  );
}

async function getAccessibleProjectIds(userId: string, role: UserRole): Promise<string[]> {
  if (role === UserRole.ADMIN) {
    const projects = await prisma.project.findMany({ select: { id: true } });
    return projects.map((p) => p.id);
  }
  const [members, investments] = await Promise.all([
    prisma.projectMember.findMany({ where: { userId }, select: { projectId: true } }),
    role === UserRole.INVESTOR
      ? prisma.investment.findMany({ where: { investor: { userId } }, select: { projectId: true } })
      : Promise.resolve([]),
  ]);
  return Array.from(new Set([...members.map((m) => m.projectId), ...investments.map((i) => i.projectId)]));
}

function buildDateRangeFilter(fromDate?: string, toDate?: string) {
  const filter: Prisma.DateTimeFilter = {};
  if (fromDate) {
    const d = new Date(fromDate);
    if (!Number.isNaN(d.getTime())) filter.gte = d;
  }
  if (toDate) {
    const d = new Date(toDate);
    if (!Number.isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      filter.lte = d;
    }
  }
  return Object.keys(filter).length > 0 ? filter : undefined;
}

async function sendExportResponse(
  res: Response,
  format: string,
  title: string,
  filePrefix: string,
  headers: string[],
  rows: Array<Record<string, unknown>>,
  keys: string[]
) {
  const fmt = format.toLowerCase();
  if (fmt === 'csv') {
    const csvRows = [
      headers,
      ...rows.map((r) => keys.map((k) => String(r[k] ?? ''))),
    ];
    const csv = csvRows.map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filePrefix}.csv"`);
    res.send(csv);
    return;
  }

  if (fmt === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Report');
    ws.addRow([title]);
    ws.addRow([]);
    ws.addRow(headers);
    ws.getRow(3).font = { bold: true };
    for (const r of rows) {
      ws.addRow(keys.map((k) => r[k] ?? ''));
    }
    const buffer = await wb.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filePrefix}.xlsx"`);
    res.send(Buffer.from(buffer));
    return;
  }

  if (fmt === 'pdf') {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c as Buffer));
    const done = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });
    doc.fontSize(14).text(title);
    doc.fontSize(8).text(`Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`);
    doc.moveDown(0.5);
    doc.fontSize(9).text(headers.join(' | '));
    doc.moveDown(0.25);
    for (const r of rows.slice(0, 150)) {
      doc.fontSize(8).text(keys.map((k) => String(r[k] ?? '')).join(' | '));
    }
    doc.end();
    const buf = await done;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filePrefix}.pdf"`);
    res.send(buf);
    return;
  }

  res.json({ success: true, title, headers, keys, count: rows.length, data: rows });
}

// ============================================================
// INVENTORY DASHBOARD KPI & ACTIVITY FEED
// ============================================================

router.get(
  '/dashboard',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_READ),
  async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : undefined;
    const warehouseId = typeof req.query.warehouseId === 'string' && req.query.warehouseId ? req.query.warehouseId : undefined;
    const materialId = typeof req.query.materialId === 'string' && req.query.materialId ? req.query.materialId : undefined;
    const equipmentId = typeof req.query.equipmentId === 'string' && req.query.equipmentId ? req.query.equipmentId : undefined;
    const movementType = typeof req.query.movementType === 'string' && req.query.movementType ? req.query.movementType : undefined;
    const statusFilter = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const dateFilter = buildDateRangeFilter(
      typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      typeof req.query.toDate === 'string' ? req.query.toDate : undefined
    );

    if (projectId) {
      const ok = await userHasProjectAccess(req.auth!.userId, req.auth!.role, projectId);
      if (!ok) {
        res.status(403).json({ success: false, error: 'Forbidden for target project.' });
        return;
      }
    }

    const accessibleProjectIds = projectId
      ? [projectId]
      : await getAccessibleProjectIds(req.auth!.userId, req.auth!.role);

    const redact = isStorekeeperFinancialRedacted(
      req.auth!.role,
      await canViewInventoryValuation(req.auth!.role)
    );

    const [rawMaterials, equipment, pendingRequisitions, recentLedger] = await Promise.all([
      prisma.material.findMany({
        where: {
          isActive: true,
          ...(materialId ? { id: materialId } : {}),
          ...(warehouseId ? { defaultWarehouseId: warehouseId } : {}),
          ...projectMaterialScopeWhere(projectId, accessibleProjectIds),
        },
        include: {
          project: { select: { id: true, code: true, name: true } },
          stockLedger: {
            where: {
              ...(warehouseId ? { OR: [{ warehouseId }, { destinationWarehouseId: warehouseId }] } : {}),
              ...(dateFilter ? { occurredAt: dateFilter } : {}),
            },
            select: {
              projectId: true,
              fromProjectId: true,
              toProjectId: true,
              movementType: true,
              quantityDelta: true,
              unitRate: true,
              totalCost: true,
              condition: true,
              isReversed: true,
            },
          },
        },
      }),
      prisma.equipment.findMany({
        where: {
          isActive: true,
          ...(equipmentId ? { id: equipmentId } : {}),
          ...(statusFilter ? { status: statusFilter as EquipmentStatus } : {}),
          ...(warehouseId ? { currentWarehouseId: warehouseId } : {}),
          ...(projectId
            ? { OR: [{ projectId }, { assignments: { some: { projectId, status: 'ACTIVE' } } }] }
            : { OR: [{ projectId: null }, { projectId: { in: accessibleProjectIds } }] }),
        },
        include: {
          assignments: {
            where: { status: 'ACTIVE' },
            include: { project: { select: { id: true, code: true, name: true } } },
          },
        },
      }),
      prisma.purchaseRequisition.findMany({
        where: {
          status: RequisitionStatus.PENDING,
          projectId: { in: accessibleProjectIds },
        },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          project: { select: { code: true, name: true } },
          items: { include: { material: { select: { code: true, name: true, unit: true } } } },
        },
      }),
      prisma.materialStockLedger.findMany({
        where: {
          isReversed: false,
          ...(materialId ? { materialId } : {}),
          ...(movementType ? { movementType: movementType as StockMovementType } : {}),
          ...(dateFilter ? { occurredAt: dateFilter } : {}),
          ...(warehouseId ? { OR: [{ warehouseId }, { destinationWarehouseId: warehouseId }] } : {}),
          ...(projectId
            ? { OR: [{ projectId }, { fromProjectId: projectId }, { toProjectId: projectId }] }
            : { OR: [{ projectId: null }, { projectId: { in: accessibleProjectIds } }] }),
        },
        orderBy: { occurredAt: 'desc' },
        take: 80,
        include: {
          material: { select: { code: true, name: true, unit: true } },
          project: { select: { code: true, name: true } },
          warehouse: { select: { code: true, name: true } },
          destinationWarehouse: { select: { code: true, name: true } },
        },
      }),
    ]);

    const materials =
      projectId && !warehouseId && !dateFilter
        ? rawMaterials.filter((m) => isMaterialInProjectScope(m, projectId))
        : rawMaterials;

    let totalStockQty = 0;
    let totalStockValue = 0;
    const lowStockAlerts: Array<{
      materialId: string;
      code: string;
      name: string;
      unit: string;
      projectCode: string;
      remainingQty: number;
      reorderLevel: number;
    }> = [];

    for (const m of materials) {
      let qty = 0;
      let rate = Number(m.standardRate);
      if (m.projectId === null && !projectId) {
        const ps = computeCompanyPoolSummary(m.stockLedger);
        qty = Math.max(0, ps.companyRemainingQty);
        if (ps.avgUnitRate > 0) rate = ps.avgUnitRate;
      } else if (m.projectId === null && projectId) {
        const pp = computeProjectPoolMaterialSummary(m.stockLedger, projectId);
        qty = Math.max(0, pp.remainingQty);
      } else if (m.projectId) {
        const ss = computeStockSummary(m.stockLedger.filter((l) => l.projectId === m.projectId));
        qty = Math.max(0, ss.currentStock);
        if (ss.avgUnitRate > 0) rate = ss.avgUnitRate;
      }
      totalStockQty += qty;
      totalStockValue += qty * rate;

      const reorder = Number(m.reorderLevel);
      if (reorder > 0 && qty <= reorder) {
        lowStockAlerts.push({
          materialId: m.id,
          code: m.code,
          name: m.name,
          unit: m.unit,
          projectCode: m.project?.code || 'COMPANY_POOL',
          remainingQty: r3(qty),
          reorderLevel: r3(reorder),
        });
      }
    }

    const totalMachineryAssets = equipment.length;
    const maintenanceMachinery = equipment.filter((e) => e.status === EquipmentStatus.MAINTENANCE).length;
    const allocatedMachinery = equipment.filter(
      (e) => e.status !== EquipmentStatus.MAINTENANCE && e.assignments.length > 0
    ).length;
    const availableMachinery = equipment.filter(
      (e) => e.status === EquipmentStatus.ACTIVE && e.assignments.length === 0
    ).length;

    const mapLedger = (rows: typeof recentLedger) =>
      rows.map((r) => ({
        ...r,
        quantityDelta: Number(r.quantityDelta),
        unitRate: redact ? null : Number(r.unitRate),
        totalCost: redact ? null : Number(r.totalCost),
      }));

    res.json({
      success: true,
      financialRedacted: redact,
      data: {
        kpis: {
          totalMaterialItems: materials.length,
          totalMaterialStockQty: r3(totalStockQty),
          totalMaterialStockValue: redact ? null : r2(totalStockValue),
          totalMachineryAssets,
          availableMachinery,
          allocatedMachinery,
          maintenanceMachinery,
          lowStockAlertsCount: lowStockAlerts.length,
          pendingRequisitionsCount: pendingRequisitions.length,
        },
        lowStockAlerts,
        pendingRequisitions,
        recentInTransactions: mapLedger(
          recentLedger.filter((r) =>
            r.movementType === StockMovementType.GRN_RECEIPT ||
            r.movementType === StockMovementType.OPENING ||
            r.movementType === StockMovementType.SITE_RECEIPT
          )
        ).slice(0, 15),
        recentOutTransactions: mapLedger(
          recentLedger.filter((r) =>
            r.movementType === StockMovementType.ALLOCATE ||
            r.movementType === StockMovementType.SITE_ISSUE ||
            r.movementType === StockMovementType.WASTE
          )
        ).slice(0, 15),
        recentReturns: mapLedger(
          recentLedger.filter((r) => r.movementType === StockMovementType.RETURN)
        ).slice(0, 15),
        recentTransfers: mapLedger(
          recentLedger.filter((r) => r.movementType === StockMovementType.TRANSFER)
        ).slice(0, 15),
        filteredTransactions: mapLedger(recentLedger),
      },
    });
  }
);

// ============================================================
// MATERIALS REPORTS & EXPORTS (CSV / XLSX / PDF)
// ============================================================

router.get(
  '/materials',
  authenticate,
  authorize(PERMISSIONS.INVENTORY_READ),
  async (req, res) => {
    const reportType = String(req.query.reportType || 'current-stock');
    const format = String(req.query.format || 'json');
    const projectId = typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : undefined;
    const warehouseId = typeof req.query.warehouseId === 'string' && req.query.warehouseId ? req.query.warehouseId : undefined;
    const materialId = typeof req.query.materialId === 'string' && req.query.materialId ? req.query.materialId : undefined;
    const vendorId = typeof req.query.vendorId === 'string' && req.query.vendorId ? req.query.vendorId : undefined;
    const dateFilter = buildDateRangeFilter(
      typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      typeof req.query.toDate === 'string' ? req.query.toDate : undefined
    );

    if (projectId) {
      const ok = await userHasProjectAccess(req.auth!.userId, req.auth!.role, projectId);
      if (!ok) {
        res.status(403).json({ success: false, error: 'Forbidden for target project.' });
        return;
      }
    }

    const accessibleProjectIds = projectId
      ? [projectId]
      : await getAccessibleProjectIds(req.auth!.userId, req.auth!.role);
    const redact = isStorekeeperFinancialRedacted(
      req.auth!.role,
      await canViewInventoryValuation(req.auth!.role)
    );
    const val = (v: number | string) => (redact ? 'REDACTED' : v);

    if (reportType === 'vendor-purchases' || reportType === 'purchase-history') {
      const grns = await prisma.goodsReceiptNote.findMany({
        where: {
          status: { not: 'REVERSED' },
          ...(vendorId ? { vendorId } : {}),
          ...(warehouseId ? { warehouseId } : {}),
          ...(dateFilter ? { receivedDate: dateFilter } : {}),
          ...(projectId ? { projectId } : { OR: [{ projectId: null }, { projectId: { in: accessibleProjectIds } }] }),
        },
        orderBy: { receivedDate: 'desc' },
        include: {
          vendor: { select: { name: true, gstNumber: true } },
          project: { select: { code: true, name: true } },
          warehouse: { select: { name: true } },
          items: {
            ...(materialId ? { where: { materialId } } : {}),
            include: { material: { select: { code: true, name: true, unit: true } } },
          },
        },
      });
      const flatRows = grns.flatMap((g) =>
        g.items.map((it) => ({
          date: g.receivedDate.toISOString().slice(0, 10),
          grnNumber: g.grnNumber,
          invoiceNumber: g.invoiceNumber || '',
          vendor: g.vendor.name,
          destination: g.project?.code || g.warehouse?.name || 'Central',
          materialCode: it.itemCodeSnapshot || it.material.code,
          materialName: it.descriptionSnapshot || it.material.name,
          acceptedQty: Number(it.acceptedQty),
          rejectedQty: Number(it.rejectedQty),
          unit: it.unitSnapshot || it.material.unit,
          rate: val(Number(it.unitRate)),
          gstAmount: val(Number(it.gstAmount)),
          totalAmount: val(Number(it.totalAmount)),
        }))
      );
      await sendExportResponse(
        res,
        format,
        `BillX Material ${reportType === 'vendor-purchases' ? 'Vendor Purchase' : 'Purchase History'} Report`,
        `BillX_${reportType}`,
        ['Date', 'GRN #', 'Invoice #', 'Vendor', 'Destination', 'Code', 'Material', 'Accepted', 'Rejected', 'Unit', 'Rate', 'GST', 'Total'],
        flatRows,
        ['date', 'grnNumber', 'invoiceNumber', 'vendor', 'destination', 'materialCode', 'materialName', 'acceptedQty', 'rejectedQty', 'unit', 'rate', 'gstAmount', 'totalAmount']
      );
      return;
    }

    if (
      reportType === 'ledger' ||
      reportType === 'issue-history' ||
      reportType === 'consumption' ||
      reportType === 'returns' ||
      reportType === 'waste'
    ) {
      const typeMap: Record<string, StockMovementType[]> = {
        'issue-history': [StockMovementType.ALLOCATE, StockMovementType.TRANSFER],
        consumption: [StockMovementType.SITE_ISSUE],
        returns: [StockMovementType.RETURN],
        waste: [StockMovementType.WASTE],
      };
      const rows = await prisma.materialStockLedger.findMany({
        where: {
          isReversed: false,
          ...(materialId ? { materialId } : {}),
          ...(typeMap[reportType] ? { movementType: { in: typeMap[reportType] } } : {}),
          ...(warehouseId ? { OR: [{ warehouseId }, { destinationWarehouseId: warehouseId }] } : {}),
          ...(dateFilter ? { occurredAt: dateFilter } : {}),
          ...(projectId
            ? { OR: [{ projectId }, { fromProjectId: projectId }, { toProjectId: projectId }] }
            : { OR: [{ projectId: null }, { projectId: { in: accessibleProjectIds } }] }),
        },
        orderBy: { occurredAt: 'desc' },
        take: 500,
        include: {
          material: { select: { code: true, name: true, unit: true } },
          project: { select: { code: true } },
          warehouse: { select: { name: true } },
        },
      });
      const out = rows.map((r) => ({
        date: r.occurredAt.toISOString().slice(0, 10),
        type: r.movementType,
        voucher: r.voucherNumber || r.referenceId || '',
        scope: r.project?.code || r.warehouse?.name || 'COMPANY_POOL',
        materialCode: r.materialCodeSnapshot || r.material.code,
        materialName: r.materialNameSnapshot || r.material.name,
        qtyDelta: Number(r.quantityDelta),
        unit: r.unitSnapshot || r.material.unit,
        rate: val(Number(r.unitRate)),
        totalCost: val(Number(r.totalCost)),
        remarks: r.remarks || '',
      }));
      await sendExportResponse(
        res,
        format,
        REPORT_TITLES[reportType] || `Material Report (${reportType})`,
        `BillX_Material_${reportType}`,
        ['Date', 'Type', 'Voucher', 'Project/Warehouse', 'Code', 'Material', 'Qty Delta', 'Unit', 'Rate', 'Value', 'Remarks'],
        out,
        ['date', 'type', 'voucher', 'scope', 'materialCode', 'materialName', 'qtyDelta', 'unit', 'rate', 'totalCost', 'remarks']
      );
      return;
    }

    // Stock summaries: current-stock | warehouse-stock | project-stock | low-stock | valuation
    const rawMaterials = await prisma.material.findMany({
      where: {
        isActive: true,
        ...(materialId ? { id: materialId } : {}),
        ...(warehouseId ? { defaultWarehouseId: warehouseId } : {}),
        ...projectMaterialScopeWhere(projectId, accessibleProjectIds),
      },
      orderBy: { code: 'asc' },
      include: {
        project: { select: { code: true, name: true } },
        defaultWarehouse: { select: { name: true } },
        stockLedger: {
          where: {
            ...(warehouseId ? { OR: [{ warehouseId }, { destinationWarehouseId: warehouseId }] } : {}),
            ...(dateFilter ? { occurredAt: dateFilter } : {}),
          },
          select: {
            projectId: true,
            fromProjectId: true,
            toProjectId: true,
            movementType: true,
            quantityDelta: true,
            unitRate: true,
            totalCost: true,
            condition: true,
            isReversed: true,
          },
        },
      },
    });

    const materials =
      projectId && !warehouseId && !dateFilter
        ? rawMaterials.filter((m) => isMaterialInProjectScope(m, projectId))
        : rawMaterials;

    const summaryRows = materials
      .map((m) => {
        const isPool = m.projectId === null;
        let qty = 0;
        let avgRate = Number(m.standardRate);
        if (isPool && projectId && reportType === 'project-stock') {
          const pp = computeProjectPoolMaterialSummary(m.stockLedger, projectId);
          qty = pp.remainingQty;
        } else if (isPool) {
          const cp = computeCompanyPoolSummary(m.stockLedger);
          qty = cp.companyRemainingQty;
          if (cp.avgUnitRate > 0) avgRate = cp.avgUnitRate;
        } else {
          const ss = computeStockSummary(m.stockLedger);
          qty = ss.currentStock;
          if (ss.avgUnitRate > 0) avgRate = ss.avgUnitRate;
        }
        const reorder = Number(m.reorderLevel);
        return {
          code: m.code,
          name: m.name,
          category: m.category,
          scope: m.project?.code || m.defaultWarehouse?.name || 'COMPANY_POOL',
          unit: m.unit,
          currentStock: r3(qty),
          reorderLevel: r3(reorder),
          isLowStock: reorder > 0 && qty <= reorder ? 'LOW' : 'OK',
          avgUnitRate: val(r2(avgRate)),
          stockValue: val(r2(Math.max(0, qty) * avgRate)),
        };
      })
      .filter((r) => (reportType === 'low-stock' ? r.isLowStock === 'LOW' : true));

    await sendExportResponse(
      res,
      format,
      REPORT_TITLES[reportType] || `Material Report (${reportType})`,
      `BillX_Materials_${reportType}`,
      ['Code', 'Material', 'Category', 'Scope/Warehouse', 'Unit', 'Current Stock', 'Reorder Level', 'Status', 'Avg Rate', 'Stock Value'],
      summaryRows,
      ['code', 'name', 'category', 'scope', 'unit', 'currentStock', 'reorderLevel', 'isLowStock', 'avgUnitRate', 'stockValue']
    );
  }
);

// ============================================================
// MACHINERY REPORTS & EXPORTS (CSV / XLSX / PDF)
// ============================================================

router.get(
  '/machinery',
  authenticate,
  authorize(PERMISSIONS.FLEET_READ),
  async (req, res) => {
    const reportType = String(req.query.reportType || 'register');
    const format = String(req.query.format || 'json');
    const projectId = typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : undefined;
    const equipmentId = typeof req.query.equipmentId === 'string' && req.query.equipmentId ? req.query.equipmentId : undefined;
    const ownership = typeof req.query.ownership === 'string' && req.query.ownership ? req.query.ownership : undefined;
    const statusFilter = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const dateFilter = buildDateRangeFilter(
      typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      typeof req.query.toDate === 'string' ? req.query.toDate : undefined
    );

    if (projectId) {
      const ok = await userHasProjectAccess(req.auth!.userId, req.auth!.role, projectId);
      if (!ok) {
        res.status(403).json({ success: false, error: 'Forbidden for target project.' });
        return;
      }
    }

    const accessibleProjectIds = projectId
      ? [projectId]
      : await getAccessibleProjectIds(req.auth!.userId, req.auth!.role);
    const redact = isStorekeeperFinancialRedacted(
      req.auth!.role,
      await canViewInventoryValuation(req.auth!.role)
    );
    const val = (v: number | string) => (redact ? 'REDACTED' : v);

    if (reportType === 'usage' || reportType === 'fuel' || reportType === 'downtime' || reportType === 'cost') {
      const logs = await prisma.equipmentLog.findMany({
        where: {
          ...(equipmentId ? { equipmentId } : {}),
          ...(dateFilter ? { logDate: dateFilter } : {}),
          ...(projectId ? { projectId } : { projectId: { in: accessibleProjectIds } }),
        },
        orderBy: { logDate: 'desc' },
        take: 500,
        include: {
          equipment: { select: { assetCode: true, name: true, ownership: true } },
          project: { select: { code: true } },
        },
      });
      const rows = logs.map((l) => ({
        date: l.logDate.toISOString().slice(0, 10),
        assetCode: l.equipment.assetCode,
        name: l.equipment.name,
        ownership: l.equipment.ownership,
        project: l.project.code,
        productiveHours: Number(l.productiveHours),
        idleHours: Number(l.idleHours),
        downtimeHours: Number(l.downtimeHours),
        fuelLitres: Number(l.fuelLitres),
        fuelCost: val(Number(l.fuelCost)),
        opCost: val(Number(l.rentalOrOpCost)),
        reason: l.downtimeReason || '',
      }));
      await sendExportResponse(
        res,
        format,
        REPORT_TITLES[reportType] || `Machinery Report (${reportType})`,
        `BillX_Machinery_${reportType}`,
        ['Date', 'Asset Code', 'Machinery', 'Ownership', 'Project', 'Productive Hrs', 'Idle Hrs', 'Downtime Hrs', 'Fuel (L)', 'Fuel Cost', 'Op/Rental Cost', 'Downtime Reason'],
        rows,
        ['date', 'assetCode', 'name', 'ownership', 'project', 'productiveHours', 'idleHours', 'downtimeHours', 'fuelLitres', 'fuelCost', 'opCost', 'reason']
      );
      return;
    }

    if (reportType === 'maintenance') {
      const maint = await prisma.equipmentMaintenance.findMany({
        where: {
          ...(equipmentId ? { equipmentId } : {}),
          ...(dateFilter ? { serviceDate: dateFilter } : {}),
          ...(projectId ? { projectId } : { OR: [{ projectId: null }, { projectId: { in: accessibleProjectIds } }] }),
        },
        orderBy: { serviceDate: 'desc' },
        take: 500,
        include: {
          equipment: { select: { assetCode: true, name: true } },
          project: { select: { code: true } },
        },
      });
      const rows = maint.map((m) => ({
        date: m.serviceDate.toISOString().slice(0, 10),
        assetCode: m.equipment.assetCode,
        name: m.equipment.name,
        project: m.project?.code || 'POOL',
        type: m.maintenanceType,
        meter: Number(m.meterHoursAtService),
        downtimeHours: Number(m.downtimeHours),
        cost: val(Number(m.cost)),
        performedBy: m.performedBy || '',
        description: m.description,
      }));
      await sendExportResponse(
        res,
        format,
        'BillX Machinery Maintenance History',
        'BillX_Machinery_maintenance',
        ['Date', 'Asset Code', 'Machinery', 'Scope', 'Type', 'Meter', 'Downtime Hrs', 'Cost', 'Technician', 'Description'],
        rows,
        ['date', 'assetCode', 'name', 'project', 'type', 'meter', 'downtimeHours', 'cost', 'performedBy', 'description']
      );
      return;
    }

    if (reportType === 'returns' || reportType === 'project-allocation') {
      const allocs = await prisma.equipmentAssignment.findMany({
        where: {
          ...(equipmentId ? { equipmentId } : {}),
          ...(reportType === 'returns' ? { returnDate: { not: null } } : {}),
          ...(projectId ? { projectId } : { projectId: { in: accessibleProjectIds } }),
        },
        orderBy: { assignedFrom: 'desc' },
        take: 500,
        include: {
          equipment: { select: { assetCode: true, name: true, ownership: true } },
          project: { select: { code: true, name: true } },
        },
      });
      const rows = allocs.map((a) => ({
        allocationNumber: a.allocationNumber || '',
        assetCode: a.equipment.assetCode,
        name: a.equipment.name,
        project: a.project.code,
        assignedFrom: a.assignedFrom.toISOString().slice(0, 10),
        returnDate: a.returnDate ? a.returnDate.toISOString().slice(0, 10) : '',
        startMeter: a.startMeterReading !== null ? Number(a.startMeterReading) : '',
        endMeter: a.endMeterReading !== null ? Number(a.endMeterReading) : '',
        returnCondition: a.returnCondition || '',
        status: a.status,
      }));
      await sendExportResponse(
        res,
        format,
        `BillX Machinery ${reportType === 'returns' ? 'Return History' : 'Project Allocations'}`,
        `BillX_Machinery_${reportType}`,
        ['Alloc #', 'Asset Code', 'Machinery', 'Project', 'From', 'Return Date', 'Start Meter', 'End Meter', 'Condition', 'Status'],
        rows,
        ['allocationNumber', 'assetCode', 'name', 'project', 'assignedFrom', 'returnDate', 'startMeter', 'endMeter', 'returnCondition', 'status']
      );
      return;
    }

    // register | available | owned-vs-hired
    const assets = await prisma.equipment.findMany({
      where: {
        isActive: true,
        ...(equipmentId ? { id: equipmentId } : {}),
        ...(ownership ? { ownership: ownership as 'OWNED' | 'RENTED' } : {}),
        ...(statusFilter ? { status: statusFilter as EquipmentStatus } : {}),
        ...(projectId
          ? { OR: [{ projectId }, { assignments: { some: { projectId, status: 'ACTIVE' } } }] }
          : { OR: [{ projectId: null }, { projectId: { in: accessibleProjectIds } }] }),
      },
      orderBy: { assetCode: 'asc' },
      include: {
        currentWarehouse: { select: { name: true } },
        assignments: { where: { status: 'ACTIVE' }, include: { project: { select: { code: true } } } },
      },
    });

    const filtered = reportType === 'available'
      ? assets.filter((a) => a.status === EquipmentStatus.ACTIVE && a.assignments.length === 0)
      : assets;

    const rows = filtered.map((a) => ({
      assetCode: a.assetCode,
      name: a.name,
      category: a.category || 'GENERAL',
      brandModel: [a.brand || a.make, a.model].filter(Boolean).join(' '),
      ownership: a.ownership,
      status: a.status,
      location: a.assignments[0]?.project.code || a.currentWarehouse?.name || 'Central Yard',
      meterHours: Number(a.currentMeterHours),
      hourlyRate: val(Number(a.hourlyRate)),
      purchaseValue: val(Number(a.purchaseValue)),
    }));

    await sendExportResponse(
      res,
      format,
      REPORT_TITLES[reportType] || `Machinery Report (${reportType})`,
      `BillX_Machinery_${reportType}`,
      ['Asset Code', 'Name', 'Category', 'Brand / Model', 'Ownership', 'Status', 'Location', 'Meter', 'Hourly Rate', 'Purchase Value'],
      rows,
      ['assetCode', 'name', 'category', 'brandModel', 'ownership', 'status', 'location', 'meterHours', 'hourlyRate', 'purchaseValue']
    );
  }
);

export default router;
