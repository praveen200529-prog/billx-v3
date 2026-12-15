import ExcelJS from 'exceljs';
import { ProjectType } from '@prisma/client';
import { IS1200_UNITS, STANDARD_WORK_CATALOG } from './catalogData';

const CORE_HEADERS = ['Item No', 'Description', 'Unit', 'Quantity', 'Rate', 'Amount'];

export async function generateProjectBoqTemplate(projectType: ProjectType): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BillX V3';
  wb.created = new Date();

  const itemsForType = STANDARD_WORK_CATALOG.filter((c) => c.projectType === projectType);
  const catalogRows =
    itemsForType.length > 0
      ? itemsForType
      : STANDARD_WORK_CATALOG.filter((c) => c.projectType === ProjectType.ROADS);

  // ── Sheet 1: BOQ (Strict 6-column IS 1200 template grouped by logical sections) ──
  const wsBoq = wb.addWorksheet('BOQ');
  wsBoq.views = [{ state: 'frozen', ySplit: 4 }];

  wsBoq.mergeCells('A1:F1');
  wsBoq.getCell('A1').value = `BILLX V3 — STANDARD BOQ TEMPLATE (${projectType.replace('_', ' ')})`;
  wsBoq.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  wsBoq.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  wsBoq.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  wsBoq.getRow(1).height = 28;

  wsBoq.mergeCells('A2:F2');
  wsBoq.getCell('A2').value =
    'Standard 6 Columns (IS 1200 Units). Prefix description with [DSR-CODE] if applicable, or enter "Other" for custom items.';
  wsBoq.getCell('A2').font = { italic: true, size: 10, color: { argb: 'FF334155' } };

  wsBoq.getRow(3).values = ['Section / Project Type:', projectType, '', 'Standard:', 'IS 1200 / CPWD DSR', ''];
  wsBoq.getRow(3).font = { bold: true, size: 10 };

  const headerRow = wsBoq.getRow(4);
  headerRow.values = CORE_HEADERS;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Group items by logical section
  const grouped = new Map<string, typeof catalogRows>();
  for (const item of catalogRows) {
    const list = grouped.get(item.sectionName) ?? [];
    list.push(item);
    grouped.set(item.sectionName, list);
  }

  let rowIdx = 5;
  let itemCounter = 1;
  for (const [sectionName, sectionItems] of grouped.entries()) {
    wsBoq.mergeCells(`A${rowIdx}:F${rowIdx}`);
    const secRow = wsBoq.getRow(rowIdx);
    secRow.getCell(1).value = sectionName;
    secRow.getCell(1).font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
    secRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    rowIdx++;

    for (const item of sectionItems) {
      const sampleQty = item.unit === 'nos' ? 10 : item.unit === 'kg' ? 5000 : 100;
      const r = wsBoq.getRow(rowIdx);
      r.values = [
        itemCounter,
        `[${item.dsrCode}] ${item.description}`,
        item.unit,
        sampleQty,
        item.defaultRate,
        { formula: `D${rowIdx}*E${rowIdx}`, result: sampleQty * item.defaultRate },
      ];
      r.getCell(4).numFmt = '#,##0.000';
      r.getCell(5).numFmt = '#,##0.00';
      r.getCell(6).numFmt = '#,##0.00';
      r.getCell(3).dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: [`=IS1200_Units!$A$2:$A$${IS1200_UNITS.length + 1}`],
      };
      rowIdx++;
      itemCounter++;
    }
  }

  // Fallback "Other" row + extra blank validated rows
  wsBoq.mergeCells(`A${rowIdx}:F${rowIdx}`);
  wsBoq.getRow(rowIdx).getCell(1).value = 'Custom / Other Work Items';
  wsBoq.getRow(rowIdx).getCell(1).font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
  wsBoq.getRow(rowIdx).getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  rowIdx++;

  for (let extra = 0; extra < 15; extra++) {
    const r = wsBoq.getRow(rowIdx);
    if (extra === 0) {
      r.values = [itemCounter, 'Other — Specify custom work description', 'ls', 1, 0, { formula: `D${rowIdx}*E${rowIdx}`, result: 0 }];
    } else {
      r.values = ['', '', '', '', '', { formula: `IF(AND(D${rowIdx}<>"",E${rowIdx}<>""),D${rowIdx}*E${rowIdx},"")`, result: 0 }];
    }
    r.getCell(3).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`=IS1200_Units!$A$2:$A$${IS1200_UNITS.length + 1}`],
    };
    rowIdx++;
    itemCounter++;
  }

  wsBoq.columns = [
    { width: 12 },
    { width: 64 },
    { width: 12 },
    { width: 15 },
    { width: 16 },
    { width: 18 },
  ];

  // ── Sheet 2: CPWD / DSR Catalog Lookup ──
  const wsCat = wb.addWorksheet('CPWD_DSR_Catalog');
  wsCat.getRow(1).values = ['DSR Code', 'Section', 'Description (EN)', 'Description (TA)', 'IS 1200 Unit', 'Reference Rate (INR)'];
  wsCat.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  wsCat.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  catalogRows.forEach((c, idx) => {
    wsCat.getRow(idx + 2).values = [c.dsrCode, c.sectionName, c.description, c.descriptionTa, c.unit, c.defaultRate];
  });
  wsCat.getRow(catalogRows.length + 2).values = ['OTHER', 'Custom', 'Other (Custom User Item)', 'மற்றவை', 'Other', 0];
  wsCat.columns = [{ width: 15 }, { width: 28 }, { width: 55 }, { width: 40 }, { width: 14 }, { width: 18 }];

  // ── Sheet 3: IS1200 Units Reference (for dropdown validation) ──
  const wsUnits = wb.addWorksheet('IS1200_Units');
  wsUnits.getRow(1).values = ['Unit Code', 'Description'];
  wsUnits.getRow(1).font = { bold: true };
  const unitLabels: Record<string, string> = {
    cum: 'Cubic Metre (Earthwork / Concrete)',
    sqm: 'Square Metre (Plastering / Surfacing / Area)',
    rmt: 'Running Metre (Pipes / Kerbs / Piles)',
    kg: 'Kilogram (Steel Reinforcement)',
    mt: 'Metric Tonne (Bulk Steel / Bitumen)',
    nos: 'Numbers / Each (Signs / Valves / Bearings)',
    ls: 'Lump Sum',
    litre: 'Litres (Emulsion / Primers / Fuel)',
    bag: 'Bags (Cement)',
    shift: 'Machine / Crew Shift',
    Other: 'Custom / Other Unit (Triggers Review)',
  };
  IS1200_UNITS.forEach((u, i) => {
    wsUnits.getRow(i + 2).values = [u, unitLabels[u] ?? u];
  });
  wsUnits.columns = [{ width: 14 }, { width: 42 }];

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
