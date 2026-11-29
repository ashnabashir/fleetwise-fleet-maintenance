import { describe, expect, it } from "vitest";
import { createSeedState } from "../data/seed";
import type { Budget, CostCenter } from "../data/OperationsContext";
import type { ComplianceDocument, CostLedgerEntry } from "../domain/operations";
import type { DriverProfile } from "./assignmentService";
import {
  allocateCost,
  assessPolicyCoverage,
  assignDispatch,
  budgetPosition,
  claimNetCost,
  completeRenewal,
  finishIntegrationRun,
  planRenewals,
  transitionClaim,
  validateDispatchAssignment,
  type AllocationRule,
  type DispatchJob,
  type InsuranceClaim,
  type InsurancePolicy,
  type IntegrationRun,
  type RenewalTask,
} from "./enterpriseOperations";

const fleet = createSeedState();
const vehicle = fleet.vehicles[0];
const driver: DriverProfile = {
  id: "driver-a",
  employeeNumber: "E-1",
  displayName: "Driver A",
  status: "active",
  homeDepartment: "Operations",
  licenseNumberMasked: "***123",
  licenseClass: "C",
  licenseExpiresAt: "2027-01-01",
  endorsements: ["Air brakes"],
  restrictions: [],
  hiredAt: "2020-01-01",
};
const job: DispatchJob = {
  id: "job-a",
  reference: "DSP-100",
  startsAt: "2026-01-01T10:00:00Z",
  endsAt: "2026-01-01T12:00:00Z",
  origin: "Depot",
  destination: "Customer",
  distanceKm: 80,
  payloadKg: 500,
  requiredVehicleTypes: ["van"],
  requiredLicenseClass: "C",
  requiredEndorsements: [],
  priority: "medium",
  status: "unassigned",
};

describe("routing and dispatch", () => {
  it("assigns an eligible vehicle and driver", () => {
    expect(assignDispatch(job, vehicle, driver, [], 1000)).toMatchObject({
      status: "assigned",
      vehicleId: vehicle.id,
      driverId: driver.id,
    });
  });

  it("detects vehicle and driver overlap independently", () => {
    const existing = {
      ...job,
      id: "job-b",
      vehicleId: vehicle.id,
      driverId: driver.id,
      status: "assigned" as const,
    };
    const conflicts = validateDispatchAssignment(
      job,
      vehicle,
      driver,
      [existing],
      1000,
    );
    expect(conflicts.map((item) => item.code)).toEqual(
      expect.arrayContaining(["vehicle-overlap", "driver-overlap"]),
    );
  });

  it("blocks unavailable assets, wrong type, license and capacity", () => {
    const conflicts = validateDispatchAssignment(
      {
        ...job,
        requiredVehicleTypes: ["truck"],
        requiredLicenseClass: "D",
        payloadKg: 2000,
      },
      { ...vehicle, status: "out-of-service" },
      driver,
      [],
      1000,
    );
    expect(conflicts).toHaveLength(4);
    expect(() =>
      assignDispatch(
        { ...job, requiredVehicleTypes: ["truck"] },
        vehicle,
        driver,
        [],
      ),
    ).toThrow();
  });

  it("requires configured endorsements", () => {
    const conflicts = validateDispatchAssignment(
      { ...job, requiredEndorsements: ["Hazmat"] },
      vehicle,
      driver,
      [],
    );
    expect(conflicts[0].code).toBe("endorsement");
  });
});

describe("insurance policies and claims", () => {
  const policy: InsurancePolicy = {
    id: "policy-a",
    number: "POL-1",
    provider: "Example Mutual",
    startsAt: "2026-01-01",
    endsAt: "2026-12-31",
    coverageType: "collision",
    vehicleIds: [vehicle.id],
    limit: 100000,
    deductible: 1000,
    annualPremium: 5000,
    status: "active",
  };
  const claim: InsuranceClaim = {
    id: "claim-a",
    policyId: policy.id,
    vehicleId: vehicle.id,
    occurredAt: "2026-06-01",
    reportedAt: "2026-06-02",
    description: "Collision damage",
    claimedAmount: 10000,
    deductible: 1000,
    reserveAmount: 0,
    paidAmount: 0,
    status: "draft",
    documents: [],
  };

  it("evaluates policy date and vehicle endorsements", () => {
    expect(assessPolicyCoverage(policy, vehicle.id, "2026-06-01")).toEqual({
      covered: true,
      reasons: [],
    });
    expect(
      assessPolicyCoverage(policy, "other", "2027-01-01").reasons,
    ).toHaveLength(2);
  });

  it("enforces claim state transitions and reserve requirements", () => {
    const submitted = transitionClaim(claim, "submitted");
    const investigating = transitionClaim(submitted, "investigating");
    expect(() => transitionClaim(investigating, "approved")).toThrow(/reserve/);
    expect(
      transitionClaim(investigating, "approved", { reserveAmount: 9000 })
        .status,
    ).toBe("approved");
    expect(() => transitionClaim(claim, "paid")).toThrow(/Cannot transition/);
  });

  it("enforces paid amount within reserve", () => {
    const approved = {
      ...claim,
      status: "approved" as const,
      reserveAmount: 9000,
    };
    expect(() =>
      transitionClaim(approved, "paid", { paidAmount: 10000 }),
    ).toThrow(/within reserve/);
    expect(
      transitionClaim(approved, "paid", { paidAmount: 8000 }).paidAmount,
    ).toBe(8000);
  });

  it("reports retained claim cost plus deductible", () => {
    expect(claimNetCost({ ...claim, paidAmount: 7000 })).toBe(4000);
  });
});

describe("cost allocation and budgets", () => {
  const centers: CostCenter[] = [
    {
      id: "metro",
      code: "CC-10",
      name: "Metro",
      department: "Delivery",
      manager: "Manager",
      active: true,
    },
    {
      id: "freight",
      code: "CC-20",
      name: "Freight",
      department: "Freight",
      manager: "Manager",
      active: true,
    },
  ];
  const entry: CostLedgerEntry = {
    id: "cost-a",
    occurredAt: "2026-01-01",
    category: "fuel",
    amount: 1000,
    currency: "USD",
    sourceType: "invoice",
    sourceId: "inv-a",
    description: "Fuel invoice",
  };

  it("allocates equal costs without rounding loss", () => {
    const rule: AllocationRule = {
      id: "rule-a",
      name: "Equal fuel",
      sourceCategory: "fuel",
      method: "equal",
      costCenterIds: centers.map((item) => item.id),
      active: true,
    };
    const result = allocateCost(entry, rule, centers);
    expect(result.map((item) => item.amount)).toEqual([500, 500]);
    expect(result.reduce((sum, item) => sum + item.amount, 0)).toBe(
      entry.amount,
    );
  });

  it("allocates by department and distance", () => {
    const department: AllocationRule = {
      id: "d",
      name: "Department",
      sourceCategory: "fuel",
      method: "department",
      costCenterIds: centers.map((item) => item.id),
      active: true,
    };
    expect(
      allocateCost(entry, department, centers, {
        vehicleDepartment: "Freight",
      })[0].costCenterId,
    ).toBe("freight");
    const distance: AllocationRule = {
      ...department,
      id: "m",
      name: "Mileage",
      method: "distance",
    };
    expect(
      allocateCost(entry, distance, centers, {
        distancesByCenter: { metro: 300, freight: 700 },
      }).map((item) => item.amount),
    ).toEqual([300, 700]);
  });

  it("validates explicit allocation percentages", () => {
    const rule: AllocationRule = {
      id: "v",
      name: "Manual",
      sourceCategory: "fuel",
      method: "vehicle",
      costCenterIds: centers.map((item) => item.id),
      percentages: { metro: 70, freight: 20 },
      active: true,
    };
    expect(() => allocateCost(entry, rule, centers)).toThrow(/total 100/);
  });

  it("calculates committed and actual budget position", () => {
    const budget: Budget = {
      id: "budget-a",
      costCenterId: "metro",
      fiscalYear: 2026,
      category: "fuel",
      amount: 10000,
      committed: 2000,
      actual: 5000,
    };
    expect(budgetPosition(budget, 500)).toMatchObject({
      available: 2500,
      consumed: 7500,
      percentConsumed: 75,
      overBudget: false,
    });
    expect(budgetPosition(budget, 4000).overBudget).toBe(true);
  });
});

describe("compliance renewal workflow", () => {
  const document: ComplianceDocument = {
    id: "doc-a",
    vehicleId: vehicle.id,
    kind: "registration",
    name: "Registration",
    expiresAt: "2026-06-30",
    reminderDays: [90, 30],
    status: "valid",
  };

  it("plans renewals at the earliest configured reminder", () => {
    const result = planRenewals(
      [document],
      [],
      "Fleet Manager",
      new Date("2026-01-01"),
    );
    expect(result).toHaveLength(1);
    expect(result[0].dueAt.slice(0, 10)).toBe("2026-04-01");
  });

  it("does not duplicate open renewals", () => {
    const existing: RenewalTask = {
      id: "renew-a",
      documentId: document.id,
      vehicleId: vehicle.id,
      dueAt: "2026-04-01",
      status: "submitted",
      owner: "Fleet Manager",
    };
    expect(
      planRenewals(
        [document],
        [existing],
        "Fleet Manager",
        new Date("2026-01-01"),
      ),
    ).toEqual([]);
  });

  it("receives a replacement after submission", () => {
    const task: RenewalTask = {
      id: "renew-a",
      documentId: document.id,
      vehicleId: vehicle.id,
      dueAt: "2026-04-01",
      status: "submitted",
      owner: "Fleet Manager",
    };
    expect(
      completeRenewal(
        task,
        { ...document, id: "doc-b", expiresAt: "2027-06-30" },
        "2026-05-01",
      ),
    ).toMatchObject({ status: "received", replacementDocumentId: "doc-b" });
  });
});

describe("integration run controls", () => {
  const run: IntegrationRun = {
    id: "run-a",
    endpointId: "endpoint-a",
    startedAt: "2026-01-01",
    status: "running",
    readCount: 0,
    createdCount: 0,
    updatedCount: 0,
    rejectedCount: 0,
  };

  it("marks clean and partial runs accurately", () => {
    expect(
      finishIntegrationRun(run, {
        readCount: 10,
        createdCount: 8,
        updatedCount: 2,
        rejectedCount: 0,
      }).status,
    ).toBe("succeeded");
    expect(
      finishIntegrationRun(run, {
        readCount: 10,
        createdCount: 7,
        updatedCount: 2,
        rejectedCount: 1,
      }).status,
    ).toBe("partially-succeeded");
  });

  it("marks provider errors failed", () => {
    expect(
      finishIntegrationRun(
        run,
        { readCount: 0, createdCount: 0, updatedCount: 0, rejectedCount: 0 },
        "Provider unavailable",
      ),
    ).toMatchObject({ status: "failed", error: "Provider unavailable" });
  });
});
