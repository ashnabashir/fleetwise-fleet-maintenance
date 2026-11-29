import type { Id, ISODate, Vehicle } from "../domain/types";

export type GovernanceStatus = "draft" | "active" | "complete" | "cancelled";
export type ApprovalState = "not-required" | "pending" | "approved" | "rejected";

export interface RecoveryCase {
  id: Id;
  claimId: Id;
  vehicleId: Id;
  openedAt: ISODate;
  incidentLocation: string;
  coordinator: string;
  towVendorId?: Id;
  repairVendorId?: Id;
  storageLocation?: string;
  estimatedRecoveryAt?: ISODate;
  recoveredAt?: ISODate;
  towCost: number;
  storageCost: number;
  repairEstimate: number;
  salvageEstimate: number;
  status:
    | "reported"
    | "tow-requested"
    | "secured"
    | "assessing"
    | "repairing"
    | "returned"
    | "total-loss"
    | "closed";
  milestones: RecoveryMilestone[];
}

export interface RecoveryMilestone {
  id: Id;
  caseId: Id;
  kind:
    | "tow-dispatched"
    | "vehicle-secured"
    | "estimate-received"
    | "repair-authorized"
    | "repair-completed"
    | "vehicle-returned"
    | "salvage-released";
  expectedAt: ISODate;
  completedAt?: ISODate;
  owner: string;
  note?: string;
}

const recoveryTransitions: Record<RecoveryCase["status"], RecoveryCase["status"][]> = {
  reported: ["tow-requested", "secured", "closed"],
  "tow-requested": ["secured", "closed"],
  secured: ["assessing", "closed"],
  assessing: ["repairing", "total-loss", "closed"],
  repairing: ["returned", "closed"],
  returned: ["closed"],
  "total-loss": ["closed"],
  closed: [],
};

export function transitionRecovery(
  recovery: RecoveryCase,
  status: RecoveryCase["status"],
  occurredAt: ISODate,
): RecoveryCase {
  if (!recoveryTransitions[recovery.status].includes(status)) {
    throw new Error(`Cannot move recovery from ${recovery.status} to ${status}.`);
  }
  if (status === "repairing" && recovery.repairEstimate <= 0) {
    throw new Error("A repair estimate is required before repair authorization.");
  }
  if (status === "returned" && !recovery.milestones.some((item) => item.kind === "repair-completed" && item.completedAt)) {
    throw new Error("Repair completion must be recorded before vehicle return.");
  }
  return {
    ...recovery,
    status,
    recoveredAt: status === "returned" ? occurredAt : recovery.recoveredAt,
  };
}

export function recoveryExposure(recovery: RecoveryCase) {
  const spent = recovery.towCost + recovery.storageCost;
  const repairPath = spent + recovery.repairEstimate;
  const totalLossPath = spent - recovery.salvageEstimate;
  return {
    spent,
    repairPath,
    totalLossPath,
    recommendedPath: repairPath <= totalLossPath ? "repair" as const : "total-loss" as const,
  };
}

export function overdueRecoveryMilestones(recovery: RecoveryCase, asOf: ISODate) {
  return recovery.milestones
    .filter((item) => !item.completedAt && item.expectedAt < asOf)
    .sort((left, right) => left.expectedAt.localeCompare(right.expectedAt));
}

export interface PartCatalogItem {
  id: Id;
  sku: string;
  description: string;
  category: string;
  unitOfMeasure: string;
  preferredVendorId?: Id;
  standardCost: number;
  reorderPoint: number;
  reorderQuantity: number;
  maximumQuantity: number;
  leadTimeDays: number;
  critical: boolean;
  active: boolean;
}

export interface PurchaseRequisition {
  id: Id;
  number: string;
  requestedAt: ISODate;
  requestedBy: string;
  costCenterId: Id;
  neededBy: ISODate;
  reason: string;
  lines: PurchaseRequisitionLine[];
  approval: ApprovalState;
  status: "draft" | "submitted" | "sourcing" | "ordered" | "fulfilled" | "cancelled";
}

export interface PurchaseRequisitionLine {
  id: Id;
  partId: Id;
  quantity: number;
  estimatedUnitCost: number;
  workOrderId?: Id;
}

export interface PurchaseOrder {
  id: Id;
  number: string;
  requisitionId?: Id;
  vendorId: Id;
  orderedAt: ISODate;
  expectedAt: ISODate;
  buyer: string;
  currency: string;
  freight: number;
  tax: number;
  status: "draft" | "sent" | "acknowledged" | "partially-received" | "received" | "cancelled";
  lines: PurchaseOrderLine[];
}

export interface PurchaseOrderLine {
  id: Id;
  partId: Id;
  orderedQuantity: number;
  receivedQuantity: number;
  rejectedQuantity: number;
  unitCost: number;
}

export interface PartReceipt {
  id: Id;
  purchaseOrderId: Id;
  receiptNumber: string;
  receivedAt: ISODate;
  receivedBy: string;
  packingSlip: string;
  locationId: Id;
  lines: PartReceiptLine[];
}

export interface PartReceiptLine {
  id: Id;
  purchaseOrderLineId: Id;
  partId: Id;
  quantity: number;
  rejectedQuantity: number;
  rejectionReason?: string;
  lotNumber?: string;
  unitCost: number;
}

export interface StockBalance {
  partId: Id;
  locationId: Id;
  onHand: number;
  reserved: number;
  available: number;
  averageCost: number;
  lastCountedAt?: ISODate;
}

export interface StockCount {
  id: Id;
  number: string;
  locationId: Id;
  scheduledAt: ISODate;
  startedAt?: ISODate;
  completedAt?: ISODate;
  assignedTo: string;
  status: "planned" | "counting" | "review" | "posted" | "cancelled";
  lines: StockCountLine[];
}

export interface StockCountLine {
  id: Id;
  partId: Id;
  expectedQuantity: number;
  countedQuantity?: number;
  reasonCode?: "damage" | "mis-pick" | "unrecorded-receipt" | "unrecorded-issue" | "other";
  note?: string;
}

export function requisitionTotal(requisition: PurchaseRequisition) {
  return requisition.lines.reduce(
    (total, line) => total + line.quantity * line.estimatedUnitCost,
    0,
  );
}

export function purchaseOrderTotal(order: PurchaseOrder) {
  const subtotal = order.lines.reduce(
    (total, line) => total + line.orderedQuantity * line.unitCost,
    0,
  );
  return {
    subtotal,
    freight: order.freight,
    tax: order.tax,
    total: subtotal + order.freight + order.tax,
  };
}

export function validatePurchaseOrder(order: PurchaseOrder) {
  const errors: string[] = [];
  if (!order.vendorId) errors.push("Vendor is required.");
  if (!order.lines.length) errors.push("At least one line is required.");
  if (order.expectedAt < order.orderedAt) errors.push("Expected date cannot precede order date.");
  order.lines.forEach((line, index) => {
    if (line.orderedQuantity <= 0) errors.push(`Line ${index + 1} quantity must be positive.`);
    if (line.unitCost < 0) errors.push(`Line ${index + 1} cost cannot be negative.`);
    if (line.receivedQuantity + line.rejectedQuantity > line.orderedQuantity) {
      errors.push(`Line ${index + 1} receipts exceed ordered quantity.`);
    }
  });
  return errors;
}

export function receivePurchaseOrder(
  order: PurchaseOrder,
  receipt: PartReceipt,
): PurchaseOrder {
  if (order.id !== receipt.purchaseOrderId) throw new Error("Receipt does not belong to this order.");
  const lines = order.lines.map((line) => {
    const receipts = receipt.lines.filter((item) => item.purchaseOrderLineId === line.id);
    const received = receipts.reduce((sum, item) => sum + item.quantity, 0);
    const rejected = receipts.reduce((sum, item) => sum + item.rejectedQuantity, 0);
    if (line.receivedQuantity + line.rejectedQuantity + received + rejected > line.orderedQuantity) {
      throw new Error(`Receipt exceeds ordered quantity for line ${line.id}.`);
    }
    return {
      ...line,
      receivedQuantity: line.receivedQuantity + received,
      rejectedQuantity: line.rejectedQuantity + rejected,
    };
  });
  const complete = lines.every(
    (line) => line.receivedQuantity + line.rejectedQuantity === line.orderedQuantity,
  );
  return {
    ...order,
    lines,
    status: complete ? "received" : "partially-received",
  };
}

export function applyReceiptToStock(
  balances: StockBalance[],
  receipt: PartReceipt,
): StockBalance[] {
  const next = balances.map((item) => ({ ...item }));
  for (const line of receipt.lines) {
    const accepted = line.quantity - line.rejectedQuantity;
    if (accepted <= 0) continue;
    const existing = next.find(
      (item) => item.partId === line.partId && item.locationId === receipt.locationId,
    );
    if (!existing) {
      next.push({
        partId: line.partId,
        locationId: receipt.locationId,
        onHand: accepted,
        reserved: 0,
        available: accepted,
        averageCost: line.unitCost,
      });
      continue;
    }
    const value = existing.onHand * existing.averageCost + accepted * line.unitCost;
    existing.onHand += accepted;
    existing.available = existing.onHand - existing.reserved;
    existing.averageCost = existing.onHand ? value / existing.onHand : 0;
  }
  return next;
}

export function postStockCount(
  count: StockCount,
  balances: StockBalance[],
  postedAt: ISODate,
): { count: StockCount; balances: StockBalance[]; adjustments: StockAdjustment[] } {
  if (count.status !== "review") throw new Error("Only reviewed counts can be posted.");
  if (count.lines.some((line) => line.countedQuantity === undefined)) {
    throw new Error("Every count line requires a counted quantity.");
  }
  const next = balances.map((item) => ({ ...item }));
  const adjustments: StockAdjustment[] = [];
  for (const line of count.lines) {
    const balance = next.find(
      (item) => item.partId === line.partId && item.locationId === count.locationId,
    );
    if (!balance) throw new Error(`No stock balance exists for ${line.partId}.`);
    const counted = line.countedQuantity ?? 0;
    const delta = counted - balance.onHand;
    if (delta !== 0 && !line.reasonCode) throw new Error(`Variance reason required for ${line.partId}.`);
    adjustments.push({
      partId: line.partId,
      locationId: count.locationId,
      quantity: delta,
      reason: line.reasonCode ?? "other",
      postedAt,
      sourceId: count.id,
    });
    balance.onHand = counted;
    balance.available = counted - balance.reserved;
    balance.lastCountedAt = postedAt;
  }
  return {
    count: { ...count, status: "posted", completedAt: postedAt },
    balances: next,
    adjustments,
  };
}

export interface StockAdjustment {
  partId: Id;
  locationId: Id;
  quantity: number;
  reason: string;
  postedAt: ISODate;
  sourceId: Id;
}

export function recommendedOrders(
  catalog: PartCatalogItem[],
  balances: StockBalance[],
  locationId: Id,
) {
  return catalog
    .filter((part) => part.active)
    .map((part) => {
      const available = balances
        .filter((item) => item.partId === part.id && item.locationId === locationId)
        .reduce((sum, item) => sum + item.available, 0);
      const suggestedQuantity = available <= part.reorderPoint
        ? Math.min(part.reorderQuantity, Math.max(0, part.maximumQuantity - available))
        : 0;
      return { part, available, suggestedQuantity, estimatedCost: suggestedQuantity * part.standardCost };
    })
    .filter((item) => item.suggestedQuantity > 0)
    .sort((left, right) => Number(right.part.critical) - Number(left.part.critical));
}

export interface TrainingCourse {
  id: Id;
  code: string;
  title: string;
  provider: string;
  validityMonths?: number;
  requiredLicenseClasses: string[];
  requiredVehicleTypes: Vehicle["type"][];
  active: boolean;
}

export interface TrainingRequirement {
  id: Id;
  courseId: Id;
  department?: string;
  licenseClass?: string;
  vehicleType?: Vehicle["type"];
  graceDays: number;
  mandatory: boolean;
}

export interface TrainingEnrollment {
  id: Id;
  driverId: Id;
  courseId: Id;
  enrolledAt: ISODate;
  scheduledAt?: ISODate;
  completedAt?: ISODate;
  expiresAt?: ISODate;
  score?: number;
  result: "enrolled" | "scheduled" | "passed" | "failed" | "waived";
  certificateDocumentId?: Id;
}

export interface DriverEligibilityInput {
  driverId: Id;
  status: string;
  department: string;
  licenseClass: string;
  licenseExpiresAt: ISODate;
  endorsements: string[];
  vehicleType: Vehicle["type"];
  requiredEndorsements: string[];
  asOf: ISODate;
}

export interface EligibilityFinding {
  code: "driver-status" | "license-expired" | "endorsement" | "training-missing" | "training-expired";
  blocking: boolean;
  message: string;
  courseId?: Id;
}

export function evaluateDriverEligibility(
  input: DriverEligibilityInput,
  requirements: TrainingRequirement[],
  courses: TrainingCourse[],
  enrollments: TrainingEnrollment[],
): EligibilityFinding[] {
  const findings: EligibilityFinding[] = [];
  if (input.status !== "active") {
    findings.push({ code: "driver-status", blocking: true, message: "Driver is not active." });
  }
  if (input.licenseExpiresAt < input.asOf) {
    findings.push({ code: "license-expired", blocking: true, message: "Driver license is expired." });
  }
  const missingEndorsements = input.requiredEndorsements.filter(
    (item) => !input.endorsements.includes(item),
  );
  if (missingEndorsements.length) {
    findings.push({
      code: "endorsement",
      blocking: true,
      message: `Missing endorsements: ${missingEndorsements.join(", ")}.`,
    });
  }
  const applicable = requirements.filter((requirement) => {
    if (requirement.department && requirement.department !== input.department) return false;
    if (requirement.licenseClass && requirement.licenseClass !== input.licenseClass) return false;
    if (requirement.vehicleType && requirement.vehicleType !== input.vehicleType) return false;
    return courses.some((course) => course.id === requirement.courseId && course.active);
  });
  for (const requirement of applicable) {
    const records = enrollments
      .filter((item) => item.driverId === input.driverId && item.courseId === requirement.courseId)
      .sort((left, right) => (right.completedAt ?? "").localeCompare(left.completedAt ?? ""));
    const latest = records[0];
    if (!latest || latest.result !== "passed") {
      findings.push({
        code: "training-missing",
        blocking: requirement.mandatory,
        message: "Required training has not been passed.",
        courseId: requirement.courseId,
      });
    } else if (latest.expiresAt && latest.expiresAt < input.asOf) {
      findings.push({
        code: "training-expired",
        blocking: requirement.mandatory,
        message: "Required training has expired.",
        courseId: requirement.courseId,
      });
    }
  }
  return findings;
}

export function completeTraining(
  enrollment: TrainingEnrollment,
  course: TrainingCourse,
  completedAt: ISODate,
  score: number,
  passed: boolean,
): TrainingEnrollment {
  if (score < 0 || score > 100) throw new Error("Training score must be between 0 and 100.");
  const expiry = course.validityMonths
    ? new Date(new Date(completedAt).setUTCMonth(new Date(completedAt).getUTCMonth() + course.validityMonths))
        .toISOString()
        .slice(0, 10)
    : undefined;
  return {
    ...enrollment,
    completedAt,
    score,
    result: passed ? "passed" : "failed",
    expiresAt: passed ? expiry : undefined,
  };
}

export interface ReplacementScenario {
  id: Id;
  name: string;
  vehicleId: Id;
  horizonYears: number;
  annualDiscountRate: number;
  annualInflationRate: number;
  currentMarketValue: number;
  currentAnnualMaintenance: number;
  currentAnnualFuel: number;
  currentAnnualDowntimeHours: number;
  downtimeHourlyCost: number;
  expectedMaintenanceGrowth: number;
  replacementPurchasePrice: number;
  replacementAnnualMaintenance: number;
  replacementAnnualFuel: number;
  replacementAnnualDowntimeHours: number;
  replacementResidualValue: number;
  incentives: number;
  disposalCost: number;
}

export interface ScenarioYear {
  year: number;
  keepCost: number;
  replaceCost: number;
  discountedKeepCost: number;
  discountedReplaceCost: number;
  cumulativeSavings: number;
}

export function evaluateReplacementScenario(scenario: ReplacementScenario) {
  if (scenario.horizonYears < 1 || scenario.horizonYears > 20) {
    throw new Error("Replacement horizon must be between 1 and 20 years.");
  }
  const years: ScenarioYear[] = [];
  let cumulativeKeep = 0;
  let cumulativeReplace = scenario.replacementPurchasePrice
    - scenario.incentives
    - scenario.currentMarketValue
    + scenario.disposalCost;
  for (let year = 1; year <= scenario.horizonYears; year += 1) {
    const inflation = (1 + scenario.annualInflationRate) ** (year - 1);
    const discount = (1 + scenario.annualDiscountRate) ** year;
    const maintenanceGrowth = (1 + scenario.expectedMaintenanceGrowth) ** (year - 1);
    const keepCost = (
      scenario.currentAnnualMaintenance * maintenanceGrowth
      + scenario.currentAnnualFuel
      + scenario.currentAnnualDowntimeHours * scenario.downtimeHourlyCost
    ) * inflation;
    let replaceCost = (
      scenario.replacementAnnualMaintenance
      + scenario.replacementAnnualFuel
      + scenario.replacementAnnualDowntimeHours * scenario.downtimeHourlyCost
    ) * inflation;
    if (year === scenario.horizonYears) replaceCost -= scenario.replacementResidualValue;
    const discountedKeepCost = keepCost / discount;
    const discountedReplaceCost = replaceCost / discount;
    cumulativeKeep += discountedKeepCost;
    cumulativeReplace += discountedReplaceCost;
    years.push({
      year,
      keepCost,
      replaceCost,
      discountedKeepCost,
      discountedReplaceCost,
      cumulativeSavings: cumulativeKeep - cumulativeReplace,
    });
  }
  return {
    years,
    keepNetPresentCost: cumulativeKeep,
    replaceNetPresentCost: cumulativeReplace,
    savings: cumulativeKeep - cumulativeReplace,
    recommendation: cumulativeReplace < cumulativeKeep ? "replace" as const : "retain" as const,
    breakEvenYear: years.find((item) => item.cumulativeSavings > 0)?.year,
  };
}

export interface VendorEvaluation {
  id: Id;
  vendorId: Id;
  periodStart: ISODate;
  periodEnd: ISODate;
  evaluator: string;
  onTimeDeliveries: number;
  totalDeliveries: number;
  acceptedItems: number;
  totalItems: number;
  quotedJobs: number;
  wonJobs: number;
  invoiceDisputes: number;
  safetyIncidents: number;
  averageResponseHours: number;
  averageCompletionHours: number;
  spend: number;
}

export interface VendorScoreWeights {
  delivery: number;
  quality: number;
  responsiveness: number;
  commercial: number;
  safety: number;
}

export interface VendorScore {
  vendorId: Id;
  delivery: number;
  quality: number;
  responsiveness: number;
  commercial: number;
  safety: number;
  overall: number;
  grade: "A" | "B" | "C" | "D";
  flags: string[];
}

const percentage = (numerator: number, denominator: number) =>
  denominator > 0 ? Math.min(100, Math.max(0, numerator / denominator * 100)) : 100;

export function scoreVendor(
  evaluation: VendorEvaluation,
  weights: VendorScoreWeights,
): VendorScore {
  const weightTotal = Object.values(weights).reduce((sum, value) => sum + value, 0);
  if (Math.abs(weightTotal - 100) > 0.001) throw new Error("Vendor score weights must total 100.");
  const delivery = percentage(evaluation.onTimeDeliveries, evaluation.totalDeliveries);
  const quality = percentage(evaluation.acceptedItems, evaluation.totalItems);
  const responsiveness = Math.max(0, 100 - evaluation.averageResponseHours * 4);
  const commercial = Math.max(0, 100 - percentage(evaluation.invoiceDisputes, Math.max(1, evaluation.totalDeliveries)));
  const safety = Math.max(0, 100 - evaluation.safetyIncidents * 25);
  const overall = (
    delivery * weights.delivery
    + quality * weights.quality
    + responsiveness * weights.responsiveness
    + commercial * weights.commercial
    + safety * weights.safety
  ) / 100;
  const flags: string[] = [];
  if (delivery < 85) flags.push("Delivery performance below target");
  if (quality < 95) flags.push("Quality acceptance below target");
  if (evaluation.invoiceDisputes > 2) flags.push("Repeated invoice disputes");
  if (evaluation.safetyIncidents > 0) flags.push("Safety incident requires review");
  return {
    vendorId: evaluation.vendorId,
    delivery,
    quality,
    responsiveness,
    commercial,
    safety,
    overall,
    grade: overall >= 90 ? "A" : overall >= 80 ? "B" : overall >= 70 ? "C" : "D",
    flags,
  };
}

export function rankVendors(
  evaluations: VendorEvaluation[],
  weights: VendorScoreWeights,
) {
  return evaluations
    .map((evaluation) => ({ evaluation, score: scoreVendor(evaluation, weights) }))
    .sort((left, right) => right.score.overall - left.score.overall);
}

export interface RetentionPolicy {
  id: Id;
  name: string;
  documentType: string;
  jurisdiction: string;
  retainYears: number;
  trigger: "created" | "expired" | "vehicle-disposed" | "driver-separated" | "claim-closed";
  legalHoldOverrides: boolean;
  active: boolean;
}

export interface RetainedDocument {
  id: Id;
  title: string;
  documentType: string;
  createdAt: ISODate;
  triggerAt?: ISODate;
  expiresAt?: ISODate;
  vehicleId?: Id;
  driverId?: Id;
  claimId?: Id;
  policyId?: Id;
  legalHoldId?: Id;
  dispositionStatus: "retained" | "review-due" | "approved" | "destroyed";
  dispositionAt?: ISODate;
}

export interface LegalHold {
  id: Id;
  name: string;
  matterReference: string;
  issuedAt: ISODate;
  releasedAt?: ISODate;
  custodian: string;
  documentTypes: string[];
  vehicleIds: Id[];
  driverIds: Id[];
  active: boolean;
}

export interface DispositionCandidate {
  document: RetainedDocument;
  policy?: RetentionPolicy;
  dispositionAt?: ISODate;
  held: boolean;
  reason: string;
}

function addYears(value: ISODate, years: number) {
  const date = new Date(value);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return date.toISOString().slice(0, 10);
}

export function documentDisposition(
  document: RetainedDocument,
  policies: RetentionPolicy[],
  holds: LegalHold[],
  asOf: ISODate,
): DispositionCandidate {
  const policy = policies.find((item) => item.active && item.documentType === document.documentType);
  const hold = holds.find((item) => {
    if (!item.active) return false;
    if (item.documentTypes.length && !item.documentTypes.includes(document.documentType)) return false;
    if (item.vehicleIds.length && (!document.vehicleId || !item.vehicleIds.includes(document.vehicleId))) return false;
    if (item.driverIds.length && (!document.driverId || !item.driverIds.includes(document.driverId))) return false;
    return true;
  });
  if (hold) return { document, policy, held: true, reason: `Legal hold ${hold.matterReference} applies.` };
  if (!policy) return { document, held: false, reason: "No active retention policy is assigned." };
  const triggerAt = policy.trigger === "created" ? document.createdAt : document.triggerAt;
  if (!triggerAt) return { document, policy, held: false, reason: `Waiting for ${policy.trigger} trigger.` };
  const dispositionAt = addYears(triggerAt, policy.retainYears);
  return {
    document,
    policy,
    dispositionAt,
    held: false,
    reason: dispositionAt <= asOf ? "Retention period has elapsed." : "Document remains within retention period.",
  };
}

export function dispositionQueue(
  documents: RetainedDocument[],
  policies: RetentionPolicy[],
  holds: LegalHold[],
  asOf: ISODate,
) {
  return documents
    .map((document) => documentDisposition(document, policies, holds, asOf))
    .filter((item) => !item.held && item.dispositionAt && item.dispositionAt <= asOf)
    .sort((left, right) => (left.dispositionAt ?? "").localeCompare(right.dispositionAt ?? ""));
}

export interface AnalyticsObservation {
  id: Id;
  occurredAt: ISODate;
  category:
    | "fuel"
    | "maintenance"
    | "downtime"
    | "incident"
    | "dispatch"
    | "purchase"
    | "training"
    | "compliance";
  vehicleId?: Id;
  department?: string;
  vendorId?: Id;
  amount: number;
  quantity: number;
  durationHours: number;
  completed: boolean;
}

export interface ManagementMetric {
  key: string;
  label: string;
  value: number;
  previousValue: number;
  variance: number;
  variancePercent: number;
  favorable: boolean;
}

export function compareMetric(
  key: string,
  label: string,
  value: number,
  previousValue: number,
  lowerIsBetter: boolean,
): ManagementMetric {
  const variance = value - previousValue;
  const variancePercent = previousValue ? variance / previousValue * 100 : value ? 100 : 0;
  return {
    key,
    label,
    value,
    previousValue,
    variance,
    variancePercent,
    favorable: lowerIsBetter ? variance <= 0 : variance >= 0,
  };
}

export function managementMetrics(
  current: AnalyticsObservation[],
  previous: AnalyticsObservation[],
): ManagementMetric[] {
  const amountFor = (items: AnalyticsObservation[], categories: AnalyticsObservation["category"][]) =>
    items.filter((item) => categories.includes(item.category)).reduce((sum, item) => sum + item.amount, 0);
  const hoursFor = (items: AnalyticsObservation[]) =>
    items.filter((item) => item.category === "downtime").reduce((sum, item) => sum + item.durationHours, 0);
  const incidentsFor = (items: AnalyticsObservation[]) =>
    items.filter((item) => item.category === "incident").reduce((sum, item) => sum + item.quantity, 0);
  const completedFor = (items: AnalyticsObservation[]) => {
    const dispatches = items.filter((item) => item.category === "dispatch");
    return percentage(dispatches.filter((item) => item.completed).length, dispatches.length);
  };
  return [
    compareMetric("operating-cost", "Operating cost", amountFor(current, ["fuel", "maintenance"]), amountFor(previous, ["fuel", "maintenance"]), true),
    compareMetric("downtime", "Downtime hours", hoursFor(current), hoursFor(previous), true),
    compareMetric("incidents", "Safety incidents", incidentsFor(current), incidentsFor(previous), true),
    compareMetric("dispatch-completion", "Dispatch completion", completedFor(current), completedFor(previous), false),
    compareMetric("purchasing", "Purchasing spend", amountFor(current, ["purchase"]), amountFor(previous, ["purchase"]), true),
    compareMetric("compliance", "Compliance exceptions", current.filter((item) => item.category === "compliance" && !item.completed).length, previous.filter((item) => item.category === "compliance" && !item.completed).length, true),
  ];
}

export function groupObservations(
  observations: AnalyticsObservation[],
  dimension: "category" | "department" | "vendor",
) {
  const groups = new Map<string, { amount: number; quantity: number; durationHours: number; records: number }>();
  for (const item of observations) {
    const key = dimension === "category"
      ? item.category
      : dimension === "department"
        ? item.department ?? "Unassigned"
        : item.vendorId ?? "Unassigned";
    const group = groups.get(key) ?? { amount: 0, quantity: 0, durationHours: 0, records: 0 };
    group.amount += item.amount;
    group.quantity += item.quantity;
    group.durationHours += item.durationHours;
    group.records += 1;
    groups.set(key, group);
  }
  return [...groups.entries()]
    .map(([key, values]) => ({ key, ...values }))
    .sort((left, right) => right.amount - left.amount);
}

export interface ExportControl {
  id: Id;
  name: string;
  entity: string;
  format: "csv" | "json";
  allowedRoles: string[];
  fields: ExportFieldControl[];
  requireApproval: boolean;
  maximumRecords: number;
  includeHeader: boolean;
  active: boolean;
}

export interface ExportFieldControl {
  source: string;
  label: string;
  classification: "public" | "internal" | "confidential" | "restricted";
  transformation: "none" | "mask" | "hash" | "omit";
}

export interface ExportRequest {
  id: Id;
  controlId: Id;
  requestedAt: ISODate;
  requestedBy: string;
  requestedRole: string;
  recordCount: number;
  purpose: string;
  approval: ApprovalState;
}

export function validateExportRequest(
  request: ExportRequest,
  control: ExportControl,
) {
  const errors: string[] = [];
  if (!control.active) errors.push("Export control is inactive.");
  if (request.controlId !== control.id) errors.push("Export request references a different control.");
  if (!control.allowedRoles.includes(request.requestedRole)) errors.push("Role is not allowed to use this export.");
  if (request.recordCount <= 0) errors.push("Export must contain at least one record.");
  if (request.recordCount > control.maximumRecords) errors.push("Export exceeds the configured record limit.");
  if (!request.purpose.trim()) errors.push("A business purpose is required.");
  if (control.requireApproval && request.approval !== "approved") errors.push("Export approval is required.");
  return errors;
}

export function transformExportRecord(
  record: Record<string, unknown>,
  control: ExportControl,
) {
  return Object.fromEntries(
    control.fields
      .filter((field) => field.transformation !== "omit")
      .map((field) => {
        const value = record[field.source];
        if (field.transformation === "mask") {
          const text = String(value ?? "");
          return [field.label, text.length <= 4 ? "****" : `${"*".repeat(text.length - 4)}${text.slice(-4)}`];
        }
        if (field.transformation === "hash") {
          const text = String(value ?? "");
          let hash = 2166136261;
          for (let index = 0; index < text.length; index += 1) {
            hash ^= text.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
          }
          return [field.label, `h-${(hash >>> 0).toString(16).padStart(8, "0")}`];
        }
        return [field.label, value];
      }),
  );
}
