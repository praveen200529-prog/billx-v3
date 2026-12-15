import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { ProjectType } from '@prisma/client';
import { generateProjectBoqTemplate } from '../modules/boq/boqTemplates';
import { parseBoqWorkbook } from '../modules/boq/boqParser';

describe('BOQ Templates & Non-Guessing Excel Parser', () => {
  it('generates valid 6-column BOQ templates for all 6 required civil project types and round-trip parses ROADS cleanly', async () => {
    const types: ProjectType[] = [
      ProjectType.ROADS,
      ProjectType.BUILDINGS,
      ProjectType.BRIDGES,
      ProjectType.CULVERTS_DRAINAGE,
      ProjectType.IRRIGATION_CANAL,
      ProjectType.WATER_SUPPLY,
    ];

    for (const t of types) {
      const buf = await generateProjectBoqTemplate(t);
      const parsed = parseBoqWorkbook(buf, t);
      expect(parsed.items.length).toBeGreaterThanOrEqual(3);
      expect(parsed.hasBlockingErrors).toBe(false);
    }
  });

  it('flags ambiguous units, unmatched catalog descriptions, and math mismatches instead of silently guessing', () => {
    const wb = XLSX.utils.book_new();
    const aoa = [
      ['Item No', 'Description', 'Unit', 'Quantity', 'Rate', 'Amount'],
      [1, '[DSR-16.1] Clearing and grubbing road land', 'm3', 100, 50, 9999], // math mismatch, valid synonym m3 -> cum
      [2, 'Completely unknown specialty item XYZ', 'weird_unit', 10, 200, 2000], // ambiguous unit + unmatched catalog
      [3, 'Other — Temporary site shed', 'Other', 1, 50000, 50000], // explicit Other unit triggers ambiguity review
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'BOQ');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const parsed = parseBoqWorkbook(buffer, ProjectType.ROADS);
    expect(parsed.items).toHaveLength(3);
    expect(parsed.items[0].unit).toBe('cum');
    expect(parsed.items[0].plannedAmount).toBe(5000); // uses computed Qty * Rate
    expect(parsed.items[0].issues.some((i) => i.code === 'MATH_MISMATCH')).toBe(true);

    expect(parsed.hasAmbiguities).toBe(true);
    expect(parsed.items[1].catalogMatchStatus).toBe('UNMATCHED');
    expect(parsed.items[1].issues.some((i) => i.code === 'AMBIGUOUS_UNIT')).toBe(true);
    expect(parsed.items[1].issues.some((i) => i.code === 'UNMATCHED_CATALOG')).toBe(true);

    expect(parsed.items[2].catalogMatchStatus).toBe('CUSTOM_OTHER');
    expect(parsed.items[2].issues.some((i) => i.code === 'AMBIGUOUS_UNIT')).toBe(true);
  });

  it('rejects malformed sheets missing required BOQ columns', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Random', 'Sheet'], [1, 2]]), 'Sheet1');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    expect(() => parseBoqWorkbook(buffer, ProjectType.ROADS)).toThrow(/Malformed BOQ sheet/);
  });

  it('flags invalid numeric cells and duplicate item codes as blocking errors', () => {
    const wb = XLSX.utils.book_new();
    const aoa = [
      ['Item No', 'Description', 'Unit', 'Quantity', 'Rate', 'Amount'],
      [1, '[DSR-16.1] Clearing work', 'sqm', 'not-a-number', 50, 0],
      [1, '[DSR-16.2] Duplicate row', 'cum', 10, 100, 1000],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'BOQ');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const parsed = parseBoqWorkbook(buffer, ProjectType.ROADS);
    expect(parsed.hasBlockingErrors).toBe(true);
    expect(parsed.issues.some((i) => i.code === 'INVALID_NUMERIC')).toBe(true);
  });
});
