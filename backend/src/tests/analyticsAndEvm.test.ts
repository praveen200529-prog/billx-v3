import { describe, it, expect } from 'vitest';
import { computeEvmMetrics } from '../modules/analytics/analyticsEngine';

describe('Phase 3 EVM & 4M Analytics Engine', () => {
  it('computes SPI, CPI, SV, CV, EAC, ETC, and VAC accurately for ahead/under budget project', () => {
    const res = computeEvmMetrics({
      bac: 1000000,
      pv: 400000,
      ev: 450000,
      ac: 400000,
    });

    expect(res.sv).toBe(50000);
    expect(res.cv).toBe(50000);
    expect(res.spi).toBe(1.125);
    expect(res.cpi).toBe(1.125);
    expect(res.eac).toBe(888888.89);
    expect(res.etc).toBe(488888.89);
    expect(res.vac).toBe(111111.11);
    expect(res.percentComplete).toBe(45);
    expect(res.statusFlag).toBe('ON_TRACK');
  });

  it('flags OVER_BUDGET_BEHIND when both SPI and CPI drop below 0.9', () => {
    const res = computeEvmMetrics({
      bac: 1000000,
      pv: 500000,
      ev: 400000,
      ac: 500000,
    });

    expect(res.spi).toBe(0.8);
    expect(res.cpi).toBe(0.8);
    expect(res.sv).toBe(-100000);
    expect(res.cv).toBe(-100000);
    expect(res.eac).toBe(1250000);
    expect(res.statusFlag).toBe('OVER_BUDGET_BEHIND');
  });

  it('handles zero PV or zero AC safely without division-by-zero NaN', () => {
    const res = computeEvmMetrics({ bac: 0, pv: 0, ev: 0, ac: 0 });
    expect(res.spi).toBe(1);
    expect(res.cpi).toBe(1);
    expect(res.percentComplete).toBe(0);
    expect(Number.isNaN(res.eac)).toBe(false);
  });
});
