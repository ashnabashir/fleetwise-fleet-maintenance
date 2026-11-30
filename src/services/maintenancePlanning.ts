import type {
  Id,
  ISODate,
  Priority,
  Vehicle,
  WorkOrder,
} from "../domain/types";

export type TriggerMode = "any" | "all";
export type PlanStatus = "current" | "due-soon" | "overdue" | "unknown";

export interface MaintenancePlan {
  id: Id;
  name: string;
  description: string;
  vehicleIds: Id[];
  triggerMode: TriggerMode;
  intervalDays?: number;
  intervalKm?: number;
  intervalEngineHours?: number;
  warningDays?: number;
  warningKm?: number;
  warningEngineHours?: number;
  estimatedLaborHours: number;
  estimatedPartsCost: number;
  priority: Priority;
  active: boolean;
  checklist: string[];
}

export interface MaintenanceCompletion {
  id: Id;
  planId: Id;
  vehicleId: Id;
  completedAt: ISODate;
  odometerKm?: number;
  engineHours?: number;
  workOrderId?: Id;
}

export interface VehicleMeter {
  vehicleId: Id;
  at: ISODate;
  odometerKm?: number;
  engineHours?: number;
}

export interface PlanDimension {
  kind: "time" | "distance" | "engine-hours";
  dueAt: number;
  current: number;
  remaining: number;
  warning: number;
  status: PlanStatus;
}

export interface PlanForecast {
  plan: MaintenancePlan;
  vehicle: Vehicle;
  completion?: MaintenanceCompletion;
  meter?: VehicleMeter;
  dimensions: PlanDimension[];
  status: PlanStatus;
  reason: string;
}

const dayNumber = (date: string | Date) =>
  new Date(date).getTime() / 86_400_000;

const dimensionStatus = (remaining: number, warning: number): PlanStatus =>
  remaining < 0 ? "overdue" : remaining <= warning ? "due-soon" : "current";

export function forecastMaintenancePlan(
  plan: MaintenancePlan,
  vehicle: Vehicle,
  completions: MaintenanceCompletion[],
  meter: VehicleMeter | undefined,
  today = new Date(),
): PlanForecast {
  const completion = completions
    .filter(
      (entry) => entry.planId === plan.id && entry.vehicleId === vehicle.id,
    )
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0];
  const dimensions: PlanDimension[] = [];
  if (plan.intervalDays) {
    const baseline = completion?.completedAt ?? vehicle.acquisitionDate;
    const dueAt = dayNumber(baseline) + plan.intervalDays;
    const current = dayNumber(today);
    const remaining = Math.ceil(dueAt - current);
    dimensions.push({
      kind: "time",
      dueAt,
      current,
      remaining,
      warning: plan.warningDays ?? 0,
      status: dimensionStatus(remaining, plan.warningDays ?? 0),
    });
  }
  if (plan.intervalKm) {
    const baseline = completion
      ? completion.odometerKm
      : vehicle.odometerKm;
    const current = meter?.odometerKm ?? vehicle.odometerKm;
    if (
      typeof baseline === "number" &&
      Number.isFinite(baseline) &&
      Number.isFinite(current)
    ) {
      const dueAt = baseline + plan.intervalKm;
      const remaining = dueAt - current;
      dimensions.push({
        kind: "distance",
        dueAt,
        current,
        remaining,
        warning: plan.warningKm ?? 0,
        status: dimensionStatus(remaining, plan.warningKm ?? 0),
      });
    }
  }
  if (plan.intervalEngineHours) {
    const baseline = completion
      ? completion.engineHours
      : vehicle.engineHours;
    const current = meter?.engineHours ?? vehicle.engineHours;
    if (baseline !== undefined && Number.isFinite(current)) {
      const dueAt = baseline + plan.intervalEngineHours;
      const remaining = dueAt - current;
      dimensions.push({
        kind: "engine-hours",
        dueAt,
        current,
        remaining,
        warning: plan.warningEngineHours ?? 0,
        status: dimensionStatus(remaining, plan.warningEngineHours ?? 0),
      });
    }
  }
  if (!dimensions.length)
    return {
      plan,
      vehicle,
      completion,
      meter,
      dimensions,
      status: "unknown",
      reason: "No usable trigger dimensions.",
    };
  const statuses = dimensions.map((dimension) => dimension.status);
  let status: PlanStatus;
  if (plan.triggerMode === "any") {
    status = statuses.includes("overdue")
      ? "overdue"
      : statuses.includes("due-soon")
        ? "due-soon"
        : "current";
  } else {
    status = statuses.every((item) => item === "overdue")
      ? "overdue"
      : statuses.every((item) => item === "overdue" || item === "due-soon")
        ? "due-soon"
        : "current";
  }
  const driving = [...dimensions].sort((a, b) => {
    const rank = { overdue: 0, "due-soon": 1, current: 2, unknown: 3 };
    return rank[a.status] - rank[b.status] || a.remaining - b.remaining;
  })[0];
  return {
    plan,
    vehicle,
    completion,
    meter,
    dimensions,
    status,
    reason: `${driving.kind} trigger has ${driving.remaining.toFixed(driving.kind === "time" ? 0 : 1)} remaining.`,
  };
}

export function forecastFleetMaintenance(
  plans: MaintenancePlan[],
  vehicles: Vehicle[],
  completions: MaintenanceCompletion[],
  meters: VehicleMeter[],
  today = new Date(),
) {
  return plans
    .filter((plan) => plan.active)
    .flatMap((plan) =>
      plan.vehicleIds.flatMap((vehicleId) => {
        const vehicle = vehicles.find(
          (candidate) => candidate.id === vehicleId,
        );
        if (!vehicle || vehicle.status === "retired") return [];
        const meter = meters
          .filter((entry) => entry.vehicleId === vehicleId)
          .sort((a, b) => b.at.localeCompare(a.at))[0];
        return [
          forecastMaintenancePlan(plan, vehicle, completions, meter, today),
        ];
      }),
    )
    .sort((a, b) => {
      const rank = { overdue: 0, "due-soon": 1, unknown: 2, current: 3 };
      return rank[a.status] - rank[b.status];
    });
}

export function bundleForecasts(
  forecasts: PlanForecast[],
  maximumBundleDays = 14,
  maximumBundleKm = 1500,
) {
  const byVehicle = new Map<Id, PlanForecast[]>();
  for (const forecast of forecasts.filter((item) =>
    ["overdue", "due-soon"].includes(item.status),
  )) {
    const group = byVehicle.get(forecast.vehicle.id) ?? [];
    group.push(forecast);
    byVehicle.set(forecast.vehicle.id, group);
  }
  return [...byVehicle]
    .map(([vehicleId, items]) => {
      const bundleable = items.filter((item) =>
        item.dimensions.some(
          (dimension) =>
            (dimension.kind === "time" &&
              dimension.remaining <= maximumBundleDays) ||
            (dimension.kind === "distance" &&
              dimension.remaining <= maximumBundleKm) ||
            dimension.status === "overdue",
        ),
      );
      return {
        vehicleId,
        items: bundleable,
        estimatedLaborHours: bundleable.reduce(
          (sum, item) => sum + item.plan.estimatedLaborHours,
          0,
        ),
        estimatedPartsCost: bundleable.reduce(
          (sum, item) => sum + item.plan.estimatedPartsCost,
          0,
        ),
        highestPriority: bundleable
          .map((item) => item.plan.priority)
          .sort((a, b) => priorityRank(a) - priorityRank(b))[0],
      };
    })
    .filter((bundle) => bundle.items.length);
}

const priorityRank = (priority: Priority) =>
  ({ critical: 0, high: 1, medium: 2, low: 3 })[priority];

export function workOrderFromPlanBundle(
  bundle: ReturnType<typeof bundleForecasts>[number],
  number: string,
  openedAt: string,
  odometerKm: number,
): WorkOrder {
  return {
    id: crypto.randomUUID(),
    number,
    vehicleId: bundle.vehicleId,
    title:
      bundle.items.length === 1
        ? bundle.items[0].plan.name
        : `${bundle.items.length} scheduled services`,
    description: bundle.items
      .map((item) => {
        const checklist = item.plan.checklist.length
          ? `\nChecklist:\n${item.plan.checklist.map((task) => `- ${task}`).join("\n")}`
          : "";
        return `${item.plan.name}: ${item.plan.description}${checklist}`;
      })
      .join("\n"),
    priority: bundle.highestPriority ?? "medium",
    status: "draft",
    openedAt,
    odometerKm,
    defectIds: [],
    scheduleIds: bundle.items.map((item) => item.plan.id),
    parts: [],
    labor: bundle.items.flatMap((item) =>
      item.plan.estimatedLaborHours
        ? [
            {
              id: crypto.randomUUID(),
              technician: "Unassigned",
              hours: item.plan.estimatedLaborHours,
              hourlyRate: 0,
              description: item.plan.name,
            },
          ]
        : [],
    ),
    taxRate: 0,
    discount: 0,
  };
}

export function validateMaintenancePlan(plan: MaintenancePlan): string[] {
  const errors: string[] = [];
  if (!plan.name.trim()) errors.push("Plan name is required.");
  if (!plan.vehicleIds.length) errors.push("At least one vehicle is required.");
  if (
    ![plan.intervalDays, plan.intervalKm, plan.intervalEngineHours].some(
      (value) => value !== undefined,
    )
  )
    errors.push("At least one interval is required.");
  if (
    [plan.intervalDays, plan.intervalKm, plan.intervalEngineHours].some(
      (value) => value !== undefined && value <= 0,
    )
  )
    errors.push("Intervals must be positive.");
  if (
    [plan.warningDays, plan.warningKm, plan.warningEngineHours].some(
      (value) => value !== undefined && value < 0,
    )
  )
    errors.push("Warning thresholds cannot be negative.");
  if (plan.estimatedLaborHours < 0 || plan.estimatedPartsCost < 0)
    errors.push("Estimates cannot be negative.");
  if (!plan.checklist.length)
    errors.push("Plan checklist must contain at least one task.");
  return errors;
}

export function completionFromWorkOrder(
  plan: MaintenancePlan,
  order: WorkOrder,
  engineHours?: number,
): MaintenanceCompletion {
  if (order.status !== "completed" || !order.completedAt)
    throw new Error("Work order must be completed.");
  if (!order.scheduleIds.includes(plan.id))
    throw new Error("Work order does not include maintenance plan.");
  return {
    id: crypto.randomUUID(),
    planId: plan.id,
    vehicleId: order.vehicleId,
    completedAt: order.completedAt,
    odometerKm: order.odometerKm,
    engineHours,
    workOrderId: order.id,
  };
}
