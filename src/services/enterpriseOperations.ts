import type { ComplianceDocument, CostLedgerEntry } from "../domain/operations";
import type { Id, ISODate, Priority, Vehicle } from "../domain/types";
import type { DriverProfile } from "./assignmentService";

export interface AllocationCostCenter {
  id: Id;
  code: string;
  name: string;
  department: string;
  active: boolean;
}

export interface BudgetInput {
  id: Id;
  costCenterId: Id;
  fiscalYear: number;
  category: string;
  amount: number;
  committed: number;
  actual: number;
}

export interface DispatchJob {
  id: Id;
  reference: string;
  startsAt: ISODate;
  endsAt: ISODate;
  origin: string;
  destination: string;
  distanceKm: number;
  payloadKg?: number;
  requiredVehicleTypes: Vehicle["type"][];
  requiredLicenseClass?: string;
  requiredEndorsements: string[];
  priority: Priority;
  status: "unassigned" | "assigned" | "en-route" | "completed" | "cancelled";
  vehicleId?: Id;
  driverId?: Id;
  notes?: string;
  completion?: DispatchCompletion;
}

export interface DispatchCompletionInput {
  actualArrivalAt: ISODate;
  actualDistanceKm: number;
  fuelUsedLitres?: number;
  outcome: "delivered" | "partial" | "failed";
  exceptionNotes?: string;
}

export interface DispatchCompletion extends DispatchCompletionInput {
  closedAt: ISODate;
}

export interface DispatchPerformancePeriod {
  from: ISODate;
  to: ISODate;
}

export interface DispatchPerformanceComparison {
  metric:
    | "on-time-rate"
    | "exception-trips"
    | "distance-variance"
    | "fuel-efficiency";
  current: number;
  previous: number;
  difference: number;
  percentChange?: number;
  unit: "percentage-points" | "trips" | "percent" | "litres-per-100-km";
  higherIsBetter: boolean;
}

export interface DispatchLanePerformance {
  lane: string;
  trips: number;
  plannedDistanceKm: number;
  actualDistanceKm: number;
  fuelRecords: number;
  fuelCoveragePercent: number;
  fuelUsedLitres: number;
  fuelLitresPer100Km?: number;
  exceptions: number;
}

export interface DispatchDriverPerformance {
  driverId: Id;
  trips: number;
  actualDistanceKm: number;
  fuelRecords: number;
  fuelCoveragePercent: number;
  fuelUsedLitres: number;
  fuelLitresPer100Km?: number;
  lateArrivals: number;
  exceptions: number;
}

export interface DispatchTripIssue {
  code: "late-arrival" | "distance-variance" | "delivery-outcome" | "operator-note";
  severity: "warning" | "attention";
  message: string;
}

export interface DispatchTripPerformance {
  jobId: Id;
  reference: string;
  lane: string;
  priority: Priority;
  driverId?: Id;
  vehicleId?: Id;
  outcome: DispatchCompletionInput["outcome"];
  closedAt: ISODate;
  plannedStartAt: ISODate;
  plannedEndAt: ISODate;
  actualArrivalAt: ISODate;
  plannedDistanceKm: number;
  actualDistanceKm: number;
  distanceVarianceKm: number;
  distanceVariancePercent: number;
  delayMinutes: number;
  fuelUsedLitres?: number;
  exceptionNotes?: string;
  issues: DispatchTripIssue[];
}

export interface DispatchWeeklyPerformance {
  weekStarting: ISODate;
  trips: number;
  onTimeTrips: number;
  exceptions: number;
  plannedDistanceKm: number;
  actualDistanceKm: number;
}

export interface DispatchPerformanceSummary {
  period: DispatchPerformancePeriod;
  closedTrips: number;
  deliveredTrips: number;
  exceptions: number;
  lateArrivals: number;
  onTimeTrips: number;
  onTimePercent: number;
  plannedDistanceKm: number;
  actualDistanceKm: number;
  distanceVarianceKm: number;
  distanceVariancePercent: number;
  fuelRecords: number;
  fuelCoveragePercent: number;
  fuelUsedLitres: number;
  fuelLitresPer100Km?: number;
  averageDelayMinutes: number;
  tripsMissingVehicle: number;
  tripsMissingDriver: number;
  vehicleAssignmentCoveragePercent: number;
  driverAssignmentCoveragePercent: number;
  lanes: DispatchLanePerformance[];
  drivers: DispatchDriverPerformance[];
  weeks: DispatchWeeklyPerformance[];
  trips: DispatchTripPerformance[];
}

export interface DispatchConflict {
  jobId: Id;
  severity: "warning" | "blocking";
  code:
    | "vehicle-overlap"
    | "driver-overlap"
    | "vehicle-status"
    | "vehicle-type"
    | "license"
    | "endorsement"
    | "capacity"
    | "capacity-unknown"
    | "driver-status"
    | "license-expired"
    | "invalid-window"
    | "vehicle-turnaround"
    | "driver-turnaround"
    | "driver-duty";
  message: string;
}

export interface DispatchPlanningPolicy {
  turnaroundMinutes: number;
  maxDriverDutyHours: number;
  vehicleCapacitiesKg: Record<Id, number>;
}

export interface DispatchPairing {
  vehicleId: Id;
  driverId: Id;
  vehicleCapacityKg?: number;
  vehicleLoadJobs: number;
  driverLoadJobs: number;
  driverLoadHours: number;
  score: number;
}

export interface DispatchPlanningRow {
  jobId: Id;
  reference: string;
  startsAt: ISODate;
  priority: Priority;
  candidates: DispatchPairing[];
  blockers: string[];
  selectedCandidate?: DispatchPairing;
}

export interface DispatchPlan {
  date: ISODate;
  generatedAt: ISODate;
  policy: DispatchPlanningPolicy;
  rows: DispatchPlanningRow[];
  proposals: Array<{ jobId: Id; vehicleId: Id; driverId: Id }>;
  summary: {
    jobsReviewed: number;
    jobsProposed: number;
    jobsBlocked: number;
    proposedDistanceKm: number;
    proposedPayloadKg: number;
    estimatedDutyHours: number;
  };
}

export interface DispatchPlanningInput {
  date: ISODate;
  turnaroundMinutes: number;
  maxDriverDutyHours: number;
  vehicleCapacitiesKg: Record<Id, number>;
}

export interface DispatchAssignmentOptions {
  turnaroundMinutes?: number;
  maxDriverDutyHours?: number;
  vehicleCapacityKg?: number;
  requireDeclaredCapacity?: boolean;
}

function driverLicenseMeetsRequirement(actualClass: string, requiredClass: string) {
  const rank: Record<string, number> = { A: 3, B: 2, C: 1 };
  const actual = actualClass.trim().toUpperCase();
  const required = requiredClass.trim().toUpperCase();
  if (rank[actual] !== undefined && rank[required] !== undefined)
    return rank[actual] >= rank[required];
  return actual === required;
}

export function validateDispatchPlanningInput(
  input: DispatchPlanningInput,
): string[] {
  const errors: string[] = [];
  const date = new Date(`${input.date}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== input.date
  ) {
    errors.push("Planning date must use a real YYYY-MM-DD calendar date.");
  }
  if (
    !Number.isInteger(input.turnaroundMinutes) ||
    input.turnaroundMinutes < 0 ||
    input.turnaroundMinutes > 240
  ) {
    errors.push("Turnaround must be a whole number from 0 to 240 minutes.");
  }
  if (
    !Number.isFinite(input.maxDriverDutyHours) ||
    input.maxDriverDutyHours < 1 ||
    input.maxDriverDutyHours > 16
  ) {
    errors.push("Maximum daily driver duty must be between 1 and 16 hours.");
  }
  for (const [vehicleId, capacity] of Object.entries(input.vehicleCapacitiesKg)) {
    if (!vehicleId.trim() || !Number.isFinite(capacity) || capacity <= 0) {
      errors.push("Vehicle payload capacities must be positive finite values.");
      break;
    }
  }
  return errors;
}

export function validateDispatchAssignment(
  job: DispatchJob,
  vehicle: Vehicle,
  driver: DriverProfile,
  otherJobs: DispatchJob[],
  vehicleCapacityKg?: number,
  options: DispatchAssignmentOptions = {},
): DispatchConflict[] {
  const conflicts: DispatchConflict[] = [];
  const start = Date.parse(job.startsAt);
  const end = Date.parse(job.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "invalid-window",
      message: "Dispatch requires a valid time window with the end after the start.",
    });
  if (vehicle.status !== "active")
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "vehicle-status",
      message: `${vehicle.unitNumber} is ${vehicle.status}.`,
    });
  if (driver.status !== "active")
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "driver-status",
      message: `${driver.displayName} is ${driver.status}.`,
    });
  if (!job.requiredVehicleTypes.includes(vehicle.type))
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "vehicle-type",
      message: `${vehicle.type} does not meet job vehicle requirement.`,
    });
  if (
    job.requiredLicenseClass &&
    !driverLicenseMeetsRequirement(
      driver.licenseClass,
      job.requiredLicenseClass,
    )
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "license",
      message: `Driver requires license class ${job.requiredLicenseClass}.`,
    });
  const dutyEndDate = Number.isFinite(end)
    ? new Date(end).toISOString().slice(0, 10)
    : job.endsAt.slice(0, 10);
  if (driver.licenseExpiresAt < dutyEndDate)
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "license-expired",
      message: `Driver license expires before the dispatch ends (${driver.licenseExpiresAt}).`,
    });
  const missing = job.requiredEndorsements.filter(
    (endorsement) => !driver.endorsements.includes(endorsement),
  );
  if (missing.length)
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "endorsement",
      message: `Missing endorsements: ${missing.join(", ")}.`,
    });
  if (
    options.requireDeclaredCapacity &&
    job.payloadKg !== undefined &&
    job.payloadKg > 0 &&
    vehicleCapacityKg === undefined
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "capacity-unknown",
      message: `Payload capacity has not been recorded for ${vehicle.unitNumber}.`,
    });
  if (
    job.payloadKg !== undefined &&
    vehicleCapacityKg !== undefined &&
    job.payloadKg > vehicleCapacityKg
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "capacity",
      message: `Payload exceeds capacity by ${job.payloadKg - vehicleCapacityKg} kg.`,
    });
  const turnaroundMs = Math.max(0, options.turnaroundMinutes ?? 0) * 60_000;
  const overlaps = (candidate: DispatchJob) =>
    candidate.id !== job.id &&
    !["completed", "cancelled"].includes(candidate.status) &&
    Date.parse(candidate.startsAt) < end + turnaroundMs &&
    start < Date.parse(candidate.endsAt) + turnaroundMs;
  if (
    otherJobs.some(
      (candidate) => overlaps(candidate) && candidate.vehicleId === vehicle.id,
    )
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: options.turnaroundMinutes ? "vehicle-turnaround" : "vehicle-overlap",
      message: options.turnaroundMinutes
        ? `Vehicle needs at least ${options.turnaroundMinutes} minutes between dispatches.`
        : "Vehicle has an overlapping dispatch.",
    });
  if (
    otherJobs.some(
      (candidate) => overlaps(candidate) && candidate.driverId === driver.id,
    )
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: options.turnaroundMinutes ? "driver-turnaround" : "driver-overlap",
      message: options.turnaroundMinutes
        ? `Driver needs at least ${options.turnaroundMinutes} minutes between dispatches.`
        : "Driver has an overlapping dispatch.",
    });
  if (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    options.maxDriverDutyHours &&
    driverDutyConflicts(job, driver.id, otherJobs, options.maxDriverDutyHours)
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "driver-duty",
      message: `Assignment would exceed the ${options.maxDriverDutyHours}-hour daily duty limit.`,
    });
  return conflicts;
}

export function assignDispatch(
  job: DispatchJob,
  vehicle: Vehicle,
  driver: DriverProfile,
  jobs: DispatchJob[],
  capacityKg?: number,
  options: DispatchAssignmentOptions = {},
): DispatchJob {
  const conflicts = validateDispatchAssignment(
    job,
    vehicle,
    driver,
    jobs,
    capacityKg,
    options,
  );
  if (conflicts.some((conflict) => conflict.severity === "blocking"))
    throw new Error(conflicts.map((conflict) => conflict.message).join(" "));
  return {
    ...job,
    vehicleId: vehicle.id,
    driverId: driver.id,
    status: "assigned",
  };
}

const dispatchPriority: Record<Priority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const isOpenDispatch = (job: DispatchJob) =>
  !["completed", "cancelled"].includes(job.status);

function dutyWithinUtcDay(job: DispatchJob, dayStart: number, dayEnd: number) {
  const start = Date.parse(job.startsAt);
  const end = Date.parse(job.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.max(0, Math.min(end, dayEnd) - Math.max(start, dayStart));
}

function driverDutyConflicts(
  job: DispatchJob,
  driverId: Id,
  otherJobs: DispatchJob[],
  maxHours: number,
): boolean {
  const start = Date.parse(job.startsAt);
  const end = Date.parse(job.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
  const limitMs = maxHours * 60 * 60_000;
  const firstDay = new Date(start);
  firstDay.setUTCHours(0, 0, 0, 0);
  for (
    let dayStart = firstDay.getTime();
    dayStart < end;
    dayStart += 24 * 60 * 60_000
  ) {
    const dayEnd = dayStart + 24 * 60 * 60_000;
    const candidateDuty = dutyWithinUtcDay(job, dayStart, dayEnd);
    const assignedDuty = otherJobs
      .filter(
        (candidate) =>
          candidate.id !== job.id &&
          candidate.driverId === driverId &&
          isOpenDispatch(candidate),
      )
      .reduce(
        (total, candidate) =>
          total + dutyWithinUtcDay(candidate, dayStart, dayEnd),
        0,
      );
    if (candidateDuty + assignedDuty > limitMs) return true;
  }
  return false;
}

function dispatchDurationHours(job: DispatchJob) {
  const duration = Date.parse(job.endsAt) - Date.parse(job.startsAt);
  return Number.isFinite(duration) && duration > 0
    ? duration / (60 * 60_000)
    : 0;
}

export function createDispatchPlan(
  jobs: DispatchJob[],
  vehicles: Vehicle[],
  drivers: DriverProfile[],
  input: DispatchPlanningInput,
): DispatchPlan {
  const inputErrors = validateDispatchPlanningInput(input);
  if (inputErrors.length) throw new Error(inputErrors.join(" "));

  const policy: DispatchPlanningPolicy = {
    turnaroundMinutes: input.turnaroundMinutes,
    maxDriverDutyHours: input.maxDriverDutyHours,
    vehicleCapacitiesKg: { ...input.vehicleCapacitiesKg },
  };
  const stagedJobs = jobs.map((job) => ({ ...job }));
  const planningJobs = stagedJobs
    .filter(
      (job) =>
        job.status === "unassigned" &&
        job.startsAt.slice(0, 10) === input.date,
    )
    .sort(
      (a, b) =>
        dispatchPriority[b.priority] - dispatchPriority[a.priority] ||
        a.startsAt.localeCompare(b.startsAt) ||
        a.reference.localeCompare(b.reference),
    );
  const rows: DispatchPlanningRow[] = [];

  for (const job of planningJobs) {
    const candidates: DispatchPairing[] = [];
    const blockers = new Set<string>();
    for (const vehicle of vehicles) {
      for (const driver of drivers) {
        const capacity = policy.vehicleCapacitiesKg[vehicle.id];
        const conflicts = validateDispatchAssignment(
          job,
          vehicle,
          driver,
          stagedJobs,
          capacity,
          {
            turnaroundMinutes: policy.turnaroundMinutes,
            maxDriverDutyHours: policy.maxDriverDutyHours,
            requireDeclaredCapacity: true,
          },
        );
        if (conflicts.some((conflict) => conflict.severity === "blocking")) {
          conflicts.forEach((conflict) => blockers.add(conflict.message));
          continue;
        }
        const vehicleLoadJobs = stagedJobs.filter(
          (other) =>
            other.id !== job.id &&
            other.vehicleId === vehicle.id &&
            isOpenDispatch(other) &&
            other.startsAt.slice(0, 10) === input.date,
        ).length;
        const driverJobs = stagedJobs.filter(
          (other) =>
            other.id !== job.id &&
            other.driverId === driver.id &&
            isOpenDispatch(other) &&
            other.startsAt.slice(0, 10) === input.date,
        );
        const driverLoadJobs = driverJobs.length;
        const driverLoadHours = driverJobs.reduce(
          (hours, other) => hours + dispatchDurationHours(other),
          0,
        );
        const payloadRatio =
          job.payloadKg && capacity ? job.payloadKg / capacity : 0;
        candidates.push({
          vehicleId: vehicle.id,
          driverId: driver.id,
          vehicleCapacityKg: capacity,
          vehicleLoadJobs,
          driverLoadJobs,
          driverLoadHours,
          score:
            driverLoadHours * 3 +
            driverLoadJobs * 1.5 +
            vehicleLoadJobs * 1.5 +
            payloadRatio,
        });
      }
    }
    candidates.sort(
      (a, b) =>
        a.score - b.score ||
        a.vehicleId.localeCompare(b.vehicleId) ||
        a.driverId.localeCompare(b.driverId),
    );
    const selectedCandidate = candidates[0];
    if (selectedCandidate) {
      const vehicle = vehicles.find(
        (item) => item.id === selectedCandidate.vehicleId,
      );
      const driver = drivers.find(
        (item) => item.id === selectedCandidate.driverId,
      );
      if (vehicle && driver) {
        const stagedAssignment = assignDispatch(
          job,
          vehicle,
          driver,
          stagedJobs,
          selectedCandidate.vehicleCapacityKg,
          {
            turnaroundMinutes: policy.turnaroundMinutes,
            maxDriverDutyHours: policy.maxDriverDutyHours,
            requireDeclaredCapacity: true,
          },
        );
        const index = stagedJobs.findIndex((item) => item.id === job.id);
        stagedJobs[index] = stagedAssignment;
      }
    }
    rows.push({
      jobId: job.id,
      reference: job.reference,
      startsAt: job.startsAt,
      priority: job.priority,
      candidates,
      blockers: candidates.length
        ? []
        : blockers.size
          ? [...blockers]
          : ["No active vehicle and driver pairing is available."],
      selectedCandidate,
    });
  }

  const proposals = rows.flatMap((row) =>
    row.selectedCandidate
      ? [{
          jobId: row.jobId,
          vehicleId: row.selectedCandidate.vehicleId,
          driverId: row.selectedCandidate.driverId,
        }]
      : [],
  );
  const proposedJobs = planningJobs.filter((job) =>
    proposals.some((proposal) => proposal.jobId === job.id),
  );
  return {
    date: input.date,
    generatedAt: new Date().toISOString(),
    policy,
    rows,
    proposals,
    summary: {
      jobsReviewed: planningJobs.length,
      jobsProposed: proposals.length,
      jobsBlocked: planningJobs.length - proposals.length,
      proposedDistanceKm: proposedJobs.reduce(
        (total, job) => total + job.distanceKm,
        0,
      ),
      proposedPayloadKg: proposedJobs.reduce(
        (total, job) => total + (job.payloadKg ?? 0),
        0,
      ),
      estimatedDutyHours: proposedJobs.reduce(
        (total, job) => total + dispatchDurationHours(job),
        0,
      ),
    },
  };
}

export function applyDispatchPlan(
  jobs: DispatchJob[],
  vehicles: Vehicle[],
  drivers: DriverProfile[],
  proposals: Array<{ jobId: Id; vehicleId: Id; driverId: Id }>,
  policy: DispatchPlanningPolicy,
): DispatchJob[] {
  const validationDate =
    jobs.find((job) => job.id === proposals[0]?.jobId)?.startsAt.slice(0, 10) ??
    new Date().toISOString().slice(0, 10);
  const policyErrors = validateDispatchPlanningInput({
    date: validationDate,
    turnaroundMinutes: policy.turnaroundMinutes,
    maxDriverDutyHours: policy.maxDriverDutyHours,
    vehicleCapacitiesKg: policy.vehicleCapacitiesKg,
  });
  if (policyErrors.length) throw new Error(policyErrors.join(" "));

  const duplicateJobs = new Set<Id>();
  const stagedJobs = jobs.map((job) => ({ ...job }));
  for (const proposal of proposals) {
    if (duplicateJobs.has(proposal.jobId))
      throw new Error("A dispatch may only appear once in an assignment plan.");
    duplicateJobs.add(proposal.jobId);
    const job = stagedJobs.find((item) => item.id === proposal.jobId);
    const vehicle = vehicles.find((item) => item.id === proposal.vehicleId);
    const driver = drivers.find((item) => item.id === proposal.driverId);
    if (!job || job.status !== "unassigned" || !vehicle || !driver)
      throw new Error("The dispatch plan is stale; refresh it before applying.");
    const assigned = assignDispatch(
      job,
      vehicle,
      driver,
      stagedJobs,
      policy.vehicleCapacitiesKg[vehicle.id],
      {
        turnaroundMinutes: policy.turnaroundMinutes,
        maxDriverDutyHours: policy.maxDriverDutyHours,
        requireDeclaredCapacity: true,
      },
    );
    const index = stagedJobs.findIndex((item) => item.id === job.id);
    stagedJobs[index] = assigned;
  }
  return stagedJobs;
}

function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function dispatchPlanToCsv(
  plan: DispatchPlan,
  vehicles: Vehicle[],
  drivers: DriverProfile[],
): string {
  const rows = [
    [
      "Dispatch",
      "Start",
      "Priority",
      "Recommendation",
      "Vehicle",
      "Driver",
      "Payload capacity (kg)",
      "Alternative pairings",
      "Blockers",
    ],
    ...plan.rows.map((row) => {
      const pairing = row.selectedCandidate;
      const vehicle = vehicles.find((item) => item.id === pairing?.vehicleId);
      const driver = drivers.find((item) => item.id === pairing?.driverId);
      return [
        row.reference,
        row.startsAt,
        row.priority,
        pairing ? "Proposed" : "Blocked",
        vehicle?.unitNumber ?? "",
        driver?.displayName ?? "",
        pairing?.vehicleCapacityKg ?? "",
        Math.max(0, row.candidates.length - 1),
        row.blockers.join("; "),
      ];
    }),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function validateDispatchCompletion(
  job: DispatchJob,
  input: DispatchCompletionInput,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const arrival = Date.parse(input.actualArrivalAt);
  const start = Date.parse(job.startsAt);
  if (job.status !== "en-route")
    errors.push("Only an en-route dispatch can be closed out.");
  if (!Number.isFinite(arrival))
    errors.push("Record a valid actual arrival date and time.");
  else if (Number.isFinite(start) && arrival < start)
    errors.push("Actual arrival cannot be earlier than the dispatch start.");
  if (!Number.isFinite(input.actualDistanceKm) || input.actualDistanceKm <= 0)
    errors.push("Actual distance must be a positive number.");
  if (
    input.fuelUsedLitres !== undefined &&
    (!Number.isFinite(input.fuelUsedLitres) || input.fuelUsedLitres < 0)
  )
    errors.push("Fuel used must be zero or a positive number.");
  if (!["delivered", "partial", "failed"].includes(input.outcome))
    errors.push("Choose a valid delivery outcome.");
  const exceptionNotes = input.exceptionNotes?.trim() ?? "";
  if (input.outcome !== "delivered" && exceptionNotes.length < 8)
    errors.push("Add a short explanation for partial or failed deliveries.");
  if (exceptionNotes.length > 500)
    errors.push("Exception notes must be 500 characters or fewer.");
  if (
    Number.isFinite(input.actualDistanceKm) &&
    input.actualDistanceKm > 0 &&
    job.distanceKm > 0 &&
    Math.abs(input.actualDistanceKm - job.distanceKm) / job.distanceKm > 0.2
  )
    warnings.push("Actual distance differs from the planned distance by more than 20%.");
  if (
    Number.isFinite(arrival) &&
    Number.isFinite(Date.parse(job.endsAt)) &&
    arrival > Date.parse(job.endsAt)
  )
    warnings.push("Arrival was recorded after the planned dispatch window.");
  return { errors, warnings };
}

export function closeOutDispatch(
  job: DispatchJob,
  input: DispatchCompletionInput,
  closedAt = new Date().toISOString(),
): DispatchJob {
  const validation = validateDispatchCompletion(job, input);
  if (validation.errors.length) throw new Error(validation.errors.join(" "));
  if (!Number.isFinite(Date.parse(closedAt)))
    throw new Error("Close-out timestamp must be valid.");
  return {
    ...job,
    status: "completed",
    completion: {
      ...input,
      actualArrivalAt: new Date(input.actualArrivalAt).toISOString(),
      exceptionNotes: input.exceptionNotes?.trim() || undefined,
      closedAt: new Date(closedAt).toISOString(),
    },
  };
}

function isDateWithinPeriod(date: string, period: DispatchPerformancePeriod) {
  const day = date.slice(0, 10);
  return day >= period.from && day <= period.to;
}

function validDateRange(period: DispatchPerformancePeriod) {
  const from = new Date(`${period.from}T00:00:00.000Z`);
  const to = new Date(`${period.to}T00:00:00.000Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(period.from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(period.to) &&
    !Number.isNaN(from.getTime()) &&
    !Number.isNaN(to.getTime()) &&
    from.toISOString().slice(0, 10) === period.from &&
    to.toISOString().slice(0, 10) === period.to &&
    period.from <= period.to
  );
}

export function previousDispatchPeriod(
  period: DispatchPerformancePeriod,
): DispatchPerformancePeriod {
  if (!validDateRange(period))
    throw new Error("Performance period must be a valid inclusive date range.");
  const millisecondsPerDay = 24 * 60 * 60_000;
  const from = new Date(`${period.from}T00:00:00.000Z`).getTime();
  const to = new Date(`${period.to}T00:00:00.000Z`).getTime();
  const durationDays = Math.round((to - from) / millisecondsPerDay) + 1;
  const previousTo = from - millisecondsPerDay;
  const previousFrom = previousTo - (durationDays - 1) * millisecondsPerDay;
  return {
    from: new Date(previousFrom).toISOString().slice(0, 10),
    to: new Date(previousTo).toISOString().slice(0, 10),
  };
}

function percentageChange(current: number, previous: number) {
  return previous ? ((current - previous) / Math.abs(previous)) * 100 : undefined;
}

export function compareDispatchPerformance(
  current: DispatchPerformanceSummary,
  previous: DispatchPerformanceSummary,
): DispatchPerformanceComparison[] {
  const averageDistanceVariance = (report: DispatchPerformanceSummary) =>
    report.trips.length
      ? report.trips.reduce(
          (total, trip) => total + Math.abs(trip.distanceVariancePercent),
          0,
        ) / report.trips.length
      : 0;
  const comparisons: DispatchPerformanceComparison[] = [
    {
      metric: "on-time-rate",
      current: current.onTimePercent,
      previous: previous.onTimePercent,
      difference: current.onTimePercent - previous.onTimePercent,
      unit: "percentage-points",
      higherIsBetter: true,
    },
    {
      metric: "exception-trips",
      current: current.exceptions,
      previous: previous.exceptions,
      difference: current.exceptions - previous.exceptions,
      percentChange: percentageChange(current.exceptions, previous.exceptions),
      unit: "trips",
      higherIsBetter: false,
    },
    {
      metric: "distance-variance",
      current: averageDistanceVariance(current),
      previous: averageDistanceVariance(previous),
      difference: averageDistanceVariance(current) - averageDistanceVariance(previous),
      percentChange: percentageChange(
        averageDistanceVariance(current),
        averageDistanceVariance(previous),
      ),
      unit: "percent",
      higherIsBetter: false,
    },
  ];
  if (
    current.fuelLitresPer100Km !== undefined &&
    previous.fuelLitresPer100Km !== undefined
  ) {
    comparisons.push({
      metric: "fuel-efficiency",
      current: current.fuelLitresPer100Km,
      previous: previous.fuelLitresPer100Km,
      difference:
        current.fuelLitresPer100Km - previous.fuelLitresPer100Km,
      percentChange: percentageChange(
        current.fuelLitresPer100Km,
        previous.fuelLitresPer100Km,
      ),
      unit: "litres-per-100-km",
      higherIsBetter: false,
    });
  }
  return comparisons;
}

function mondayOfUtcWeek(date: string): ISODate {
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  const daysSinceMonday = (parsed.getUTCDay() + 6) % 7;
  parsed.setUTCDate(parsed.getUTCDate() - daysSinceMonday);
  return parsed.toISOString().slice(0, 10);
}

function tripIssues(
  completion: DispatchCompletion,
  delayMinutes: number,
  distanceVariancePercent: number,
): DispatchTripIssue[] {
  const issues: DispatchTripIssue[] = [];
  if (completion.outcome !== "delivered") {
    issues.push({
      code: "delivery-outcome",
      severity: "attention",
      message: `Delivery outcome recorded as ${completion.outcome}.`,
    });
  }
  if (delayMinutes > 0) {
    issues.push({
      code: "late-arrival",
      severity: "warning",
      message: `Arrival was ${Math.round(delayMinutes)} minutes after the planned end.`,
    });
  }
  if (Math.abs(distanceVariancePercent) > 20) {
    issues.push({
      code: "distance-variance",
      severity: "warning",
      message: `Actual distance differed from plan by ${distanceVariancePercent.toFixed(1)}%.`,
    });
  }
  if (completion.exceptionNotes) {
    issues.push({
      code: "operator-note",
      severity: "attention",
      message: completion.exceptionNotes,
    });
  }
  return issues;
}

export function analyzeDispatchPerformance(
  jobs: DispatchJob[],
  period: DispatchPerformancePeriod,
): DispatchPerformanceSummary {
  if (!validDateRange(period))
    throw new Error("Performance period must be a valid inclusive date range.");

  const closed = jobs.filter(
    (job) =>
      job.completion &&
      isDateWithinPeriod(job.completion.closedAt, period),
  );
  const laneStats = new Map<string, DispatchLanePerformance>();
  const driverStats = new Map<Id, DispatchDriverPerformance>();
  const weekStats = new Map<ISODate, DispatchWeeklyPerformance>();
  const trips: DispatchTripPerformance[] = [];
  let deliveredTrips = 0;
  let exceptions = 0;
  let lateArrivals = 0;
  let onTimeTrips = 0;
  let plannedDistanceKm = 0;
  let actualDistanceKm = 0;
  let fuelUsedLitres = 0;
  let fuelRecords = 0;
  let totalDelayMinutes = 0;
  let tripsMissingVehicle = 0;
  let tripsMissingDriver = 0;

  for (const job of closed) {
    const completion = job.completion;
    if (!completion) continue;
    const actualDistance = completion.actualDistanceKm;
    const fuel = completion.fuelUsedLitres ?? 0;
    if (completion.fuelUsedLitres !== undefined) fuelRecords += 1;
    const arrival = Date.parse(completion.actualArrivalAt);
    const scheduledEnd = Date.parse(job.endsAt);
    const delayMinutes =
      Number.isFinite(arrival) && Number.isFinite(scheduledEnd)
        ? Math.max(0, (arrival - scheduledEnd) / 60_000)
        : 0;
    const distanceVarianceKm = actualDistance - job.distanceKm;
    const distanceVariancePercent = job.distanceKm
      ? (distanceVarianceKm / job.distanceKm) * 100
      : 0;
    const issues = tripIssues(
      completion,
      delayMinutes,
      distanceVariancePercent,
    );
    const hadException = issues.length > 0;
    if (completion.outcome === "delivered") deliveredTrips += 1;
    if (hadException) exceptions += 1;
    if (delayMinutes > 0) lateArrivals += 1;
    else onTimeTrips += 1;
    if (!job.vehicleId) tripsMissingVehicle += 1;
    if (!job.driverId) tripsMissingDriver += 1;
    plannedDistanceKm += job.distanceKm;
    actualDistanceKm += actualDistance;
    fuelUsedLitres += fuel;
    totalDelayMinutes += delayMinutes;
    const trip: DispatchTripPerformance = {
      jobId: job.id,
      reference: job.reference,
      lane: `${job.origin} → ${job.destination}`,
      priority: job.priority,
      driverId: job.driverId,
      vehicleId: job.vehicleId,
      outcome: completion.outcome,
      closedAt: completion.closedAt,
      plannedStartAt: job.startsAt,
      plannedEndAt: job.endsAt,
      actualArrivalAt: completion.actualArrivalAt,
      plannedDistanceKm: job.distanceKm,
      actualDistanceKm: actualDistance,
      distanceVarianceKm,
      distanceVariancePercent,
      delayMinutes,
      fuelUsedLitres: completion.fuelUsedLitres,
      exceptionNotes: completion.exceptionNotes,
      issues,
    };
    trips.push(trip);

    const weekStarting = mondayOfUtcWeek(completion.closedAt);
    const week = weekStats.get(weekStarting) ?? {
      weekStarting,
      trips: 0,
      onTimeTrips: 0,
      exceptions: 0,
      plannedDistanceKm: 0,
      actualDistanceKm: 0,
    };
    week.trips += 1;
    if (delayMinutes <= 0) week.onTimeTrips += 1;
    if (hadException) week.exceptions += 1;
    week.plannedDistanceKm += job.distanceKm;
    week.actualDistanceKm += actualDistance;
    weekStats.set(weekStarting, week);

    const lane = trip.lane;
    const laneStat = laneStats.get(lane) ?? {
      lane,
      trips: 0,
      plannedDistanceKm: 0,
      actualDistanceKm: 0,
      fuelRecords: 0,
      fuelCoveragePercent: 0,
      fuelUsedLitres: 0,
      fuelLitresPer100Km: undefined,
      exceptions: 0,
    };
    laneStat.trips += 1;
    laneStat.plannedDistanceKm += job.distanceKm;
    laneStat.actualDistanceKm += actualDistance;
    laneStat.fuelUsedLitres += fuel;
    if (completion.fuelUsedLitres !== undefined) laneStat.fuelRecords += 1;
    laneStat.fuelCoveragePercent = (laneStat.fuelRecords / laneStat.trips) * 100;
    laneStat.fuelLitresPer100Km = laneStat.fuelRecords && laneStat.actualDistanceKm
      ? (laneStat.fuelUsedLitres / laneStat.actualDistanceKm) * 100
      : undefined;
    if (hadException) laneStat.exceptions += 1;
    laneStats.set(lane, laneStat);

    if (job.driverId) {
      const driverStat = driverStats.get(job.driverId) ?? {
        driverId: job.driverId,
        trips: 0,
        actualDistanceKm: 0,
        fuelRecords: 0,
        fuelCoveragePercent: 0,
        fuelUsedLitres: 0,
        fuelLitresPer100Km: undefined,
        lateArrivals: 0,
        exceptions: 0,
      };
      driverStat.trips += 1;
      driverStat.actualDistanceKm += actualDistance;
      driverStat.fuelUsedLitres += fuel;
      if (completion.fuelUsedLitres !== undefined) driverStat.fuelRecords += 1;
      driverStat.fuelCoveragePercent =
        (driverStat.fuelRecords / driverStat.trips) * 100;
      driverStat.fuelLitresPer100Km =
        driverStat.fuelRecords && driverStat.actualDistanceKm
          ? (driverStat.fuelUsedLitres / driverStat.actualDistanceKm) * 100
          : undefined;
      if (delayMinutes > 0) driverStat.lateArrivals += 1;
      if (hadException) driverStat.exceptions += 1;
      driverStats.set(job.driverId, driverStat);
    }
  }

  const distanceVarianceKm = actualDistanceKm - plannedDistanceKm;
  return {
    period,
    closedTrips: closed.length,
    deliveredTrips,
    exceptions,
    lateArrivals,
    plannedDistanceKm,
    actualDistanceKm,
    distanceVarianceKm,
    distanceVariancePercent: plannedDistanceKm
      ? (distanceVarianceKm / plannedDistanceKm) * 100
      : 0,
    onTimeTrips,
    onTimePercent: closed.length ? (onTimeTrips / closed.length) * 100 : 0,
    fuelRecords,
    fuelCoveragePercent: closed.length
      ? (fuelRecords / closed.length) * 100
      : 0,
    fuelUsedLitres,
    fuelLitresPer100Km: fuelRecords && actualDistanceKm
      ? (fuelUsedLitres / actualDistanceKm) * 100
      : undefined,
    averageDelayMinutes: closed.length
      ? totalDelayMinutes / closed.length
      : 0,
    tripsMissingVehicle,
    tripsMissingDriver,
    vehicleAssignmentCoveragePercent: closed.length
      ? ((closed.length - tripsMissingVehicle) / closed.length) * 100
      : 0,
    driverAssignmentCoveragePercent: closed.length
      ? ((closed.length - tripsMissingDriver) / closed.length) * 100
      : 0,
    lanes: [...laneStats.values()].sort(
      (a, b) => b.trips - a.trips || a.lane.localeCompare(b.lane),
    ),
    drivers: [...driverStats.values()].sort(
      (a, b) => b.trips - a.trips || a.driverId.localeCompare(b.driverId),
    ),
    weeks: [...weekStats.values()].sort((a, b) =>
      a.weekStarting.localeCompare(b.weekStarting),
    ),
    trips: trips.sort(
      (a, b) =>
        b.closedAt.localeCompare(a.closedAt) ||
        a.reference.localeCompare(b.reference),
    ),
  };
}

export function dispatchPerformanceToCsv(
  report: DispatchPerformanceSummary,
): string {
  const rows = [
    ["FleetWise dispatch performance", `${report.period.from} to ${report.period.to}`],
    ["Closed trips", report.closedTrips],
    ["Delivered", report.deliveredTrips],
    ["Exceptions", report.exceptions],
    ["Late arrivals", report.lateArrivals],
    ["On-time trips", report.onTimeTrips],
    ["On-time rate percent", report.onTimePercent.toFixed(1)],
    ["Planned distance km", report.plannedDistanceKm.toFixed(1)],
    ["Actual distance km", report.actualDistanceKm.toFixed(1)],
    ["Distance variance km", report.distanceVarianceKm.toFixed(1)],
    ["Fuel records", report.fuelRecords],
    ["Fuel coverage percent", report.fuelCoveragePercent.toFixed(1)],
    ["Vehicle assignment coverage percent", report.vehicleAssignmentCoveragePercent.toFixed(1)],
    ["Driver assignment coverage percent", report.driverAssignmentCoveragePercent.toFixed(1)],
    ["Trips missing vehicle assignment", report.tripsMissingVehicle],
    ["Trips missing driver assignment", report.tripsMissingDriver],
    ["Fuel used litres", report.fuelUsedLitres.toFixed(1)],
    ["Fuel litres per 100 km", report.fuelLitresPer100Km?.toFixed(2) ?? "n/a"],
    [],
    [
      "Route",
      "Trips",
      "Planned distance km",
      "Actual distance km",
      "Fuel used litres",
      "Fuel records",
      "Fuel coverage percent",
      "Fuel litres per 100 km",
      "Exceptions",
    ],
    ...report.lanes.map((lane) => [
      lane.lane,
      lane.trips,
      lane.plannedDistanceKm.toFixed(1),
      lane.actualDistanceKm.toFixed(1),
      lane.fuelUsedLitres.toFixed(1),
      lane.fuelRecords,
      lane.fuelCoveragePercent.toFixed(1),
      lane.fuelLitresPer100Km?.toFixed(2) ?? "n/a",
      lane.exceptions,
    ]),
    [],
    [
      "Driver ID",
      "Trips",
      "Actual distance km",
      "Fuel used litres",
      "Fuel records",
      "Fuel coverage percent",
      "Fuel litres per 100 km",
      "Late arrivals",
      "Exceptions",
    ],
    ...report.drivers.map((driver) => [
      driver.driverId,
      driver.trips,
      driver.actualDistanceKm.toFixed(1),
      driver.fuelUsedLitres.toFixed(1),
      driver.fuelRecords,
      driver.fuelCoveragePercent.toFixed(1),
      driver.fuelLitresPer100Km?.toFixed(2) ?? "n/a",
      driver.lateArrivals,
      driver.exceptions,
    ]),
    [],
    [
      "Week starting",
      "Trips",
      "On-time trips",
      "Exceptions",
      "Planned distance km",
      "Actual distance km",
    ],
    ...report.weeks.map((week) => [
      week.weekStarting,
      week.trips,
      week.onTimeTrips,
      week.exceptions,
      week.plannedDistanceKm.toFixed(1),
      week.actualDistanceKm.toFixed(1),
    ]),
    [],
    [
      "Dispatch",
      "Route",
      "Priority",
      "Outcome",
      "Driver ID",
      "Vehicle ID",
      "Closed at",
      "Planned end",
      "Actual arrival",
      "Delay minutes",
      "Planned distance km",
      "Actual distance km",
      "Distance variance percent",
      "Fuel used litres",
      "Review issues",
      "Operator notes",
    ],
    ...report.trips.map((trip) => [
      trip.reference,
      trip.lane,
      trip.priority,
      trip.outcome,
      trip.driverId ?? "",
      trip.vehicleId ?? "",
      trip.closedAt,
      trip.plannedEndAt,
      trip.actualArrivalAt,
      trip.delayMinutes.toFixed(0),
      trip.plannedDistanceKm.toFixed(1),
      trip.actualDistanceKm.toFixed(1),
      trip.distanceVariancePercent.toFixed(1),
      trip.fuelUsedLitres?.toFixed(1) ?? "",
      trip.issues.map((issue) => issue.message).join("; "),
      trip.exceptionNotes ?? "",
    ]),
  ];
  return rows.map((row) => row.map((cell) => csvCell(cell ?? "")).join(",")).join("\r\n");
}

export interface InsurancePolicy {
  id: Id;
  number: string;
  provider: string;
  startsAt: ISODate;
  endsAt: ISODate;
  coverageType:
    "liability" | "collision" | "comprehensive" | "cargo" | "roadside";
  vehicleIds: Id[];
  limit: number;
  deductible: number;
  annualPremium: number;
  status: "draft" | "active" | "expired" | "cancelled";
  brokerEmail?: string;
}

export interface InsuranceClaim {
  id: Id;
  policyId: Id;
  vehicleId: Id;
  incidentId?: Id;
  occurredAt: ISODate;
  reportedAt: ISODate;
  description: string;
  claimedAmount: number;
  deductible: number;
  reserveAmount: number;
  paidAmount: number;
  status:
    | "draft"
    | "submitted"
    | "investigating"
    | "approved"
    | "denied"
    | "paid"
    | "closed";
  adjuster?: string;
  externalReference?: string;
  documents: Id[];
}

const claimTransitions: Record<
  InsuranceClaim["status"],
  InsuranceClaim["status"][]
> = {
  draft: ["submitted"],
  submitted: ["investigating", "denied"],
  investigating: ["approved", "denied"],
  approved: ["paid"],
  denied: ["closed"],
  paid: ["closed"],
  closed: [],
};

export function transitionClaim(
  claim: InsuranceClaim,
  status: InsuranceClaim["status"],
  patch: Partial<InsuranceClaim> = {},
): InsuranceClaim {
  if (!claimTransitions[claim.status].includes(status))
    throw new Error(
      `Cannot transition claim from ${claim.status} to ${status}.`,
    );
  const next = { ...claim, ...patch, status };
  if (
    status === "submitted" &&
    (!next.description.trim() || next.claimedAmount <= 0)
  )
    throw new Error(
      "Submitted claim requires description and positive claimed amount.",
    );
  if (status === "approved" && next.reserveAmount <= 0)
    throw new Error("Approved claim requires a reserve.");
  if (
    status === "paid" &&
    (next.paidAmount <= 0 || next.paidAmount > next.reserveAmount)
  )
    throw new Error("Paid amount must be positive and within reserve.");
  return next;
}

export function claimNetCost(claim: InsuranceClaim) {
  return Math.max(0, claim.claimedAmount - claim.paidAmount) + claim.deductible;
}

export function assessPolicyCoverage(
  policy: InsurancePolicy,
  vehicleId: Id,
  at: ISODate,
) {
  const reasons: string[] = [];
  if (policy.status !== "active") reasons.push(`Policy is ${policy.status}.`);
  if (!policy.vehicleIds.includes(vehicleId))
    reasons.push("Vehicle is not endorsed.");
  if (at < policy.startsAt) reasons.push("Incident predates policy.");
  if (at > policy.endsAt) reasons.push("Incident occurred after expiration.");
  return { covered: reasons.length === 0, reasons };
}

export interface AllocationRule {
  id: Id;
  name: string;
  sourceCategory: CostLedgerEntry["category"];
  method: "vehicle" | "department" | "distance" | "equal";
  costCenterIds: Id[];
  percentages?: Record<Id, number>;
  active: boolean;
}

export interface AllocatedCost {
  sourceEntryId: Id;
  costCenterId: Id;
  amount: number;
  method: AllocationRule["method"];
  explanation: string;
}

export function allocateCost(
  entry: CostLedgerEntry,
  rule: AllocationRule,
  centers: AllocationCostCenter[],
  context: {
    vehicleDepartment?: string;
    distancesByCenter?: Record<Id, number>;
  } = {},
): AllocatedCost[] {
  if (!rule.active || entry.category !== rule.sourceCategory) return [];
  const eligible = centers.filter(
    (center) => center.active && rule.costCenterIds.includes(center.id),
  );
  if (!eligible.length)
    throw new Error("Allocation rule has no active cost centers.");
  let shares: Record<Id, number> = {};
  if (rule.method === "equal") {
    shares = Object.fromEntries(
      eligible.map((center) => [center.id, 1 / eligible.length]),
    );
  } else if (rule.method === "department") {
    const matched = eligible.filter(
      (center) => center.department === context.vehicleDepartment,
    );
    if (matched.length !== 1)
      throw new Error(
        "Department allocation requires exactly one matching cost center.",
      );
    shares = { [matched[0].id]: 1 };
  } else if (rule.method === "distance") {
    const distances = context.distancesByCenter ?? {};
    const total = eligible.reduce(
      (sum, center) => sum + (distances[center.id] ?? 0),
      0,
    );
    if (total <= 0)
      throw new Error("Distance allocation requires positive distance.");
    shares = Object.fromEntries(
      eligible.map((center) => [
        center.id,
        (distances[center.id] ?? 0) / total,
      ]),
    );
  } else {
    if (!rule.percentages)
      throw new Error("Vehicle allocation requires percentages.");
    const total = Object.values(rule.percentages).reduce(
      (sum, value) => sum + value,
      0,
    );
    if (Math.abs(total - 100) > 0.001)
      throw new Error("Allocation percentages must total 100%.");
    shares = Object.fromEntries(
      eligible.map((center) => [
        center.id,
        (rule.percentages?.[center.id] ?? 0) / 100,
      ]),
    );
  }
  const recipients = eligible.filter((center) => shares[center.id] > 0);
  if (!recipients.length) throw new Error("Allocation produced no recipients.");
  let allocated = 0;
  return recipients.map((center, index) => {
    const amount =
      index === recipients.length - 1
        ? entry.amount - allocated
        : Math.round(entry.amount * shares[center.id] * 100) / 100;
    allocated += amount;
    return {
      sourceEntryId: entry.id,
      costCenterId: center.id,
      amount,
      method: rule.method,
      explanation: `${rule.name}: ${(shares[center.id] * 100).toFixed(2)}% to ${center.code}`,
    };
  });
}

export function budgetPosition(budget: BudgetInput, additionalCommitment = 0) {
  if (budget.amount < 0 || budget.committed < 0 || budget.actual < 0)
    throw new Error("Budget values cannot be negative.");
  const available =
    budget.amount - budget.committed - budget.actual - additionalCommitment;
  const consumed = budget.committed + budget.actual + additionalCommitment;
  return {
    ...budget,
    additionalCommitment,
    available,
    consumed,
    percentConsumed: budget.amount ? (consumed / budget.amount) * 100 : 0,
    overBudget: available < 0,
  };
}

export interface RenewalTask {
  id: Id;
  documentId: Id;
  vehicleId?: Id;
  dueAt: ISODate;
  status: "planned" | "submitted" | "received" | "cancelled";
  owner: string;
  fee?: number;
  submittedAt?: ISODate;
  receivedAt?: ISODate;
  replacementDocumentId?: Id;
}

export function planRenewals(
  documents: ComplianceDocument[],
  existing: RenewalTask[],
  owner: string,
  today = new Date(),
): RenewalTask[] {
  return documents
    .flatMap((document) => {
      if (
        !document.expiresAt ||
        existing.some(
          (task) =>
            task.documentId === document.id &&
            !["received", "cancelled"].includes(task.status),
        )
      )
        return [];
      const earliest = Math.max(...document.reminderDays, 0);
      const due = new Date(document.expiresAt);
      due.setUTCDate(due.getUTCDate() - earliest);
      if (due > new Date(today.getTime() + 180 * 86_400_000)) return [];
      return [
        {
          id: crypto.randomUUID(),
          documentId: document.id,
          vehicleId: document.vehicleId,
          dueAt: due.toISOString(),
          status: "planned" as const,
          owner,
        },
      ];
    })
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

export function completeRenewal(
  task: RenewalTask,
  replacement: ComplianceDocument,
  receivedAt: ISODate,
): RenewalTask {
  if (task.status !== "submitted")
    throw new Error("Renewal must be submitted before receipt.");
  if (replacement.kind === "other")
    throw new Error(
      "Replacement document kind must match operational document.",
    );
  if (replacement.vehicleId !== task.vehicleId)
    throw new Error("Replacement vehicle does not match renewal.");
  return {
    ...task,
    status: "received",
    receivedAt,
    replacementDocumentId: replacement.id,
  };
}

export interface IntegrationEndpoint {
  id: Id;
  name: string;
  kind: "webhook" | "csv-drop" | "telematics" | "fuel-card" | "accounting";
  direction: "inbound" | "outbound" | "bidirectional";
  status: "active" | "paused" | "error";
  lastSuccessAt?: ISODate;
  lastErrorAt?: ISODate;
  lastError?: string;
  schedule?: string;
  configuration: Record<string, string | number | boolean>;
}

export interface IntegrationRun {
  id: Id;
  endpointId: Id;
  startedAt: ISODate;
  finishedAt?: ISODate;
  status: "running" | "succeeded" | "partially-succeeded" | "failed";
  readCount: number;
  createdCount: number;
  updatedCount: number;
  rejectedCount: number;
  error?: string;
}

export function finishIntegrationRun(
  run: IntegrationRun,
  counts: Pick<
    IntegrationRun,
    "readCount" | "createdCount" | "updatedCount" | "rejectedCount"
  >,
  error?: string,
  at = new Date(),
): IntegrationRun {
  if (run.status !== "running")
    throw new Error("Integration run is not active.");
  if (
    Object.values(counts).some((value) => !Number.isInteger(value) || value < 0)
  )
    throw new Error("Integration counts must be non-negative integers.");
  const status = error
    ? "failed"
    : counts.rejectedCount
      ? "partially-succeeded"
      : "succeeded";
  return { ...run, ...counts, status, error, finishedAt: at.toISOString() };
}
