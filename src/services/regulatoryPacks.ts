import type { Id, ISODate } from "../domain/types";

export interface RegulatoryRequirement {
  id: Id;
  code: string;
  name: string;
  jurisdiction: string;
  appliesToVehicleTypes: string[];
  appliesToWeightAboveKg?: number;
  appliesToCommercialUse: boolean;
  renewalFrequencyMonths: number;
  leadTimeDays: number;
  requiredDocumentTypes: string[];
  requiredInspectionTypes: string[];
  fee: number;
  active: boolean;
}

export interface RegulatoryAssetProfile {
  vehicleId: Id;
  vehicleType: string;
  grossWeightKg: number;
  commercialUse: boolean;
  operatingJurisdictions: string[];
  acquiredAt: ISODate;
  disposedAt?: ISODate;
}

export interface RenewalEvidence {
  id: Id;
  requirementId: Id;
  vehicleId: Id;
  documentType: string;
  documentId: Id;
  issuedAt: ISODate;
  expiresAt?: ISODate;
  verifiedAt?: ISODate;
  verifiedBy?: string;
  status: "pending" | "verified" | "rejected";
  rejectionReason?: string;
}

export interface RenewalPack {
  id: Id;
  number: string;
  requirementId: Id;
  vehicleId: Id;
  jurisdiction: string;
  dueAt: ISODate;
  openedAt: ISODate;
  owner: string;
  status:
    | "preparing"
    | "ready"
    | "submitted"
    | "returned"
    | "approved"
    | "expired"
    | "cancelled";
  evidenceIds: Id[];
  inspectionIds: Id[];
  fee: number;
  submittedAt?: ISODate;
  approvedAt?: ISODate;
  confirmationNumber?: string;
  returnReason?: string;
}

export interface PackReadiness {
  ready: boolean;
  missingDocumentTypes: string[];
  missingInspectionTypes: string[];
  rejectedEvidence: RenewalEvidence[];
  unverifiedEvidence: RenewalEvidence[];
  messages: string[];
}

export interface InspectionEvidence {
  id: Id;
  vehicleId: Id;
  inspectionType: string;
  completedAt: ISODate;
  result: "pass" | "fail" | "conditional";
  expiresAt?: ISODate;
}

export function applicableRequirements(
  profile: RegulatoryAssetProfile,
  requirements: RegulatoryRequirement[],
) {
  return requirements.filter((requirement) => {
    if (!requirement.active) return false;
    if (!profile.operatingJurisdictions.includes(requirement.jurisdiction)) return false;
    if (
      requirement.appliesToVehicleTypes.length
      && !requirement.appliesToVehicleTypes.includes(profile.vehicleType)
    ) return false;
    if (
      requirement.appliesToWeightAboveKg !== undefined
      && profile.grossWeightKg <= requirement.appliesToWeightAboveKg
    ) return false;
    if (requirement.appliesToCommercialUse && !profile.commercialUse) return false;
    return true;
  });
}

export function assessPackReadiness(
  pack: RenewalPack,
  requirement: RegulatoryRequirement,
  evidence: RenewalEvidence[],
  inspections: InspectionEvidence[],
  asOf: ISODate,
): PackReadiness {
  const packEvidence = evidence.filter(
    (item) =>
      item.requirementId === requirement.id
      && item.vehicleId === pack.vehicleId
      && pack.evidenceIds.includes(item.id),
  );
  const packInspections = inspections.filter(
    (item) => item.vehicleId === pack.vehicleId && pack.inspectionIds.includes(item.id),
  );
  const missingDocumentTypes = requirement.requiredDocumentTypes.filter(
    (type) =>
      !packEvidence.some(
        (item) =>
          item.documentType === type
          && item.status === "verified"
          && (!item.expiresAt || item.expiresAt >= asOf),
      ),
  );
  const missingInspectionTypes = requirement.requiredInspectionTypes.filter(
    (type) =>
      !packInspections.some(
        (item) =>
          item.inspectionType === type
          && item.result === "pass"
          && (!item.expiresAt || item.expiresAt >= asOf),
      ),
  );
  const rejectedEvidence = packEvidence.filter((item) => item.status === "rejected");
  const unverifiedEvidence = packEvidence.filter((item) => item.status === "pending");
  const messages: string[] = [];
  if (missingDocumentTypes.length) {
    messages.push(`Missing documents: ${missingDocumentTypes.join(", ")}.`);
  }
  if (missingInspectionTypes.length) {
    messages.push(`Missing inspections: ${missingInspectionTypes.join(", ")}.`);
  }
  if (rejectedEvidence.length) {
    messages.push(`${rejectedEvidence.length} evidence item(s) were rejected.`);
  }
  if (unverifiedEvidence.length) {
    messages.push(`${unverifiedEvidence.length} evidence item(s) await verification.`);
  }
  return {
    ready:
      !missingDocumentTypes.length
      && !missingInspectionTypes.length
      && !rejectedEvidence.length
      && !unverifiedEvidence.length,
    missingDocumentTypes,
    missingInspectionTypes,
    rejectedEvidence,
    unverifiedEvidence,
    messages,
  };
}

export function submitRenewalPack(
  pack: RenewalPack,
  readiness: PackReadiness,
  submittedAt: ISODate,
): RenewalPack {
  if (!readiness.ready) {
    throw new Error(readiness.messages.join(" ") || "Renewal pack is not ready.");
  }
  if (!["preparing", "ready", "returned"].includes(pack.status)) {
    throw new Error(`A ${pack.status} renewal pack cannot be submitted.`);
  }
  return {
    ...pack,
    status: "submitted",
    submittedAt,
    returnReason: undefined,
  };
}

export function approveRenewalPack(
  pack: RenewalPack,
  approvedAt: ISODate,
  confirmationNumber: string,
): RenewalPack {
  if (pack.status !== "submitted") {
    throw new Error("Only a submitted renewal pack can be approved.");
  }
  if (!confirmationNumber.trim()) {
    throw new Error("Regulator confirmation number is required.");
  }
  return {
    ...pack,
    status: "approved",
    approvedAt,
    confirmationNumber: confirmationNumber.trim(),
  };
}

export interface InsuranceCertificate {
  id: Id;
  policyId: Id;
  certificateNumber: string;
  holderName: string;
  holderAddress: string;
  issuedAt: ISODate;
  expiresAt: ISODate;
  vehicleIds: Id[];
  additionalInsured: boolean;
  waiverOfSubrogation: boolean;
  coverageSummary: string;
  requestedBy: string;
  purpose: string;
  status: "requested" | "issued" | "superseded" | "expired" | "cancelled";
  documentId?: Id;
}

export interface CertificateRequest {
  holderName: string;
  holderAddress: string;
  policyId: Id;
  vehicleIds: Id[];
  purpose: string;
  requestedBy: string;
  additionalInsured: boolean;
  waiverOfSubrogation: boolean;
}

export function validateCertificateRequest(request: CertificateRequest) {
  const errors: string[] = [];
  if (!request.holderName.trim()) errors.push("Certificate holder name is required.");
  if (!request.holderAddress.trim()) errors.push("Certificate holder address is required.");
  if (!request.policyId) errors.push("Insurance policy is required.");
  if (!request.vehicleIds.length) errors.push("At least one vehicle is required.");
  if (!request.purpose.trim()) errors.push("Certificate purpose is required.");
  if (!request.requestedBy.trim()) errors.push("Requester is required.");
  return errors;
}

export function issueCertificate(
  request: CertificateRequest,
  certificateNumber: string,
  issuedAt: ISODate,
  expiresAt: ISODate,
  documentId: Id,
): InsuranceCertificate {
  const errors = validateCertificateRequest(request);
  if (errors.length) throw new Error(errors.join(" "));
  if (!certificateNumber.trim()) throw new Error("Certificate number is required.");
  if (expiresAt <= issuedAt) throw new Error("Certificate expiry must follow its issue date.");
  return {
    id: `certificate-${certificateNumber}`,
    policyId: request.policyId,
    certificateNumber: certificateNumber.trim(),
    holderName: request.holderName.trim(),
    holderAddress: request.holderAddress.trim(),
    issuedAt,
    expiresAt,
    vehicleIds: [...new Set(request.vehicleIds)],
    additionalInsured: request.additionalInsured,
    waiverOfSubrogation: request.waiverOfSubrogation,
    coverageSummary: "Coverage is subject to the referenced policy terms and exclusions.",
    requestedBy: request.requestedBy.trim(),
    purpose: request.purpose.trim(),
    status: "issued",
    documentId,
  };
}

export function certificateStatus(
  certificate: InsuranceCertificate,
  asOf: ISODate,
): InsuranceCertificate["status"] {
  if (["cancelled", "superseded"].includes(certificate.status)) return certificate.status;
  if (certificate.expiresAt < asOf) return "expired";
  return certificate.status;
}

export interface RenewalCalendarItem {
  requirement: RegulatoryRequirement;
  profile: RegulatoryAssetProfile;
  lastApprovedAt?: ISODate;
  dueAt: ISODate;
  openAt: ISODate;
  state: "future" | "open" | "overdue";
}

function addMonths(value: ISODate, months: number) {
  const date = new Date(value);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date;
}

function subtractDays(value: Date, days: number) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

export function buildRenewalCalendar(
  profiles: RegulatoryAssetProfile[],
  requirements: RegulatoryRequirement[],
  approvedPacks: RenewalPack[],
  asOf: ISODate,
) {
  const calendar: RenewalCalendarItem[] = [];
  for (const profile of profiles) {
    for (const requirement of applicableRequirements(profile, requirements)) {
      const lastPack = approvedPacks
        .filter(
          (pack) =>
            pack.vehicleId === profile.vehicleId
            && pack.requirementId === requirement.id
            && pack.status === "approved",
        )
        .sort((left, right) => (right.approvedAt ?? "").localeCompare(left.approvedAt ?? ""))[0];
      const anchor = lastPack?.approvedAt ?? profile.acquiredAt;
      const dueDate = addMonths(anchor, requirement.renewalFrequencyMonths);
      const openDate = subtractDays(dueDate, requirement.leadTimeDays);
      const dueAt = dueDate.toISOString().slice(0, 10);
      const openAt = openDate.toISOString().slice(0, 10);
      calendar.push({
        requirement,
        profile,
        lastApprovedAt: lastPack?.approvedAt,
        dueAt,
        openAt,
        state: dueAt < asOf ? "overdue" : openAt <= asOf ? "open" : "future",
      });
    }
  }
  return calendar.sort((left, right) => left.dueAt.localeCompare(right.dueAt));
}

export function renewalCalendarSummary(items: RenewalCalendarItem[]) {
  return {
    total: items.length,
    overdue: items.filter((item) => item.state === "overdue").length,
    open: items.filter((item) => item.state === "open").length,
    future: items.filter((item) => item.state === "future").length,
    feesAtRisk: items
      .filter((item) => item.state !== "future")
      .reduce((sum, item) => sum + item.requirement.fee, 0),
    jurisdictions: [...new Set(items.map((item) => item.requirement.jurisdiction))].sort(),
  };
}
