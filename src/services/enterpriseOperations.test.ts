import { describe, expect, it } from "vitest";
import { createSeedState } from "../data/seed";
import type { Budget, CostCenter } from "../data/OperationsContext";
import type { ComplianceDocument, CostLedgerEntry } from "../domain/operations";
import type { DriverProfile } from "./assignmentService";
import {
  allocateCost,
  applyDispatchPlan,
  assessPolicyCoverage,
  assignDispatch,
  budgetPosition,
  claimNetCost,
  compareDispatchPerformance,
  analyzeDispatchPerformance,
  closeOutDispatch,
  completeRenewal,
  createDispatchPlan,
  dispatchPlanToCsv,
  dispatchPerformanceToCsv,
  finishIntegrationRun,
  planRenewals,
  previousDispatchPeriod,
  transitionClaim,
  validateDispatchAssignment,
  validateDispatchCompletion,
  type AllocationRule,
  type DispatchCompletionInput,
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

  it("compares commercial license classes by qualification rather than alphabetically", () => {
    expect(
      validateDispatchAssignment(
        { ...job, requiredLicenseClass: "C" },
        vehicle,
        { ...driver, licenseClass: "A" },
        [],
      ).some((conflict) => conflict.code === "license"),
    ).toBe(false);
    expect(
      validateDispatchAssignment(
        { ...job, requiredLicenseClass: "A" },
        vehicle,
        { ...driver, licenseClass: "C" },
        [],
      ).some((conflict) => conflict.code === "license"),
    ).toBe(true);
  });

  it("plans a deterministic, load-balanced set and explains unavailable work", () => {
    const jobs: DispatchJob[] = [
      { ...job, id: "lower", reference: "DSP-LOW", priority: "low" },
      { ...job, id: "higher", reference: "DSP-HIGH", priority: "high" },
    ];
    const plan = createDispatchPlan(jobs, [vehicle], [driver], {
      date: "2026-01-01",
      turnaroundMinutes: 45,
      maxDriverDutyHours: 10,
      vehicleCapacitiesKg: { [vehicle.id]: 1000 },
    });

    expect(plan.rows.map((row) => row.jobId)).toEqual(["higher", "lower"]);
    expect(plan.proposals).toHaveLength(1);
    expect(plan.proposals[0].jobId).toBe("higher");
    expect(plan.rows[1].blockers).toContain(
      "Vehicle needs at least 45 minutes between dispatches.",
    );
    expect(plan.summary).toMatchObject({
      jobsReviewed: 2,
      jobsProposed: 1,
      jobsBlocked: 1,
      proposedDistanceKm: 80,
      proposedPayloadKg: 500,
      estimatedDutyHours: 2,
    });
  });

  it("requires known capacity and rejects an expired driver's license", () => {
    const plan = createDispatchPlan(
      [{ ...job, endsAt: "2026-01-01T12:00:00Z" }],
      [vehicle],
      [{ ...driver, licenseExpiresAt: "2025-12-31" }],
      {
        date: "2026-01-01",
        turnaroundMinutes: 0,
        maxDriverDutyHours: 10,
        vehicleCapacitiesKg: {},
      },
    );

    expect(plan.proposals).toHaveLength(0);
    expect(plan.rows[0].blockers).toEqual(
      expect.arrayContaining([
        expect.stringContaining("capacity has not been recorded"),
        expect.stringContaining("license expires before the dispatch ends"),
      ]),
    );
  });

  it("validates the calendar date and operational planning limits", () => {
    expect(() =>
      createDispatchPlan([], [vehicle], [driver], {
        date: "2026-02-30",
        turnaroundMinutes: -1,
        maxDriverDutyHours: 20,
        vehicleCapacitiesKg: { [vehicle.id]: 0 },
      }),
    ).toThrow(/real YYYY-MM-DD/);
  });

  it("applies proposals atomically and revalidates the selected assignments", () => {
    const jobs = [{ ...job }, { ...job, id: "stale", status: "assigned" as const }];
    expect(() =>
      applyDispatchPlan(
        jobs,
        [vehicle],
        [driver],
        [
          { jobId: job.id, vehicleId: vehicle.id, driverId: driver.id },
          { jobId: "stale", vehicleId: vehicle.id, driverId: driver.id },
        ],
        {
          turnaroundMinutes: 45,
          maxDriverDutyHours: 10,
          vehicleCapacitiesKg: { [vehicle.id]: 1000 },
        },
      ),
    ).toThrow(/stale/);
    expect(jobs[0].status).toBe("unassigned");
  });

  it("escapes spreadsheet formulas in planning exports", () => {
    const plan = createDispatchPlan(
      [{ ...job, reference: "=HYPERLINK(\"https://example.test\")" }],
      [vehicle],
      [driver],
      {
        date: "2026-01-01",
        turnaroundMinutes: 0,
        maxDriverDutyHours: 10,
        vehicleCapacitiesKg: { [vehicle.id]: 1000 },
      },
    );

    expect(dispatchPlanToCsv(plan, [vehicle], [driver])).toContain(
      `"'=HYPERLINK(""https://example.test"")"`,
    );
  });

  it("requires explanations and flags meaningful trip-closeout variances", () => {
    const enRoute = { ...job, status: "en-route" as const };
    const input = {
      actualArrivalAt: "2026-01-01T13:00:00Z",
      actualDistanceKm: 110,
      fuelUsedLitres: 18,
      outcome: "partial" as const,
      exceptionNotes: " ",
    };
    expect(validateDispatchCompletion(enRoute, input)).toMatchObject({
      errors: [expect.stringContaining("short explanation")],
      warnings: expect.arrayContaining([
        expect.stringContaining("more than 20%"),
        expect.stringContaining("after the planned"),
      ]),
    });
    const closed = closeOutDispatch(
      enRoute,
      { ...input, exceptionNotes: "Customer unavailable" },
      "2026-01-01T15:00:00Z",
    );
    expect(closed).toMatchObject({
      status: "completed",
      completion: {
        outcome: "partial",
        actualDistanceKm: 110,
        exceptionNotes: "Customer unavailable",
        closedAt: "2026-01-01T15:00:00.000Z",
      },
    });
  });

  it("aggregates closed trip performance and exports route and driver summaries", () => {
    const completed = closeOutDispatch(
      { ...job, status: "en-route", driverId: driver.id },
      {
        actualArrivalAt: "2026-01-01T13:00:00Z",
        actualDistanceKm: 100,
        fuelUsedLitres: 20,
        outcome: "delivered",
      },
      "2026-01-02T00:00:00Z",
    );
    const report = analyzeDispatchPerformance([completed], {
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(report).toMatchObject({
      closedTrips: 1,
      deliveredTrips: 1,
      exceptions: 1,
      lateArrivals: 1,
      onTimeTrips: 0,
      onTimePercent: 0,
      plannedDistanceKm: 80,
      actualDistanceKm: 100,
      distanceVarianceKm: 20,
      fuelCoveragePercent: 100,
      fuelRecords: 1,
      fuelUsedLitres: 20,
      fuelLitresPer100Km: 20,
      averageDelayMinutes: 60,
      tripsMissingVehicle: 1,
      tripsMissingDriver: 0,
      vehicleAssignmentCoveragePercent: 0,
      driverAssignmentCoveragePercent: 100,
      lanes: [
        {
          lane: "Depot → Customer",
          trips: 1,
          fuelRecords: 1,
          fuelCoveragePercent: 100,
          fuelLitresPer100Km: 20,
        },
      ],
      drivers: [
        {
          driverId: driver.id,
          trips: 1,
          fuelRecords: 1,
          fuelCoveragePercent: 100,
          fuelLitresPer100Km: 20,
          lateArrivals: 1,
        },
      ],
      weeks: [
        {
          weekStarting: "2025-12-29",
          trips: 1,
          onTimeTrips: 0,
          exceptions: 1,
        },
      ],
      trips: [
        {
          reference: "DSP-100",
          delayMinutes: 60,
          issues: expect.arrayContaining([
            expect.objectContaining({ code: "late-arrival" }),
            expect.objectContaining({ code: "distance-variance" }),
          ]),
        },
      ],
    });
    expect(dispatchPerformanceToCsv(report)).toContain("Depot → Customer");
    expect(dispatchPerformanceToCsv(report)).toContain(driver.id);
    expect(dispatchPerformanceToCsv(report)).toContain("Review issues");
    expect(dispatchPerformanceToCsv(report)).toContain("Actual distance differed");
    expect(dispatchPerformanceToCsv(report)).toContain(
      "Vehicle assignment coverage percent",
    );
  });

  it("segments weekly on-time trends and reports fuel coverage separately", () => {
    const lateTrip = closeOutDispatch(
      { ...job, status: "en-route" },
      {
        actualArrivalAt: "2026-01-01T13:00:00Z",
        actualDistanceKm: 80,
        outcome: "delivered",
      },
      "2026-01-02T00:00:00Z",
    );
    const onTimeTrip = closeOutDispatch(
      {
        ...job,
        id: "job-next-week",
        reference: "DSP-101",
        startsAt: "2026-01-08T10:00:00Z",
        endsAt: "2026-01-08T12:00:00Z",
        status: "en-route",
      },
      {
        actualArrivalAt: "2026-01-08T11:30:00Z",
        actualDistanceKm: 75,
        outcome: "delivered",
      },
      "2026-01-09T00:00:00Z",
    );
    const report = analyzeDispatchPerformance([lateTrip, onTimeTrip], {
      from: "2026-01-01",
      to: "2026-01-31",
    });

    expect(report).toMatchObject({
      closedTrips: 2,
      exceptions: 1,
      lateArrivals: 1,
      onTimeTrips: 1,
      onTimePercent: 50,
      fuelRecords: 0,
      fuelCoveragePercent: 0,
      weeks: [
        { weekStarting: "2025-12-29", trips: 1, onTimeTrips: 0 },
        { weekStarting: "2026-01-05", trips: 1, onTimeTrips: 1 },
      ],
    });
  });

  it("does not report fuel efficiency when actual fuel was not recorded", () => {
    const completed = closeOutDispatch(
      { ...job, status: "en-route" },
      {
        actualArrivalAt: "2026-01-01T11:00:00Z",
        actualDistanceKm: 80,
        outcome: "delivered",
      },
      "2026-01-01T12:00:00Z",
    );
    const report = analyzeDispatchPerformance([completed], {
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(report.fuelRecords).toBe(0);
    expect(report.fuelLitresPer100Km).toBeUndefined();
  });

  it("validates performance date ranges", () => {
    expect(() =>
      analyzeDispatchPerformance([], { from: "2026-02-30", to: "2026-01-01" }),
    ).toThrow(/valid inclusive date range/);
  });

  it("builds an immediately preceding period with the same inclusive duration", () => {
    expect(
      previousDispatchPeriod({ from: "2026-03-01", to: "2026-03-07" }),
    ).toEqual({ from: "2026-02-22", to: "2026-02-28" });
    expect(() =>
      previousDispatchPeriod({ from: "2026-02-30", to: "2026-03-01" }),
    ).toThrow(/valid inclusive date range/);
  });

  it("compares service, exception, route and fuel metrics with correct direction", () => {
    const completed = (
      reference: string,
      dispatchDate: string,
      arrivalAt: string,
      actualDistanceKm: number,
      fuelUsedLitres: number,
      outcome: DispatchCompletionInput["outcome"],
      closedAt: string,
      exceptionNotes?: string,
    ) =>
      closeOutDispatch(
        {
          ...job,
          id: reference,
          reference,
          distanceKm: 100,
          startsAt: `${dispatchDate}T08:00:00Z`,
          endsAt: `${dispatchDate}T10:00:00Z`,
          status: "en-route",
        },
        {
          actualArrivalAt: arrivalAt,
          actualDistanceKm,
          fuelUsedLitres,
          outcome,
          exceptionNotes,
        },
        closedAt,
      );
    const current = analyzeDispatchPerformance(
      [
        completed(
          "CURRENT",
          "2026-03-01",
          "2026-03-01T09:30:00Z",
          100,
          10,
          "delivered",
          "2026-03-01T11:00:00Z",
        ),
      ],
      { from: "2026-03-01", to: "2026-03-07" },
    );
    const previous = analyzeDispatchPerformance(
      [
        completed(
          "PREVIOUS",
          "2026-02-22",
          "2026-02-22T11:00:00Z",
          120,
          24,
          "partial",
          "2026-02-23T00:00:00Z",
          "Customer received partial order",
        ),
      ],
      { from: "2026-02-22", to: "2026-02-28" },
    );
    const comparison = compareDispatchPerformance(current, previous);

    expect(comparison).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          metric: "on-time-rate",
          current: 100,
          previous: 0,
          difference: 100,
          higherIsBetter: true,
        }),
        expect.objectContaining({
          metric: "exception-trips",
          current: 0,
          previous: 1,
          difference: -1,
          higherIsBetter: false,
        }),
        expect.objectContaining({
          metric: "distance-variance",
          current: 0,
          previous: 20,
          difference: -20,
          higherIsBetter: false,
        }),
        expect.objectContaining({
          metric: "fuel-efficiency",
          current: 10,
          previous: 20,
          difference: -10,
          higherIsBetter: false,
        }),
      ]),
    );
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
