import type {
  ComplianceDocument,
  Recall,
  Warranty,
  WarrantyClaim,
} from "../domain/operations";
import type { Defect, Priority, Vehicle, WorkOrder } from "../domain/types";

export interface ComplianceFinding {
  document: ComplianceDocument;
  status: ComplianceDocument["status"];
  daysRemaining?: number;
  blocksOperation: boolean;
  message: string;
}

export interface RecallExposure {
  recall: Recall;
  vehicle: Vehicle;
  completed: boolean;
  overdue: boolean;
  blocksOperation: boolean;
}

const daysBetween = (left: Date, right: Date) =>
  Math.ceil((left.getTime() - right.getTime()) / 86_400_000);

export function assessDocuments(
  documents: ComplianceDocument[],
  activeVehicles: Vehicle[],
  today = new Date(),
  blockingKinds: ComplianceDocument["kind"][] = [
    "registration",
    "insurance",
    "inspection-certificate",
    "permit",
  ],
): ComplianceFinding[] {
  const findings = documents.map((document): ComplianceFinding => {
    if (!document.expiresAt)
      return {
        document,
        status: "valid",
        blocksOperation: false,
        message: "Document has no expiration.",
      };
    const daysRemaining = daysBetween(new Date(document.expiresAt), today);
    const dueSoon = document.reminderDays.some((days) => daysRemaining <= days);
    const status =
      daysRemaining < 0 ? "expired" : dueSoon ? "due-soon" : "valid";
    const blocksOperation =
      status === "expired" && blockingKinds.includes(document.kind);
    return {
      document,
      status,
      daysRemaining,
      blocksOperation,
      message:
        daysRemaining < 0
          ? `Expired ${Math.abs(daysRemaining)} days ago.`
          : `Expires in ${daysRemaining} days.`,
    };
  });
  const represented = new Set(
    documents
      .filter((document) => document.vehicleId)
      .map((document) => `${document.vehicleId}:${document.kind}`),
  );
  for (const vehicle of activeVehicles.filter(
    (candidate) => candidate.status !== "retired",
  )) {
    for (const kind of blockingKinds) {
      if (represented.has(`${vehicle.id}:${kind}`)) continue;
      findings.push({
        document: {
          id: `missing:${vehicle.id}:${kind}`,
          vehicleId: vehicle.id,
          kind,
          name: `Missing ${kind}`,
          reminderDays: [],
          status: "missing",
        },
        status: "missing",
        blocksOperation: true,
        message: `${vehicle.unitNumber} has no ${kind} document.`,
      });
    }
  }
  return findings.sort(
    (a, b) =>
      Number(b.blocksOperation) - Number(a.blocksOperation) ||
      (a.daysRemaining ?? Infinity) - (b.daysRemaining ?? Infinity),
  );
}

export function recallExposure(
  recalls: Recall[],
  vehicles: Vehicle[],
  today = new Date(),
): RecallExposure[] {
  return recalls.flatMap((recall) =>
    recall.affectedVehicleIds.flatMap((vehicleId) => {
      const vehicle = vehicles.find((candidate) => candidate.id === vehicleId);
      if (!vehicle) return [];
      const completed = recall.completedVehicleIds.includes(vehicleId);
      const overdue =
        !completed &&
        Boolean(recall.deadline && new Date(recall.deadline) < today);
      return [
        {
          recall,
          vehicle,
          completed,
          overdue,
          blocksOperation: !completed && recall.severity === "stop-drive",
        },
      ];
    }),
  );
}

export function buildRecallWorkOrder(
  recall: Recall,
  vehicle: Vehicle,
  number: string,
  openedAt: string,
): WorkOrder {
  if (!recall.affectedVehicleIds.includes(vehicle.id))
    throw new Error("Vehicle is not affected by recall.");
  if (recall.completedVehicleIds.includes(vehicle.id))
    throw new Error("Recall is already completed for vehicle.");
  return {
    id: crypto.randomUUID(),
    number,
    vehicleId: vehicle.id,
    title: `Recall ${recall.campaignNumber}: ${recall.title}`,
    description: `${recall.description}\nRemedy: ${recall.remedy}`,
    priority:
      recall.severity === "stop-drive"
        ? "critical"
        : recall.severity === "safety"
          ? "high"
          : "medium",
    status: "draft",
    openedAt,
    scheduledFor: recall.deadline,
    odometerKm: vehicle.odometerKm,
    defectIds: [],
    scheduleIds: [],
    parts: [],
    labor: [],
    taxRate: 0,
    discount: 0,
    notes: `Manufacturer campaign ${recall.campaignNumber}.`,
  };
}

export function warrantyEligibility(
  warranty: Warranty,
  at: string,
  odometerKm?: number,
): {
  eligible: boolean;
  reasons: string[];
  distanceRemainingKm?: number;
  daysRemaining?: number;
} {
  const reasons: string[] = [];
  const date = new Date(at);
  let daysRemaining: number | undefined;
  let distanceRemainingKm: number | undefined;
  if (warranty.status !== "active")
    reasons.push(`Warranty status is ${warranty.status}.`);
  if (date < new Date(warranty.startsAt))
    reasons.push("Warranty has not started.");
  if (warranty.endsAt) {
    daysRemaining = daysBetween(new Date(warranty.endsAt), date);
    if (daysRemaining < 0) reasons.push("Warranty expired by date.");
  }
  if (
    warranty.distanceLimitKm !== undefined &&
    warranty.startingOdometerKm !== undefined
  ) {
    if (odometerKm === undefined) reasons.push("Current odometer is required.");
    else {
      distanceRemainingKm =
        warranty.startingOdometerKm + warranty.distanceLimitKm - odometerKm;
      if (distanceRemainingKm < 0)
        reasons.push("Warranty distance limit was exceeded.");
    }
  }
  return {
    eligible: reasons.length === 0,
    reasons,
    distanceRemainingKm,
    daysRemaining,
  };
}

export function claimRecoverableAmount(claim: WarrantyClaim) {
  if (claim.state === "denied") return 0;
  return Math.max(0, Math.min(claim.claimedAmount, claim.approvedAmount ?? 0));
}

export interface EscalationPolicy {
  criticalMinutes: number;
  highHours: number;
  mediumDays: number;
  lowDays: number;
  forceOutOfServicePriorities: Priority[];
  forceOutOfServiceForSafety: boolean;
}

export const defaultEscalationPolicy: EscalationPolicy = {
  criticalMinutes: 15,
  highHours: 4,
  mediumDays: 2,
  lowDays: 7,
  forceOutOfServicePriorities: ["critical"],
  forceOutOfServiceForSafety: true,
};

export interface DefectEscalation {
  defect: Defect;
  ageMinutes: number;
  breached: boolean;
  dueAt: string;
  shouldRemoveFromService: boolean;
}

export function assessDefectEscalations(
  defects: Defect[],
  policy = defaultEscalationPolicy,
  now = new Date(),
): DefectEscalation[] {
  return defects
    .filter((defect) => defect.status !== "resolved")
    .map((defect) => {
      const reported = new Date(defect.reportedAt);
      const ageMinutes = Math.max(
        0,
        (now.getTime() - reported.getTime()) / 60_000,
      );
      const allowanceMinutes =
        defect.priority === "critical"
          ? policy.criticalMinutes
          : defect.priority === "high"
            ? policy.highHours * 60
            : (defect.priority === "medium"
                ? policy.mediumDays
                : policy.lowDays) * 1440;
      return {
        defect,
        ageMinutes,
        breached: ageMinutes > allowanceMinutes,
        dueAt: new Date(
          reported.getTime() + allowanceMinutes * 60_000,
        ).toISOString(),
        shouldRemoveFromService:
          policy.forceOutOfServicePriorities.includes(defect.priority) ||
          (policy.forceOutOfServiceForSafety && defect.safetyRelated),
      };
    })
    .sort(
      (a, b) =>
        Number(b.shouldRemoveFromService) - Number(a.shouldRemoveFromService) ||
        b.ageMinutes - a.ageMinutes,
    );
}

export function documentCoverageByVehicle(
  documents: ComplianceDocument[],
  vehicles: Vehicle[],
) {
  return vehicles.map((vehicle) => {
    const owned = documents.filter(
      (document) => document.vehicleId === vehicle.id,
    );
    const valid = owned.filter(
      (document) => document.status === "valid",
    ).length;
    const attention = owned.filter(
      (document) => document.status !== "valid",
    ).length;
    return {
      vehicleId: vehicle.id,
      total: owned.length,
      valid,
      attention,
      coveragePercent: owned.length ? (valid / owned.length) * 100 : 0,
    };
  });
}

export function uniqueDocumentNumber(
  documents: ComplianceDocument[],
  candidate: ComplianceDocument,
) {
  if (!candidate.documentNumber) return true;
  return !documents.some(
    (document) =>
      document.id !== candidate.id &&
      document.kind === candidate.kind &&
      document.documentNumber?.toLowerCase() ===
        candidate.documentNumber?.toLowerCase(),
  );
}

export function validateDocument(document: ComplianceDocument): string[] {
  const errors: string[] = [];
  if (!document.name.trim()) errors.push("Document name is required.");
  if (
    document.issuedAt &&
    document.expiresAt &&
    document.expiresAt < document.issuedAt
  )
    errors.push("Expiration cannot precede issue date.");
  if (document.reminderDays.some((days) => !Number.isInteger(days) || days < 0))
    errors.push("Reminder days must be non-negative integers.");
  if (
    document.fileSizeBytes !== undefined &&
    document.fileSizeBytes > 20 * 1024 * 1024
  )
    errors.push("Document exceeds 20 MB limit.");
  return errors;
}
