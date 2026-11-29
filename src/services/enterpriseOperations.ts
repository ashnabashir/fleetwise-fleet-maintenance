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
    | "capacity";
  message: string;
}

export function validateDispatchAssignment(
  job: DispatchJob,
  vehicle: Vehicle,
  driver: DriverProfile,
  otherJobs: DispatchJob[],
  vehicleCapacityKg?: number,
): DispatchConflict[] {
  const conflicts: DispatchConflict[] = [];
  if (vehicle.status !== "active")
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "vehicle-status",
      message: `${vehicle.unitNumber} is ${vehicle.status}.`,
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
    driver.licenseClass < job.requiredLicenseClass
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "license",
      message: `Driver requires license class ${job.requiredLicenseClass}.`,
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
  if (job.payloadKg && vehicleCapacityKg && job.payloadKg > vehicleCapacityKg)
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "capacity",
      message: `Payload exceeds capacity by ${job.payloadKg - vehicleCapacityKg} kg.`,
    });
  const overlaps = (candidate: DispatchJob) =>
    candidate.id !== job.id &&
    !["completed", "cancelled"].includes(candidate.status) &&
    candidate.startsAt < job.endsAt &&
    job.startsAt < candidate.endsAt;
  if (
    otherJobs.some(
      (candidate) => overlaps(candidate) && candidate.vehicleId === vehicle.id,
    )
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "vehicle-overlap",
      message: "Vehicle has an overlapping dispatch.",
    });
  if (
    otherJobs.some(
      (candidate) => overlaps(candidate) && candidate.driverId === driver.id,
    )
  )
    conflicts.push({
      jobId: job.id,
      severity: "blocking",
      code: "driver-overlap",
      message: "Driver has an overlapping dispatch.",
    });
  return conflicts;
}

export function assignDispatch(
  job: DispatchJob,
  vehicle: Vehicle,
  driver: DriverProfile,
  jobs: DispatchJob[],
  capacityKg?: number,
): DispatchJob {
  const conflicts = validateDispatchAssignment(
    job,
    vehicle,
    driver,
    jobs,
    capacityKg,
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
