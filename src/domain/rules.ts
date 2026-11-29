import { addDays, differenceInCalendarDays, parseISO } from "date-fns";
import type {
  DashboardMetrics,
  FleetState,
  FuelEfficiency,
  FuelLog,
  ServiceForecast,
  Vehicle,
  WorkOrder,
} from "./types";

export const money = (amount: number, currency = "USD") =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);

export const preciseMoney = (amount: number, currency = "USD") =>
  new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
    amount,
  );

export const shortDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(parseISO(value))
    : "—";

export const relativeDue = (days?: number) => {
  if (days === undefined) return "";
  if (days === 0) return "today";
  if (days < 0) return `${Math.abs(days)}d overdue`;
  return `in ${days}d`;
};

export const workOrderSubtotal = (order: WorkOrder) =>
  order.parts.reduce((sum, line) => sum + line.quantity * line.unitCost, 0) +
  order.labor.reduce((sum, line) => sum + line.hours * line.hourlyRate, 0);

export const workOrderTotal = (order: WorkOrder) => {
  const subtotal = workOrderSubtotal(order);
  return Math.max(0, subtotal - order.discount) * (1 + order.taxRate);
};

export const forecastSchedule = (
  state: Pick<FleetState, "vehicles" | "settings">,
  schedule: FleetState["schedules"][number],
  today = new Date(),
): ServiceForecast | undefined => {
  const vehicle = state.vehicles.find(
    (candidate) => candidate.id === schedule.vehicleId,
  );
  if (!vehicle || !schedule.active) return undefined;

  const dueDate =
    schedule.lastServiceDate && schedule.intervalDays
      ? addDays(parseISO(schedule.lastServiceDate), schedule.intervalDays)
      : undefined;
  const dueOdometerKm =
    schedule.lastServiceOdometerKm !== undefined && schedule.intervalKm
      ? schedule.lastServiceOdometerKm + schedule.intervalKm
      : undefined;
  const daysRemaining = dueDate
    ? differenceInCalendarDays(dueDate, today)
    : undefined;
  const kmRemaining =
    dueOdometerKm !== undefined
      ? dueOdometerKm - vehicle.odometerKm
      : undefined;

  const overdue =
    (daysRemaining !== undefined && daysRemaining < 0) ||
    (kmRemaining !== undefined && kmRemaining < 0);
  const dueSoon =
    (daysRemaining !== undefined &&
      daysRemaining <=
        Math.max(schedule.warningDays, state.settings.dueSoonDays)) ||
    (kmRemaining !== undefined &&
      kmRemaining <= Math.max(schedule.warningKm, state.settings.dueSoonKm));

  return {
    schedule,
    vehicle,
    dueDate: dueDate?.toISOString(),
    dueOdometerKm,
    daysRemaining,
    kmRemaining,
    status: overdue ? "overdue" : dueSoon ? "due-soon" : "current",
  };
};

export const allForecasts = (state: FleetState, today = new Date()) =>
  state.schedules
    .map((schedule) => forecastSchedule(state, schedule, today))
    .filter((forecast): forecast is ServiceForecast => Boolean(forecast))
    .sort((a, b) => {
      const rank = { overdue: 0, "due-soon": 1, scheduled: 2, current: 3 };
      const statusDifference = rank[a.status] - rank[b.status];
      if (statusDifference) return statusDifference;
      return (
        Math.min(a.daysRemaining ?? Infinity, a.kmRemaining ?? Infinity) -
        Math.min(b.daysRemaining ?? Infinity, b.kmRemaining ?? Infinity)
      );
    });

export const fuelEfficiencyForVehicle = (
  vehicle: Vehicle,
  logs: FuelLog[],
  anomalyThresholdPercent: number,
): FuelEfficiency[] => {
  const sorted = logs
    .filter((log) => log.vehicleId === vehicle.id)
    .sort((a, b) => b.odometerKm - a.odometerKm);

  const raw = sorted.map((log, index): FuelEfficiency => {
    const previousLog = sorted[index + 1];
    if (!previousLog || !log.fullTank || !previousLog.fullTank) {
      return { log, previousLog, isAnomaly: false };
    }

    const distanceKm = log.odometerKm - previousLog.odometerKm;
    if (distanceKm <= 0 || log.liters <= 0) {
      return {
        log,
        previousLog,
        distanceKm,
        isAnomaly: true,
        anomalyReason:
          distanceKm <= 0
            ? "Odometer did not increase"
            : "Fuel volume is invalid",
      };
    }
    return {
      log,
      previousLog,
      distanceKm,
      litersPer100Km: (log.liters / distanceKm) * 100,
      costPerKm: log.totalCost / distanceKm,
      isAnomaly: false,
    };
  });

  const usable = raw
    .map((entry) => entry.litersPer100Km)
    .filter((value): value is number => value !== undefined);
  const average = usable.length
    ? usable.reduce((sum, value) => sum + value, 0) / usable.length
    : 0;
  return raw.map((entry) => {
    if (!entry.litersPer100Km || !average || entry.isAnomaly) return entry;
    const deviation =
      (Math.abs(entry.litersPer100Km - average) / average) * 100;
    return deviation > anomalyThresholdPercent
      ? {
          ...entry,
          isAnomaly: true,
          anomalyReason: `${deviation.toFixed(0)}% from vehicle average`,
        }
      : entry;
  });
};

export const dashboardMetrics = (
  state: FleetState,
  today = new Date(),
): DashboardMetrics => {
  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const forecasts = allForecasts(state, today);
  return {
    activeVehicles: state.vehicles.filter(
      (vehicle) => vehicle.status === "active",
    ).length,
    unavailableVehicles: state.vehicles.filter((vehicle) =>
      ["in-service", "out-of-service"].includes(vehicle.status),
    ).length,
    overdueServices: forecasts.filter(
      (forecast) => forecast.status === "overdue",
    ).length,
    openDefects: state.defects.filter(
      (defect) => !["resolved"].includes(defect.status),
    ).length,
    criticalDefects: state.defects.filter(
      (defect) =>
        defect.priority === "critical" && defect.status !== "resolved",
    ).length,
    openWorkOrders: state.workOrders.filter(
      (order) => !["completed", "cancelled"].includes(order.status),
    ).length,
    maintenanceSpend30Days: state.workOrders
      .filter(
        (order) =>
          order.status === "completed" &&
          order.completedAt &&
          parseISO(order.completedAt) >= thirtyDaysAgo,
      )
      .reduce((sum, order) => sum + workOrderTotal(order), 0),
    fuelSpend30Days: state.fuelLogs
      .filter((log) => parseISO(log.fueledAt) >= thirtyDaysAgo)
      .reduce((sum, log) => sum + log.totalCost, 0),
  };
};

export const vehicleDisplayName = (vehicle?: Vehicle) =>
  vehicle
    ? `${vehicle.unitNumber} · ${vehicle.year} ${vehicle.make} ${vehicle.model}`
    : "Unknown vehicle";

export const validateVin = (vin: string) =>
  /^[A-HJ-NPR-Z0-9]{17}$/.test(vin.toUpperCase());

export const nextWorkOrderNumber = (orders: WorkOrder[]) => {
  const highest = orders.reduce((max, order) => {
    const parsed = Number(order.number.replace(/\D/g, ""));
    return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
  }, 1000);
  return `WO-${highest + 1}`;
};

export const priorityRank = (priority: string) =>
  ({ critical: 0, high: 1, medium: 2, low: 3 })[priority] ?? 4;
