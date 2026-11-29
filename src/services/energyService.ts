import type { FuelException, FuelTransaction } from "../domain/operations";
import type { FuelLog, Id, Vehicle } from "../domain/types";

export interface FuelCard {
  id: Id;
  maskedNumber: string;
  status: "active" | "suspended" | "expired" | "cancelled";
  assignedVehicleId?: Id;
  assignedDriverId?: Id;
  dailyAmountLimit: number;
  dailyTransactionLimit: number;
  allowedProducts: string[];
  expiresAt?: string;
}

export interface FuelPolicy {
  maximumTankFillPercent: number;
  maximumUnitPrice: number;
  duplicateWindowMinutes: number;
  allowedHourStart: number;
  allowedHourEnd: number;
  odometerToleranceKm: number;
}

export const defaultFuelPolicy: FuelPolicy = {
  maximumTankFillPercent: 110,
  maximumUnitPrice: 4,
  duplicateWindowMinutes: 10,
  allowedHourStart: 4,
  allowedHourEnd: 23,
  odometerToleranceKm: 100,
};

export function evaluateFuelTransaction(
  transaction: FuelTransaction,
  card: FuelCard | undefined,
  vehicle: Vehicle | undefined,
  recent: FuelTransaction[],
  policy: FuelPolicy = defaultFuelPolicy,
): FuelException[] {
  const exceptions: FuelException[] = [];
  if (!card)
    exceptions.push({
      code: "unknown-card",
      severity: "high",
      message: "Fuel card is not recognized.",
    });
  else {
    if (card.status !== "active")
      exceptions.push({
        code: "unknown-card",
        severity: "critical",
        message: `Fuel card status is ${card.status}.`,
      });
    if (
      card.assignedVehicleId &&
      transaction.vehicleId &&
      card.assignedVehicleId !== transaction.vehicleId
    ) {
      exceptions.push({
        code: "unknown-card",
        severity: "high",
        message: "Card is assigned to another vehicle.",
      });
    }
    if (
      !card.allowedProducts.some((product) =>
        transaction.product.toLowerCase().includes(product.toLowerCase()),
      )
    ) {
      exceptions.push({
        code: "product",
        severity: "medium",
        message: "Purchased product is not allowed by card policy.",
        observedValue: transaction.product,
      });
    }
    const sameDay = recent.filter(
      (candidate) =>
        candidate.cardNumberMasked === transaction.cardNumberMasked &&
        candidate.occurredAt.slice(0, 10) ===
          transaction.occurredAt.slice(0, 10),
    );
    const dailyAmount =
      sameDay.reduce((sum, candidate) => sum + candidate.totalAmount, 0) +
      transaction.totalAmount;
    if (dailyAmount > card.dailyAmountLimit)
      exceptions.push({
        code: "cost",
        severity: "high",
        message: "Daily card amount limit exceeded.",
        observedValue: dailyAmount,
        expectedValue: card.dailyAmountLimit,
      });
    if (sameDay.length + 1 > card.dailyTransactionLimit)
      exceptions.push({
        code: "cost",
        severity: "medium",
        message: "Daily transaction count exceeded.",
        observedValue: sameDay.length + 1,
        expectedValue: card.dailyTransactionLimit,
      });
  }
  if (
    vehicle &&
    transaction.quantity >
      (vehicle.tankCapacityL * policy.maximumTankFillPercent) / 100
  ) {
    exceptions.push({
      code: "volume",
      severity: "high",
      message: "Volume exceeds configured tank capacity tolerance.",
      observedValue: transaction.quantity,
      expectedValue: vehicle.tankCapacityL,
    });
  }
  const unitPrice =
    transaction.quantity > 0
      ? transaction.totalAmount / transaction.quantity
      : Infinity;
  if (unitPrice > policy.maximumUnitPrice)
    exceptions.push({
      code: "cost",
      severity: "medium",
      message: "Unit price exceeds policy.",
      observedValue: unitPrice,
      expectedValue: policy.maximumUnitPrice,
    });
  const hour = new Date(transaction.occurredAt).getUTCHours();
  if (hour < policy.allowedHourStart || hour >= policy.allowedHourEnd)
    exceptions.push({
      code: "time",
      severity: "low",
      message: "Transaction occurred outside normal fueling hours.",
      observedValue: hour,
    });
  const duplicate = recent.some(
    (candidate) =>
      candidate.id !== transaction.id &&
      candidate.cardNumberMasked === transaction.cardNumberMasked &&
      Math.abs(
        new Date(candidate.occurredAt).getTime() -
          new Date(transaction.occurredAt).getTime(),
      ) <=
        policy.duplicateWindowMinutes * 60_000 &&
      Math.abs(candidate.totalAmount - transaction.totalAmount) < 0.01,
  );
  if (duplicate)
    exceptions.push({
      code: "duplicate",
      severity: "high",
      message: "Possible duplicate transaction.",
    });
  if (transaction.quantity <= 0 || transaction.totalAmount <= 0)
    exceptions.push({
      code: "cost",
      severity: "high",
      message: "Quantity and amount must be positive.",
    });
  return exceptions;
}

export function matchFuelTransaction(
  transaction: FuelTransaction,
  logs: FuelLog[],
  timeToleranceHours = 12,
  amountTolerance = 1,
) {
  const candidates = logs
    .filter((log) => {
      if (transaction.vehicleId && log.vehicleId !== transaction.vehicleId)
        return false;
      const hours =
        Math.abs(
          new Date(log.fueledAt).getTime() -
            new Date(transaction.occurredAt).getTime(),
        ) / 3_600_000;
      return (
        hours <= timeToleranceHours &&
        Math.abs(log.totalCost - transaction.totalAmount) <= amountTolerance
      );
    })
    .map((log) => {
      const timeDistance =
        Math.abs(
          new Date(log.fueledAt).getTime() -
            new Date(transaction.occurredAt).getTime(),
        ) / 3_600_000;
      const amountDistance = Math.abs(log.totalCost - transaction.totalAmount);
      const volumeDistance = Math.abs(log.liters - transaction.quantity);
      return {
        log,
        score:
          timeDistance / timeToleranceHours +
          amountDistance / amountTolerance +
          volumeDistance / Math.max(transaction.quantity, 1),
      };
    })
    .sort((a, b) => a.score - b.score);
  return candidates[0];
}

export interface TankReading {
  id: Id;
  tankId: Id;
  recordedAt: string;
  volumeLiters: number;
  temperatureC?: number;
  source: "gauge" | "manual" | "delivery";
}

export interface TankDelivery {
  id: Id;
  tankId: Id;
  deliveredAt: string;
  volumeLiters: number;
  invoiceAmount: number;
}

export interface TankDispense {
  id: Id;
  tankId: Id;
  dispensedAt: string;
  volumeLiters: number;
  vehicleId?: Id;
}

export function reconcileTank(
  opening: TankReading,
  closing: TankReading,
  deliveries: TankDelivery[],
  dispenses: TankDispense[],
  tolerancePercent = 1,
) {
  if (opening.tankId !== closing.tankId)
    throw new Error("Tank readings do not match.");
  if (closing.recordedAt <= opening.recordedAt)
    throw new Error("Closing reading must follow opening.");
  const inPeriod = (at: string) =>
    at > opening.recordedAt && at <= closing.recordedAt;
  const delivered = deliveries
    .filter(
      (entry) => entry.tankId === opening.tankId && inPeriod(entry.deliveredAt),
    )
    .reduce((sum, entry) => sum + entry.volumeLiters, 0);
  const dispensed = dispenses
    .filter(
      (entry) => entry.tankId === opening.tankId && inPeriod(entry.dispensedAt),
    )
    .reduce((sum, entry) => sum + entry.volumeLiters, 0);
  const expectedClosing = opening.volumeLiters + delivered - dispensed;
  const varianceLiters = closing.volumeLiters - expectedClosing;
  const throughput = Math.max(delivered, dispensed, 1);
  const variancePercent = (varianceLiters / throughput) * 100;
  return {
    opening: opening.volumeLiters,
    delivered,
    dispensed,
    expectedClosing,
    actualClosing: closing.volumeLiters,
    varianceLiters,
    variancePercent,
    exception: Math.abs(variancePercent) > tolerancePercent,
  };
}

export interface ChargingSession {
  id: Id;
  vehicleId: Id;
  stationId: Id;
  startedAt: string;
  endedAt: string;
  energyKwh: number;
  cost: number;
  startingStateOfChargePercent?: number;
  endingStateOfChargePercent?: number;
  odometerKm?: number;
}

export interface EvBatterySnapshot {
  id: Id;
  vehicleId: Id;
  recordedAt: string;
  stateOfChargePercent: number;
  stateOfHealthPercent: number;
  estimatedRangeKm?: number;
  usableCapacityKwh?: number;
  temperatureC?: number;
  fastChargeCount?: number;
}

export function chargingEfficiency(
  session: ChargingSession,
  ratedCapacityKwh?: number,
) {
  if (session.endedAt <= session.startedAt)
    throw new Error("Charging session end must follow start.");
  if (session.energyKwh <= 0 || session.cost < 0)
    throw new Error("Charging energy must be positive and cost non-negative.");
  const durationHours =
    (new Date(session.endedAt).getTime() -
      new Date(session.startedAt).getTime()) /
    3_600_000;
  const averagePowerKw = session.energyKwh / durationHours;
  const costPerKwh = session.cost / session.energyKwh;
  let impliedBatteryGainKwh: number | undefined;
  let chargingLossPercent: number | undefined;
  if (
    ratedCapacityKwh &&
    session.startingStateOfChargePercent !== undefined &&
    session.endingStateOfChargePercent !== undefined
  ) {
    impliedBatteryGainKwh =
      (ratedCapacityKwh *
        (session.endingStateOfChargePercent -
          session.startingStateOfChargePercent)) /
      100;
    chargingLossPercent =
      ((session.energyKwh - impliedBatteryGainKwh) / session.energyKwh) * 100;
  }
  return {
    durationHours,
    averagePowerKw,
    costPerKwh,
    impliedBatteryGainKwh,
    chargingLossPercent,
  };
}

export function batteryHealthTrend(snapshots: EvBatterySnapshot[]) {
  const ordered = [...snapshots].sort((a, b) =>
    a.recordedAt.localeCompare(b.recordedAt),
  );
  if (ordered.length < 2)
    return {
      annualDegradationPercent: undefined,
      latest: ordered.at(-1),
      warning: false,
    };
  const first = ordered[0];
  const latest = ordered.at(-1)!;
  const years =
    (new Date(latest.recordedAt).getTime() -
      new Date(first.recordedAt).getTime()) /
    31_557_600_000;
  const annualDegradationPercent =
    years > 0
      ? (first.stateOfHealthPercent - latest.stateOfHealthPercent) / years
      : 0;
  return {
    annualDegradationPercent,
    latest,
    warning: latest.stateOfHealthPercent < 75 || annualDegradationPercent > 5,
  };
}

export function attributeFuelSpend(transactions: FuelTransaction[]) {
  const byDriver = new Map<
    string,
    { transactions: number; volume: number; spend: number; exceptions: number }
  >();
  for (const transaction of transactions) {
    const key = transaction.driverReference ?? "Unattributed";
    const summary = byDriver.get(key) ?? {
      transactions: 0,
      volume: 0,
      spend: 0,
      exceptions: 0,
    };
    summary.transactions += 1;
    summary.volume += transaction.quantity;
    summary.spend += transaction.totalAmount;
    summary.exceptions += transaction.exceptions.length;
    byDriver.set(key, summary);
  }
  return byDriver;
}
