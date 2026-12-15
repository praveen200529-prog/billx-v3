export interface EvmInputs {
  bac: number; // Budget at Completion (planned BOQ cost / contract budget)
  pv: number;  // Planned Value to date
  ev: number;  // Earned Value (value of work executed to date at BOQ rates)
  ac: number;  // Actual Cost incurred to date
}

export interface EvmResult {
  bac: number;
  pv: number;
  ev: number;
  ac: number;
  sv: number;
  cv: number;
  spi: number;
  cpi: number;
  eac: number;
  etc: number;
  vac: number;
  percentComplete: number;
  statusFlag: 'ON_TRACK' | 'AT_RISK' | 'OVER_BUDGET_BEHIND';
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function computeEvmMetrics(input: EvmInputs): EvmResult {
  const bac = Math.max(0, r2(input.bac));
  const pv = Math.max(0, r2(input.pv));
  const ev = Math.max(0, r2(input.ev));
  const ac = Math.max(0, r2(input.ac));

  const sv = r2(ev - pv);
  const cv = r2(ev - ac);
  const spi = pv > 0 ? r3(ev / pv) : 1;
  const cpi = ac > 0 ? r3(ev / ac) : 1;
  const eac = cpi > 0 ? r2(bac / cpi) : bac;
  const etc = r2(Math.max(0, eac - ac));
  const vac = r2(bac - eac);
  const percentComplete = bac > 0 ? r2((ev / bac) * 100) : 0;

  let statusFlag: EvmResult['statusFlag'] = 'ON_TRACK';
  if (spi < 0.9 && cpi < 0.9) statusFlag = 'OVER_BUDGET_BEHIND';
  else if (spi < 0.95 || cpi < 0.95) statusFlag = 'AT_RISK';

  return { bac, pv, ev, ac, sv, cv, spi, cpi, eac, etc, vac, percentComplete, statusFlag };
}
