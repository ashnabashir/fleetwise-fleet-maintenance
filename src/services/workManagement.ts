import type { ApprovalRequest } from "../domain/operations";
import type {
  Id,
  LaborLine,
  PartLine,
  Priority,
  WorkOrder,
  WorkOrderStatus,
} from "../domain/types";

export interface WorkEstimate {
  id: Id;
  workOrderId: Id;
  version: number;
  createdAt: string;
  createdBy: string;
  expiresAt?: string;
  parts: PartLine[];
  labor: LaborLine[];
  subletCost: number;
  shopSuppliesRate: number;
  taxRate: number;
  discount: number;
  note?: string;
  state: "draft" | "submitted" | "accepted" | "declined" | "superseded";
}

export interface Technician {
  id: Id;
  displayName: string;
  active: boolean;
  skills: string[];
  certifications: Array<{ name: string; expiresAt?: string }>;
  shiftStartHour: number;
  shiftEndHour: number;
  hourlyCost: number;
}

export interface TechnicianBooking {
  id: Id;
  technicianId: Id;
  workOrderId: Id;
  startsAt: string;
  endsAt: string;
  status: "planned" | "active" | "completed" | "cancelled";
  task: string;
}

export interface WorkLog {
  id: Id;
  workOrderId: Id;
  technicianId: Id;
  startedAt: string;
  endedAt?: string;
  breakMinutes: number;
  description: string;
  billable: boolean;
}

export interface ApprovalPolicy {
  thresholds: Array<{ amount: number; approverRole: string }>;
  emergencyBypassPriorities: Priority[];
  expirationHours: number;
}

export const defaultApprovalPolicy: ApprovalPolicy = {
  thresholds: [
    { amount: 500, approverRole: "fleet-manager" },
    { amount: 2500, approverRole: "operations-director" },
    { amount: 10000, approverRole: "finance-director" },
  ],
  emergencyBypassPriorities: ["critical"],
  expirationHours: 72,
};

export function estimateTotals(estimate: WorkEstimate) {
  const parts = estimate.parts.reduce(
    (sum, line) => sum + line.quantity * line.unitCost,
    0,
  );
  const labor = estimate.labor.reduce(
    (sum, line) => sum + line.hours * line.hourlyRate,
    0,
  );
  const shopSupplies = labor * estimate.shopSuppliesRate;
  const subtotal = parts + labor + estimate.subletCost + shopSupplies;
  const discounted = Math.max(0, subtotal - estimate.discount);
  const tax = discounted * estimate.taxRate;
  return {
    parts,
    labor,
    sublet: estimate.subletCost,
    shopSupplies,
    subtotal,
    discount: estimate.discount,
    tax,
    total: discounted + tax,
  };
}

export function validateEstimate(
  estimate: WorkEstimate,
  now = new Date(),
): string[] {
  const errors: string[] = [];
  if (!estimate.parts.length && !estimate.labor.length && !estimate.subletCost)
    errors.push("Estimate requires parts, labor, or sublet work.");
  if (estimate.parts.some((line) => line.quantity <= 0 || line.unitCost < 0))
    errors.push("Part quantities must be positive and costs non-negative.");
  if (estimate.labor.some((line) => line.hours <= 0 || line.hourlyRate < 0))
    errors.push("Labor hours must be positive and rates non-negative.");
  if (estimate.subletCost < 0 || estimate.discount < 0)
    errors.push("Sublet and discount cannot be negative.");
  if (estimate.shopSuppliesRate < 0 || estimate.shopSuppliesRate > 0.25)
    errors.push("Shop supplies rate must be between 0% and 25%.");
  if (estimate.taxRate < 0 || estimate.taxRate > 0.3)
    errors.push("Tax rate must be between 0% and 30%.");
  if (
    estimate.expiresAt &&
    new Date(estimate.expiresAt) < now &&
    !["declined", "superseded"].includes(estimate.state)
  )
    errors.push("Estimate is expired.");
  return errors;
}

export function requiredApprovals(
  estimate: WorkEstimate,
  order: WorkOrder,
  policy = defaultApprovalPolicy,
  now = new Date(),
): ApprovalRequest[] {
  if (policy.emergencyBypassPriorities.includes(order.priority)) return [];
  const total = estimateTotals(estimate).total;
  const applicable = policy.thresholds.filter(
    (threshold) => total >= threshold.amount,
  );
  return applicable.map((threshold) => ({
    id: crypto.randomUUID(),
    workOrderId: order.id,
    state: "pending",
    requestedAt: now.toISOString(),
    requestedBy: estimate.createdBy,
    thresholdAmount: threshold.amount,
    estimatedAmount: total,
    approverRole: threshold.approverRole,
    expiresAt: new Date(
      now.getTime() + policy.expirationHours * 3_600_000,
    ).toISOString(),
  }));
}

export function decideApproval(
  request: ApprovalRequest,
  decision: "approved" | "rejected",
  actor: string,
  actorRoles: string[],
  reason: string | undefined,
  at = new Date(),
): ApprovalRequest {
  if (request.state !== "pending")
    throw new Error("Approval request is not pending.");
  if (!actorRoles.includes(request.approverRole))
    throw new Error(`Decision requires role ${request.approverRole}.`);
  if (request.expiresAt && new Date(request.expiresAt) < at)
    throw new Error("Approval request expired.");
  if (decision === "rejected" && !reason?.trim())
    throw new Error("Rejection reason is required.");
  return {
    ...request,
    state: decision,
    decidedAt: at.toISOString(),
    decidedBy: actor,
    reason: reason?.trim(),
  };
}

const transitions: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  draft: ["scheduled", "cancelled"],
  scheduled: ["in-progress", "cancelled"],
  "in-progress": ["waiting-parts", "completed", "cancelled"],
  "waiting-parts": ["in-progress", "cancelled"],
  completed: [],
  cancelled: [],
};

export function transitionWorkOrder(
  order: WorkOrder,
  next: WorkOrderStatus,
  approvals: ApprovalRequest[],
  at = new Date(),
): WorkOrder {
  if (!transitions[order.status].includes(next))
    throw new Error(
      `Cannot transition work order from ${order.status} to ${next}.`,
    );
  if (
    next === "scheduled" &&
    approvals.some((approval) => approval.state !== "approved")
  )
    throw new Error("Required approvals are not complete.");
  if (next === "completed") {
    if (!order.labor.length && !order.parts.length)
      throw new Error("Completed work order requires recorded parts or labor.");
    if (order.defectIds.length && !order.notes?.trim())
      throw new Error("Corrective work requires completion notes.");
  }
  return {
    ...order,
    status: next,
    completedAt: next === "completed" ? at.toISOString() : order.completedAt,
  };
}

export function bookingConflicts(
  candidate: TechnicianBooking,
  bookings: TechnicianBooking[],
) {
  const start = new Date(candidate.startsAt);
  const end = new Date(candidate.endsAt);
  if (end <= start) throw new Error("Booking end must follow start.");
  return bookings.filter(
    (booking) =>
      booking.id !== candidate.id &&
      booking.technicianId === candidate.technicianId &&
      booking.status !== "cancelled" &&
      new Date(candidate.startsAt) < new Date(booking.endsAt) &&
      new Date(booking.startsAt) < new Date(candidate.endsAt),
  );
}

export function scheduleTechnician(
  booking: TechnicianBooking,
  technician: Technician,
  bookings: TechnicianBooking[],
  requiredSkills: string[],
): string[] {
  const errors: string[] = [];
  if (!technician.active) errors.push("Technician is inactive.");
  const missing = requiredSkills.filter(
    (skill) => !technician.skills.includes(skill),
  );
  if (missing.length)
    errors.push(`Technician lacks skills: ${missing.join(", ")}.`);
  const expired = technician.certifications.filter(
    (certification) =>
      certification.expiresAt && certification.expiresAt < booking.startsAt,
  );
  if (expired.length)
    errors.push(
      `Technician certifications expire before work: ${expired.map((item) => item.name).join(", ")}.`,
    );
  const startHour = new Date(booking.startsAt).getHours();
  const endHour = new Date(booking.endsAt).getHours() || 24;
  if (
    startHour < technician.shiftStartHour ||
    endHour > technician.shiftEndHour
  )
    errors.push("Booking is outside technician shift.");
  if (bookingConflicts(booking, bookings).length)
    errors.push("Technician has a conflicting booking.");
  return errors;
}

export function workLogHours(log: WorkLog, now = new Date()) {
  const end = log.endedAt ? new Date(log.endedAt) : now;
  const start = new Date(log.startedAt);
  const minutes = (end.getTime() - start.getTime()) / 60_000 - log.breakMinutes;
  if (minutes < 0) throw new Error("Work log duration cannot be negative.");
  return minutes / 60;
}

export function laborFromLogs(
  logs: WorkLog[],
  technicians: Technician[],
  billingMultiplier = 1.5,
): LaborLine[] {
  return logs
    .filter((log) => log.endedAt)
    .map((log) => {
      const technician = technicians.find(
        (candidate) => candidate.id === log.technicianId,
      );
      if (!technician)
        throw new Error(`Unknown technician ${log.technicianId}.`);
      return {
        id: log.id,
        technician: technician.displayName,
        hours: workLogHours(log),
        hourlyRate: log.billable
          ? technician.hourlyCost * billingMultiplier
          : 0,
        description: log.description,
      };
    });
}

export function technicianUtilization(
  technicians: Technician[],
  logs: WorkLog[],
  periodStart: string,
  periodEnd: string,
) {
  const periodHours =
    (new Date(periodEnd).getTime() - new Date(periodStart).getTime()) /
    3_600_000;
  if (periodHours <= 0) throw new Error("Reporting period must be positive.");
  return technicians.map((technician) => {
    const relevant = logs.filter(
      (log) =>
        log.technicianId === technician.id &&
        log.startedAt >= periodStart &&
        log.startedAt < periodEnd,
    );
    const workedHours = relevant.reduce(
      (sum, log) => sum + workLogHours(log, new Date(periodEnd)),
      0,
    );
    const billableHours = relevant
      .filter((log) => log.billable)
      .reduce((sum, log) => sum + workLogHours(log, new Date(periodEnd)), 0);
    return {
      technicianId: technician.id,
      workedHours,
      billableHours,
      utilizationPercent: (workedHours / periodHours) * 100,
      billablePercent: workedHours ? (billableHours / workedHours) * 100 : 0,
    };
  });
}

export function compareEstimateActual(
  estimate: WorkEstimate,
  order: WorkOrder,
) {
  const estimated = estimateTotals(estimate);
  const actualParts = order.parts.reduce(
    (sum, line) => sum + line.quantity * line.unitCost,
    0,
  );
  const actualLabor = order.labor.reduce(
    (sum, line) => sum + line.hours * line.hourlyRate,
    0,
  );
  const actualSubtotal = actualParts + actualLabor;
  return {
    estimatedTotal: estimated.total,
    actualSubtotal,
    partsVariance: actualParts - estimated.parts,
    laborVariance: actualLabor - estimated.labor,
    totalVariance: actualSubtotal - estimated.total,
    variancePercent: estimated.total
      ? ((actualSubtotal - estimated.total) / estimated.total) * 100
      : undefined,
  };
}
