import type {
  InspectionTemplate,
  InspectionTemplateItem,
} from "../domain/operations";
import type {
  Defect,
  Id,
  Inspection,
  InspectionItem,
  Priority,
  Vehicle,
} from "../domain/types";

export interface InspectionResponse {
  templateItemId: Id;
  result?: "pass" | "fail" | "not-applicable";
  numericValue?: number;
  textValue?: string;
  choiceValue?: string;
  note?: string;
}

export interface InspectionDraft {
  id: Id;
  templateId: Id;
  templateVersion: number;
  vehicleId: Id;
  inspector: string;
  startedAt: string;
  completedAt?: string;
  odometerKm: number;
  responses: InspectionResponse[];
  attestation: boolean;
  notes?: string;
}

export interface InspectionValidation {
  valid: boolean;
  errors: Array<{ itemId?: Id; message: string }>;
  failedItems: Array<{
    item: InspectionTemplateItem;
    response: InspectionResponse;
  }>;
}

export function validateInspectionDraft(
  draft: InspectionDraft,
  template: InspectionTemplate,
  vehicle: Vehicle,
): InspectionValidation {
  const errors: InspectionValidation["errors"] = [];
  const failedItems: InspectionValidation["failedItems"] = [];
  if (
    draft.templateId !== template.id ||
    draft.templateVersion !== template.version
  )
    errors.push({ message: "Inspection template version does not match." });
  if (draft.vehicleId !== vehicle.id)
    errors.push({ message: "Inspection vehicle does not match." });
  if (!draft.inspector.trim())
    errors.push({ message: "Inspector is required." });
  if (draft.odometerKm < 0)
    errors.push({ message: "Odometer cannot be negative." });
  if (draft.odometerKm + 100 < vehicle.odometerKm)
    errors.push({
      message: "Inspection odometer is below current vehicle reading.",
    });
  if (!template.vehicleTypes.includes(vehicle.type))
    errors.push({ message: "Template does not apply to this vehicle type." });
  const allItems = template.sections.flatMap((section) => section.items);
  const responseByItem = new Map(
    draft.responses.map((response) => [response.templateItemId, response]),
  );
  for (const item of allItems) {
    const response = responseByItem.get(item.id);
    if (!response) {
      if (item.required)
        errors.push({
          itemId: item.id,
          message: `${item.prompt} is required.`,
        });
      continue;
    }
    if (item.responseType === "pass-fail") {
      if (!response.result)
        errors.push({
          itemId: item.id,
          message: `${item.prompt} requires pass, fail, or not applicable.`,
        });
      if (response.result === "not-applicable" && item.required)
        errors.push({
          itemId: item.id,
          message: `${item.prompt} cannot be marked not applicable.`,
        });
      if (response.result === "fail") failedItems.push({ item, response });
    }
    if (item.responseType === "numeric") {
      if (
        response.numericValue === undefined ||
        !Number.isFinite(response.numericValue)
      )
        errors.push({
          itemId: item.id,
          message: `${item.prompt} requires a number.`,
        });
      else {
        if (item.minimum !== undefined && response.numericValue < item.minimum)
          failedItems.push({ item, response });
        if (item.maximum !== undefined && response.numericValue > item.maximum)
          failedItems.push({ item, response });
      }
    }
    if (
      item.responseType === "text" &&
      item.required &&
      !response.textValue?.trim()
    )
      errors.push({
        itemId: item.id,
        message: `${item.prompt} requires text.`,
      });
    if (
      item.responseType === "choice" &&
      (!response.choiceValue || !item.options?.includes(response.choiceValue))
    )
      errors.push({
        itemId: item.id,
        message: `${item.prompt} requires a valid choice.`,
      });
    if (
      failedItems.some((failure) => failure.item.id === item.id) &&
      !response.note?.trim()
    )
      errors.push({
        itemId: item.id,
        message: `Failure note is required for ${item.prompt}.`,
      });
  }
  if (draft.completedAt && !draft.attestation)
    errors.push({
      message: "Inspector attestation is required to complete inspection.",
    });
  if (draft.completedAt && draft.completedAt < draft.startedAt)
    errors.push({ message: "Completion cannot precede start." });
  return { valid: errors.length === 0, errors, failedItems };
}

export function finalizeInspection(
  draft: InspectionDraft,
  template: InspectionTemplate,
  vehicle: Vehicle,
  createId: () => Id,
): { inspection: Inspection; defects: Defect[]; removeFromService: boolean } {
  const validation = validateInspectionDraft(draft, template, vehicle);
  if (!validation.valid)
    throw new Error(validation.errors.map((error) => error.message).join(" "));
  if (!draft.completedAt) throw new Error("Inspection is not completed.");
  const failedIds = new Set(
    validation.failedItems.map((failure) => failure.item.id),
  );
  const allItems = template.sections.flatMap((section) => section.items);
  const items: InspectionItem[] = allItems.map((item) => {
    const response = draft.responses.find(
      (candidate) => candidate.templateItemId === item.id,
    )!;
    return {
      id: createId(),
      label: item.prompt,
      category:
        template.sections.find((section) =>
          section.items.some((candidate) => candidate.id === item.id),
        )?.name ?? "General",
      result: failedIds.has(item.id) ? "fail" : (response.result ?? "pass"),
      note: response.note ?? response.textValue,
    };
  });
  const defects = validation.failedItems.map(({ item, response }): Defect => ({
    id: createId(),
    vehicleId: vehicle.id,
    inspectionId: draft.id,
    title: item.prompt,
    description: response.note || `${item.prompt} failed inspection limits.`,
    priority: item.defectPriorityOnFailure,
    status: "open",
    reportedAt: draft.completedAt!,
    reportedBy: draft.inspector,
    safetyRelated: item.safetyCritical,
  }));
  const removeFromService = validation.failedItems.some(
    ({ item }) =>
      item.safetyCritical &&
      ["critical", "high"].includes(item.defectPriorityOnFailure),
  );
  const result = defects.length
    ? removeFromService
      ? "failed"
      : "passed-with-defects"
    : "passed";
  return {
    inspection: {
      id: draft.id,
      vehicleId: vehicle.id,
      performedAt: draft.completedAt,
      odometerKm: draft.odometerKm,
      inspector: draft.inspector,
      type: "safety",
      result,
      items,
      notes: draft.notes,
      createdAt: draft.startedAt,
    },
    defects,
    removeFromService,
  };
}

export function cloneTemplateVersion(
  template: InspectionTemplate,
  effectiveAt: string,
  changes: Partial<InspectionTemplate>,
): InspectionTemplate {
  if (effectiveAt <= template.effectiveAt)
    throw new Error("New template version must become effective later.");
  return {
    ...template,
    ...changes,
    id: crypto.randomUUID(),
    version: template.version + 1,
    effectiveAt,
    retiredAt: undefined,
    sections: (changes.sections ?? template.sections).map((section) => ({
      ...section,
      items: section.items.map((item) => ({ ...item })),
    })),
  };
}

export function validateTemplate(template: InspectionTemplate): string[] {
  const errors: string[] = [];
  if (!template.name.trim()) errors.push("Template name is required.");
  if (!template.vehicleTypes.length)
    errors.push("At least one vehicle type is required.");
  if (!template.sections.length)
    errors.push("At least one section is required.");
  const itemIds = new Set<Id>();
  const sectionOrders = new Set<number>();
  for (const section of template.sections) {
    if (!section.name.trim()) errors.push("Section name is required.");
    if (sectionOrders.has(section.order))
      errors.push(`Section order ${section.order} is duplicated.`);
    sectionOrders.add(section.order);
    if (!section.items.length)
      errors.push(`Section ${section.name} requires at least one item.`);
    for (const item of section.items) {
      if (itemIds.has(item.id))
        errors.push(`Template item ID ${item.id} is duplicated.`);
      itemIds.add(item.id);
      if (!item.prompt.trim())
        errors.push("Inspection item prompt is required.");
      if (
        item.minimum !== undefined &&
        item.maximum !== undefined &&
        item.minimum > item.maximum
      )
        errors.push(`${item.prompt} minimum exceeds maximum.`);
      if (
        item.responseType === "choice" &&
        (!item.options || item.options.length < 2)
      )
        errors.push(`${item.prompt} requires at least two options.`);
    }
  }
  return errors;
}

export interface DefectResolution {
  defectId: Id;
  resolution: string;
  resolvedAt: string;
  resolvedBy: string;
  workOrderId?: Id;
  verificationInspectionId?: Id;
}

export function resolveDefect(
  defect: Defect,
  resolution: DefectResolution,
): Defect {
  if (defect.id !== resolution.defectId)
    throw new Error("Resolution references another defect.");
  if (defect.status === "resolved")
    throw new Error("Defect is already resolved.");
  if (!resolution.resolution.trim())
    throw new Error("Resolution description is required.");
  if (defect.safetyRelated && !resolution.verificationInspectionId)
    throw new Error("Safety defect requires a verification inspection.");
  if (defect.workOrderId && resolution.workOrderId !== defect.workOrderId)
    throw new Error("Resolution work order does not match linked work.");
  return {
    ...defect,
    status: "resolved",
    resolvedAt: resolution.resolvedAt,
    resolution: `${resolution.resolution.trim()} (verified by ${resolution.resolvedBy})`,
  };
}

export function defectTrend(defects: Defect[], months = 12, now = new Date()) {
  const buckets = Array.from({ length: months }, (_, offset) => {
    const date = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - (months - 1 - offset),
        1,
      ),
    );
    return {
      month: date.toISOString().slice(0, 7),
      opened: 0,
      resolved: 0,
      safety: 0,
      critical: 0,
    };
  });
  const byMonth = new Map(buckets.map((bucket) => [bucket.month, bucket]));
  for (const defect of defects) {
    const opened = byMonth.get(defect.reportedAt.slice(0, 7));
    if (opened) {
      opened.opened += 1;
      opened.safety += defect.safetyRelated ? 1 : 0;
      opened.critical += defect.priority === "critical" ? 1 : 0;
    }
    if (defect.resolvedAt) {
      const resolved = byMonth.get(defect.resolvedAt.slice(0, 7));
      if (resolved) resolved.resolved += 1;
    }
  }
  return buckets;
}

export function defectRiskScore(defect: Defect, now = new Date()) {
  const priorityPoints: Record<Priority, number> = {
    low: 10,
    medium: 30,
    high: 60,
    critical: 90,
  };
  const ageDays = Math.max(
    0,
    (now.getTime() - new Date(defect.reportedAt).getTime()) / 86_400_000,
  );
  const agePoints = Math.min(20, ageDays / 3);
  const safetyPoints = defect.safetyRelated ? 20 : 0;
  return Math.min(
    100,
    priorityPoints[defect.priority] + agePoints + safetyPoints,
  );
}
