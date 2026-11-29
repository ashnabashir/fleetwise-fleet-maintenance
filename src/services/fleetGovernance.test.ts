import { describe, expect, it } from "vitest";
import {
  applyReceiptToStock,
  completeTraining,
  dispositionQueue,
  evaluateDriverEligibility,
  evaluateReplacementScenario,
  postStockCount,
  receivePurchaseOrder,
  recoveryExposure,
  scoreVendor,
  transitionRecovery,
  transformExportRecord,
  validateExportRequest,
  type ExportControl,
  type PartReceipt,
  type PurchaseOrder,
  type RecoveryCase,
  type StockBalance,
  type StockCount,
  type TrainingCourse,
} from "./fleetGovernance";

describe("accident recovery", () => {
  const recovery: RecoveryCase = {
    id: "recovery-1",
    claimId: "claim-1",
    vehicleId: "vehicle-1",
    openedAt: "2026-01-01",
    incidentLocation: "Example depot",
    coordinator: "Coordinator",
    towCost: 500,
    storageCost: 250,
    repairEstimate: 7000,
    salvageEstimate: 1000,
    status: "assessing",
    milestones: [],
  };

  it("calculates recovery alternatives", () => {
    expect(recoveryExposure(recovery)).toMatchObject({
      spent: 750,
      repairPath: 7750,
      totalLossPath: -250,
      recommendedPath: "total-loss",
    });
  });

  it("enforces state transitions", () => {
    expect(transitionRecovery(recovery, "repairing", "2026-01-02").status).toBe("repairing");
    expect(() => transitionRecovery(recovery, "returned", "2026-01-02")).toThrow();
  });
});

describe("purchasing and inventory", () => {
  const order: PurchaseOrder = {
    id: "order-1",
    number: "PO-1",
    vendorId: "vendor-1",
    orderedAt: "2026-01-01",
    expectedAt: "2026-01-05",
    buyer: "Buyer",
    currency: "USD",
    freight: 0,
    tax: 0,
    status: "sent",
    lines: [{
      id: "line-1",
      partId: "part-1",
      orderedQuantity: 10,
      receivedQuantity: 0,
      rejectedQuantity: 0,
      unitCost: 5,
    }],
  };
  const receipt: PartReceipt = {
    id: "receipt-1",
    purchaseOrderId: order.id,
    receiptNumber: "R-1",
    receivedAt: "2026-01-03",
    receivedBy: "Receiver",
    packingSlip: "PS-1",
    locationId: "main",
    lines: [{
      id: "receipt-line-1",
      purchaseOrderLineId: "line-1",
      partId: "part-1",
      quantity: 6,
      rejectedQuantity: 1,
      unitCost: 5,
    }],
  };

  it("updates order progress and accepted inventory", () => {
    expect(receivePurchaseOrder(order, receipt)).toMatchObject({
      status: "partially-received",
      lines: [{ receivedQuantity: 6, rejectedQuantity: 1 }],
    });
    expect(applyReceiptToStock([], receipt)[0]).toMatchObject({
      onHand: 5,
      available: 5,
      averageCost: 5,
    });
  });

  it("posts reviewed stock variances", () => {
    const balances: StockBalance[] = [{
      partId: "part-1",
      locationId: "main",
      onHand: 5,
      reserved: 1,
      available: 4,
      averageCost: 5,
    }];
    const count: StockCount = {
      id: "count-1",
      number: "SC-1",
      locationId: "main",
      scheduledAt: "2026-01-04",
      assignedTo: "Counter",
      status: "review",
      lines: [{
        id: "count-line-1",
        partId: "part-1",
        expectedQuantity: 5,
        countedQuantity: 4,
        reasonCode: "damage",
      }],
    };
    const result = postStockCount(count, balances, "2026-01-04");
    expect(result.adjustments[0].quantity).toBe(-1);
    expect(result.balances[0].available).toBe(3);
    expect(result.count.status).toBe("posted");
  });
});

describe("training and replacement", () => {
  const course: TrainingCourse = {
    id: "course-1",
    code: "SAFE-1",
    title: "Safe driving",
    provider: "Example Training",
    validityMonths: 12,
    requiredLicenseClasses: ["C"],
    requiredVehicleTypes: ["van"],
    active: true,
  };

  it("calculates training expiry and eligibility", () => {
    const enrollment = completeTraining({
      id: "enrollment-1",
      driverId: "driver-1",
      courseId: course.id,
      enrolledAt: "2026-01-01",
      result: "enrolled",
    }, course, "2026-02-01", 88, true);
    expect(enrollment.expiresAt).toBe("2027-02-01");
    expect(evaluateDriverEligibility({
      driverId: "driver-1",
      status: "active",
      department: "Operations",
      licenseClass: "C",
      licenseExpiresAt: "2028-01-01",
      endorsements: [],
      vehicleType: "van",
      requiredEndorsements: [],
      asOf: "2026-06-01",
    }, [{
      id: "requirement-1",
      courseId: course.id,
      vehicleType: "van",
      graceDays: 0,
      mandatory: true,
    }], [course], [enrollment])).toEqual([]);
  });

  it("evaluates discounted replacement economics", () => {
    const result = evaluateReplacementScenario({
      id: "scenario-1",
      name: "Van replacement",
      vehicleId: "vehicle-1",
      horizonYears: 5,
      annualDiscountRate: 0.07,
      annualInflationRate: 0.02,
      currentMarketValue: 10000,
      currentAnnualMaintenance: 15000,
      currentAnnualFuel: 10000,
      currentAnnualDowntimeHours: 100,
      downtimeHourlyCost: 100,
      expectedMaintenanceGrowth: 0.1,
      replacementPurchasePrice: 50000,
      replacementAnnualMaintenance: 2000,
      replacementAnnualFuel: 6000,
      replacementAnnualDowntimeHours: 10,
      replacementResidualValue: 15000,
      incentives: 5000,
      disposalCost: 0,
    });
    expect(result.years).toHaveLength(5);
    expect(result.recommendation).toBe("replace");
  });
});

describe("vendor, retention, and export controls", () => {
  it("builds a weighted vendor score", () => {
    const score = scoreVendor({
      id: "evaluation-1",
      vendorId: "vendor-1",
      periodStart: "2026-01-01",
      periodEnd: "2026-03-31",
      evaluator: "Manager",
      onTimeDeliveries: 9,
      totalDeliveries: 10,
      acceptedItems: 98,
      totalItems: 100,
      quotedJobs: 5,
      wonJobs: 3,
      invoiceDisputes: 0,
      safetyIncidents: 0,
      averageResponseHours: 2,
      averageCompletionHours: 12,
      spend: 5000,
    }, { delivery: 25, quality: 30, responsiveness: 15, commercial: 15, safety: 15 });
    expect(score.grade).toBe("A");
    expect(score.flags).toEqual([]);
  });

  it("excludes held records from disposition", () => {
    const documents = [{
      id: "document-1",
      title: "Claim file",
      documentType: "claim",
      createdAt: "2010-01-01",
      claimId: "claim-1",
      dispositionStatus: "retained" as const,
    }];
    const policies = [{
      id: "policy-1",
      name: "Claims",
      documentType: "claim",
      jurisdiction: "Example",
      retainYears: 7,
      trigger: "created" as const,
      legalHoldOverrides: true,
      active: true,
    }];
    expect(dispositionQueue(documents, policies, [], "2026-01-01")).toHaveLength(1);
    expect(dispositionQueue(documents, policies, [{
      id: "hold-1",
      name: "Matter",
      matterReference: "MAT-1",
      issuedAt: "2025-01-01",
      custodian: "Counsel",
      documentTypes: ["claim"],
      vehicleIds: [],
      driverIds: [],
      active: true,
    }], "2026-01-01")).toHaveLength(0);
  });

  it("validates and transforms controlled exports", () => {
    const control: ExportControl = {
      id: "control-1",
      name: "Drivers",
      entity: "driver",
      format: "csv",
      allowedRoles: ["manager"],
      fields: [
        { source: "name", label: "Name", classification: "internal", transformation: "none" },
        { source: "license", label: "License", classification: "restricted", transformation: "mask" },
      ],
      requireApproval: true,
      maximumRecords: 100,
      includeHeader: true,
      active: true,
    };
    expect(validateExportRequest({
      id: "request-1",
      controlId: control.id,
      requestedAt: "2026-01-01",
      requestedBy: "Manager",
      requestedRole: "manager",
      recordCount: 10,
      purpose: "Eligibility review",
      approval: "approved",
    }, control)).toEqual([]);
    expect(transformExportRecord({ name: "Driver", license: "ABC12345" }, control)).toEqual({
      Name: "Driver",
      License: "****2345",
    });
  });
});
