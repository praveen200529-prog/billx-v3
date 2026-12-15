export interface EquipmentLogLike {
  productiveHours: number | string | { toString(): string };
  idleHours: number | string | { toString(): string };
  downtimeHours: number | string | { toString(): string };
  fuelLitres: number | string | { toString(): string };
  fuelCost: number | string | { toString(): string };
  rentalOrOpCost: number | string | { toString(): string };
}

export interface FleetUtilizationSummary {
  totalProductiveHours: number;
  totalIdleHours: number;
  totalDowntimeHours: number;
  totalHours: number;
  utilizationPct: number;
  downtimePct: number;
  totalFuelLitres: number;
  totalFuelCost: number;
  totalOpCost: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function computeEquipmentUtilization(logs: EquipmentLogLike[]): FleetUtilizationSummary {
  let prod = 0;
  let idle = 0;
  let down = 0;
  let fuelL = 0;
  let fuelCost = 0;
  let opCost = 0;

  for (const log of logs) {
    prod += Number(log.productiveHours) || 0;
    idle += Number(log.idleHours) || 0;
    down += Number(log.downtimeHours) || 0;
    fuelL += Number(log.fuelLitres) || 0;
    fuelCost += Number(log.fuelCost) || 0;
    opCost += Number(log.rentalOrOpCost) || 0;
  }

  const totalHours = prod + idle + down;
  return {
    totalProductiveHours: r2(prod),
    totalIdleHours: r2(idle),
    totalDowntimeHours: r2(down),
    totalHours: r2(totalHours),
    utilizationPct: totalHours > 0 ? r2((prod / totalHours) * 100) : 0,
    downtimePct: totalHours > 0 ? r2((down / totalHours) * 100) : 0,
    totalFuelLitres: r2(fuelL),
    totalFuelCost: r2(fuelCost),
    totalOpCost: r2(opCost),
  };
}

export function isServiceDue(currentMeterHours: number, nextServiceHours: number): {
  serviceDue: boolean;
  serviceWarning: boolean;
  hoursRemaining: number;
} {
  const remaining = r2(nextServiceHours - currentMeterHours);
  return {
    serviceDue: remaining <= 0,
    serviceWarning: remaining > 0 && remaining <= 25,
    hoursRemaining: remaining,
  };
}
