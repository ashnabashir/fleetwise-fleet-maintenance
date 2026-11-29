import type {
  AssetLifecycleEvent,
  CostLedgerEntry,
  DowntimeEvent,
  VehicleTco,
} from "../domain/operations";
import type { Id, Vehicle } from "../domain/types";

export interface DepreciationPolicy {
  method: "straight-line" | "declining-balance" | "usage";
  usefulLifeMonths: number;
  residualValue: number;
  annualDecliningRate?: number;
  usefulDistanceKm?: number;
}

export interface DepreciationPoint {
  asOf: string;
  accumulated: number;
  bookValue: number;
  periodExpense: number;
}

export interface DisposalQuote {
  vehicleId: Id;
  proposedAt: string;
  saleProceeds: number;
  fees: number;
  bookValue: number;
  taxRate: number;
}

export interface DisposalResult {
  netProceeds: number;
  gainOrLoss: number;
  taxAmount: number;
  ledgerEntries: CostLedgerEntry[];
}

const monthsBetween = (start: Date, end: Date) =>
  Math.max(
    0,
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      end.getUTCMonth() -
      start.getUTCMonth(),
  );

export function depreciationSchedule(
  vehicle: Vehicle,
  policy: DepreciationPolicy,
  through: string,
  monthlyOdometers: Array<{ at: string; odometerKm: number }> = [],
): DepreciationPoint[] {
  if (policy.usefulLifeMonths <= 0)
    throw new Error("Useful life must be positive.");
  if (
    policy.residualValue < 0 ||
    policy.residualValue > vehicle.acquisitionCost
  )
    throw new Error("Residual value must be within acquisition cost.");
  const acquired = new Date(vehicle.acquisitionDate);
  const end = new Date(through);
  if (!Number.isFinite(acquired.getTime()) || !Number.isFinite(end.getTime()))
    throw new Error("Depreciation dates must be valid.");
  const periods = monthsBetween(acquired, end);
  const maximumPeriods =
    policy.method === "straight-line"
      ? Math.min(periods, policy.usefulLifeMonths)
      : periods;
  const depreciable = vehicle.acquisitionCost - policy.residualValue;
  const output: DepreciationPoint[] = [];
  let accumulated = 0;
  for (let month = 1; month <= maximumPeriods; month += 1) {
    const asOf = new Date(
      Date.UTC(
        acquired.getUTCFullYear(),
        acquired.getUTCMonth() + month + 1,
        0,
      ),
    ).toISOString();
    let expense = 0;
    if (policy.method === "straight-line") {
      expense = depreciable / policy.usefulLifeMonths;
    } else if (policy.method === "declining-balance") {
      const annualRate = policy.annualDecliningRate ?? 0.3;
      expense = ((vehicle.acquisitionCost - accumulated) * annualRate) / 12;
    } else {
      if (!policy.usefulDistanceKm || policy.usefulDistanceKm <= 0)
        throw new Error("Usage depreciation requires useful distance.");
      const current = monthlyOdometers.find(
        (entry) => entry.at.slice(0, 7) === asOf.slice(0, 7),
      );
      const previous = [...monthlyOdometers]
        .filter((entry) => entry.at < asOf)
        .sort((a, b) => b.at.localeCompare(a.at))[0];
      const distance =
        current && previous
          ? Math.max(0, current.odometerKm - previous.odometerKm)
          : 0;
      expense = (depreciable * distance) / policy.usefulDistanceKm;
    }
    expense = Math.min(expense, depreciable - accumulated);
    if (expense <= 0) break;
    accumulated += expense;
    output.push({
      asOf,
      accumulated,
      bookValue: vehicle.acquisitionCost - accumulated,
      periodExpense: expense,
    });
  }
  return output;
}

export function currentBookValue(
  vehicle: Vehicle,
  policy: DepreciationPolicy,
  asOf: string,
) {
  return (
    depreciationSchedule(vehicle, policy, asOf).at(-1)?.bookValue ??
    vehicle.acquisitionCost
  );
}

export function evaluateDisposal(
  quote: DisposalQuote,
  currency: CostLedgerEntry["currency"] = "USD",
): DisposalResult {
  for (const [field, value] of Object.entries(quote)) {
    if (typeof value === "number" && (!Number.isFinite(value) || value < 0))
      throw new Error(`${field} must be non-negative.`);
  }
  const taxableGain = Math.max(
    0,
    quote.saleProceeds - quote.fees - quote.bookValue,
  );
  const taxAmount = taxableGain * quote.taxRate;
  const netProceeds = quote.saleProceeds - quote.fees - taxAmount;
  const gainOrLoss = netProceeds - quote.bookValue;
  const prefix = `${quote.vehicleId}-${quote.proposedAt}`;
  return {
    netProceeds,
    gainOrLoss,
    taxAmount,
    ledgerEntries: [
      {
        id: `${prefix}-sale`,
        vehicleId: quote.vehicleId,
        occurredAt: quote.proposedAt,
        category: "disposal",
        amount: -quote.saleProceeds,
        currency,
        sourceType: "disposal",
        sourceId: prefix,
        description: "Asset sale proceeds",
      },
      {
        id: `${prefix}-fee`,
        vehicleId: quote.vehicleId,
        occurredAt: quote.proposedAt,
        category: "disposal",
        amount: quote.fees,
        currency,
        sourceType: "disposal",
        sourceId: prefix,
        description: "Asset disposal fees",
      },
      ...(taxAmount
        ? [
            {
              id: `${prefix}-tax`,
              vehicleId: quote.vehicleId,
              occurredAt: quote.proposedAt,
              category: "tax" as const,
              amount: taxAmount,
              currency,
              sourceType: "disposal",
              sourceId: prefix,
              description: "Tax on disposal gain",
            },
          ]
        : []),
    ],
  };
}

const validTransitions: Record<
  AssetLifecycleEvent["stage"],
  AssetLifecycleEvent["stage"][]
> = {
  ordered: ["in-service"],
  "in-service": ["restricted", "stored", "disposed"],
  restricted: ["in-service", "stored", "disposed"],
  stored: ["in-service", "disposed"],
  disposed: [],
};

export function validateLifecycleTransition(
  previous: AssetLifecycleEvent | undefined,
  next: AssetLifecycleEvent,
): string[] {
  const errors: string[] = [];
  if (previous) {
    if (previous.vehicleId !== next.vehicleId)
      errors.push("Lifecycle events must refer to the same vehicle.");
    if (next.occurredAt < previous.occurredAt)
      errors.push("Lifecycle events cannot move backward in time.");
    if (!validTransitions[previous.stage].includes(next.stage))
      errors.push(`Cannot transition from ${previous.stage} to ${next.stage}.`);
    if (next.odometerKm < previous.odometerKm)
      errors.push("Lifecycle odometer cannot regress.");
    if (next.previousStage !== previous.stage)
      errors.push("Previous stage must match the latest event.");
  } else if (next.stage !== "ordered" && next.stage !== "in-service") {
    errors.push("First lifecycle stage must be ordered or in-service.");
  }
  if (!next.reason.trim()) errors.push("Lifecycle reason is required.");
  if (next.stage === "disposed" && next.status !== "retired")
    errors.push("Disposed assets must have retired vehicle status.");
  return errors;
}

export function summarizeDowntime(
  events: DowntimeEvent[],
  from: string,
  to: string,
  now = new Date(),
) {
  const fromTime = new Date(from).getTime();
  const toTime = new Date(to).getTime();
  const grouped = new Map<
    Id,
    { hours: number; plannedHours: number; incidents: number; open: number }
  >();
  for (const event of events) {
    const start = Math.max(new Date(event.startedAt).getTime(), fromTime);
    const finish = Math.min(
      event.endedAt ? new Date(event.endedAt).getTime() : now.getTime(),
      toTime,
    );
    if (finish <= start) continue;
    const summary = grouped.get(event.vehicleId) ?? {
      hours: 0,
      plannedHours: 0,
      incidents: 0,
      open: 0,
    };
    const hours = (finish - start) / 3_600_000;
    summary.hours += hours;
    summary.plannedHours += event.planned ? hours : 0;
    summary.incidents += 1;
    summary.open += event.endedAt ? 0 : 1;
    grouped.set(event.vehicleId, summary);
  }
  return grouped;
}

export function calculateVehicleTco(
  vehicleId: Id,
  entries: CostLedgerEntry[],
  distanceKm: number,
  from: string,
  to: string,
): VehicleTco {
  const relevant = entries.filter(
    (entry) =>
      entry.vehicleId === vehicleId &&
      entry.occurredAt >= from &&
      entry.occurredAt <= to,
  );
  const sum = (...categories: CostLedgerEntry["category"][]) =>
    relevant
      .filter((entry) => categories.includes(entry.category))
      .reduce((total, entry) => total + entry.amount, 0);
  const acquisition = sum("acquisition");
  const depreciation = sum("depreciation");
  const fuel = sum("fuel");
  const maintenance = sum("maintenance");
  const compliance = sum("insurance", "registration");
  const disposalCredit = Math.max(0, -sum("disposal"));
  const other = sum("lease", "tax");
  const total =
    acquisition +
    depreciation +
    fuel +
    maintenance +
    compliance +
    other -
    disposalCredit;
  return {
    vehicleId,
    from,
    to,
    distanceKm,
    acquisition,
    depreciation,
    fuel,
    maintenance,
    compliance,
    other,
    disposalCredit,
    total,
    costPerKm: distanceKm > 0 ? total / distanceKm : undefined,
  };
}

export interface ReplacementScore {
  vehicleId: Id;
  ageScore: number;
  distanceScore: number;
  costScore: number;
  downtimeScore: number;
  safetyScore: number;
  total: number;
  recommendation: "retain" | "monitor" | "replace";
}

export function scoreReplacement(input: {
  vehicle: Vehicle;
  asOf: string;
  expectedLifeYears: number;
  expectedDistanceKm: number;
  maintenanceCost12Months: number;
  replacementValue: number;
  downtimeHours12Months: number;
  safetyDefects12Months: number;
}): ReplacementScore {
  const ageYears =
    (new Date(input.asOf).getTime() -
      new Date(input.vehicle.acquisitionDate).getTime()) /
    31_557_600_000;
  const clamp = (value: number) => Math.max(0, Math.min(100, value));
  const ageScore = clamp((ageYears / input.expectedLifeYears) * 100);
  const distanceScore = clamp(
    (input.vehicle.odometerKm / input.expectedDistanceKm) * 100,
  );
  const costScore = clamp(
    (input.maintenanceCost12Months /
      Math.max(input.replacementValue * 0.15, 1)) *
      100,
  );
  const downtimeScore = clamp((input.downtimeHours12Months / 240) * 100);
  const safetyScore = clamp(input.safetyDefects12Months * 20);
  const total =
    ageScore * 0.2 +
    distanceScore * 0.2 +
    costScore * 0.3 +
    downtimeScore * 0.2 +
    safetyScore * 0.1;
  return {
    vehicleId: input.vehicle.id,
    ageScore,
    distanceScore,
    costScore,
    downtimeScore,
    safetyScore,
    total,
    recommendation:
      total >= 75 ? "replace" : total >= 50 ? "monitor" : "retain",
  };
}
