import { describe, expect, it } from "vitest";
import { createSeedState } from "../data/seed";
import type { MaintenancePlan } from "./maintenancePlanning";
import {
  bundleForecasts,
  completionFromWorkOrder,
  forecastFleetMaintenance,
  forecastMaintenancePlan,
  validateMaintenancePlan,
  workOrderFromPlanBundle,
} from "./maintenancePlanning";
import type {
  DriverProfile,
  VehiclePool,
  VehicleReservation,
} from "./assignmentService";
import {
  availablePoolVehicles,
  can,
  checkoutReservation,
  driverEligibility,
  driverRiskScore,
  requirePermission,
  returnReservation,
  validateAssignment,
  validateReservation,
} from "./assignmentService";

const state = createSeedState();
const vehicle = state.vehicles[0];
const plan: MaintenancePlan = {
  id: "plan-a",
  name: "Comprehensive service",
  description: "Service by time, distance, or engine hours.",
  vehicleIds: [vehicle.id],
  triggerMode: "any",
  intervalDays: 180,
  intervalKm: 10000,
  intervalEngineHours: 500,
  warningDays: 30,
  warningKm: 1500,
  warningEngineHours: 50,
  estimatedLaborHours: 2,
  estimatedPartsCost: 200,
  priority: "medium",
  active: true,
  checklist: ["Change oil", "Inspect brakes"],
};

describe("maintenance planning", () => {
  it("uses any-trigger semantics for high-mileage assets", () => {
    const result = forecastMaintenancePlan(
      plan,
      vehicle,
      [
        {
          id: "completion",
          planId: plan.id,
          vehicleId: vehicle.id,
          completedAt: "2026-01-01T00:00:00Z",
          odometerKm: 40000,
          engineHours: 1000,
        },
      ],
      {
        vehicleId: vehicle.id,
        at: "2026-02-01T00:00:00Z",
        odometerKm: 51000,
        engineHours: 1100,
      },
      new Date("2026-02-01T00:00:00Z"),
    );
    expect(result.status).toBe("overdue");
    expect(
      result.dimensions.find((dimension) => dimension.kind === "distance")
        ?.remaining,
    ).toBe(-1000);
  });

  it("requires all dimensions when configured", () => {
    const result = forecastMaintenancePlan(
      { ...plan, triggerMode: "all" },
      vehicle,
      [
        {
          id: "completion",
          planId: plan.id,
          vehicleId: vehicle.id,
          completedAt: "2026-01-01T00:00:00Z",
          odometerKm: 40000,
          engineHours: 1000,
        },
      ],
      {
        vehicleId: vehicle.id,
        at: "2026-02-01T00:00:00Z",
        odometerKm: 51000,
        engineHours: 1100,
      },
      new Date("2026-02-01T00:00:00Z"),
    );
    expect(result.status).toBe("current");
  });

  it("returns unknown without usable dimensions", () => {
    const result = forecastMaintenancePlan(
      {
        ...plan,
        intervalDays: undefined,
        intervalKm: undefined,
        intervalEngineHours: 500,
      },
      vehicle,
      [
        {
          id: "completion-without-engine-meter",
          planId: plan.id,
          vehicleId: vehicle.id,
          completedAt: "2026-01-01T00:00:00Z",
          odometerKm: vehicle.odometerKm,
        },
      ],
      undefined,
    );
    expect(result.status).toBe("unknown");
  });

  it("starts meter intervals from the current vehicle readings without telematics", () => {
    const result = forecastMaintenancePlan(
      { ...plan, intervalDays: undefined },
      { ...vehicle, odometerKm: 51000, engineHours: 1200 },
      [],
      undefined,
      new Date("2026-02-01T00:00:00Z"),
    );
    expect(result.status).toBe("current");
    expect(
      result.dimensions.find((dimension) => dimension.kind === "distance")
        ?.remaining,
    ).toBe(10000);
    expect(
      result.dimensions.find((dimension) => dimension.kind === "engine-hours")
        ?.remaining,
    ).toBe(500);
  });

  it("leaves an engine-hours trigger unknown when completion lacks that reading", () => {
    const result = forecastMaintenancePlan(
      {
        ...plan,
        intervalDays: undefined,
        intervalKm: undefined,
        warningDays: undefined,
        warningKm: undefined,
      },
      vehicle,
      [
        {
          id: "completion-without-engine-meter",
          planId: plan.id,
          vehicleId: vehicle.id,
          completedAt: "2026-01-01T00:00:00Z",
          odometerKm: vehicle.odometerKm,
        },
      ],
      undefined,
      new Date("2026-02-01T00:00:00Z"),
    );
    expect(result.status).toBe("unknown");
    expect(result.dimensions).toHaveLength(0);
  });

  it("forecasts and bundles fleet work", () => {
    const forecasts = forecastFleetMaintenance(
      [plan],
      state.vehicles,
      [
        {
          id: "completion",
          planId: plan.id,
          vehicleId: vehicle.id,
          completedAt: "2025-01-01T00:00:00Z",
          odometerKm: 30000,
          engineHours: 500,
        },
      ],
      [
        {
          vehicleId: vehicle.id,
          at: "2026-01-01",
          odometerKm: 50000,
          engineHours: 1200,
        },
      ],
      new Date("2026-01-01"),
    );
    const bundles = bundleForecasts(forecasts);
    expect(bundles).toHaveLength(1);
    expect(bundles[0].estimatedLaborHours).toBe(2);
    const order = workOrderFromPlanBundle(
      bundles[0],
      "WO-3000",
      "2026-01-01",
      50000,
    );
    expect(order.scheduleIds).toEqual([plan.id]);
    expect(order.labor[0].hours).toBe(2);
    expect(order.description).toContain("- Change oil");
    expect(order.description).toContain("- Inspect brakes");
  });

  it("validates plans with actionable errors", () => {
    const errors = validateMaintenancePlan({
      ...plan,
      name: "",
      vehicleIds: [],
      intervalDays: undefined,
      intervalKm: undefined,
      intervalEngineHours: undefined,
      estimatedLaborHours: -1,
      checklist: [],
    });
    expect(errors).toHaveLength(5);
  });

  it("creates a completion only from linked completed work", () => {
    const order = {
      ...state.workOrders[0],
      status: "completed" as const,
      completedAt: "2026-01-01",
      scheduleIds: [plan.id],
    };
    expect(completionFromWorkOrder(plan, order, 1234)).toMatchObject({
      planId: plan.id,
      engineHours: 1234,
    });
    expect(() =>
      completionFromWorkOrder(plan, { ...order, scheduleIds: [] }),
    ).toThrow(/does not include/);
  });
});

describe("driver eligibility and vehicle pools", () => {
  const driver: DriverProfile = {
    id: "driver-a",
    employeeNumber: "E-100",
    displayName: "Driver A",
    status: "active",
    homeDepartment: "Operations",
    licenseNumberMasked: "*****1234",
    licenseClass: "C",
    licenseExpiresAt: "2027-01-01",
    endorsements: [],
    restrictions: [],
    hiredAt: "2020-01-01",
  };
  const pool: VehiclePool = {
    id: "pool-a",
    name: "Operations pool",
    department: "Operations",
    vehicleIds: [vehicle.id, state.vehicles[1].id],
    eligibilityTraining: ["Defensive driving"],
    minimumLicenseClass: "C",
    advanceBookingDays: 90,
    active: true,
  };
  const training = [
    {
      id: "training",
      driverId: driver.id,
      course: "Defensive driving",
      completedAt: "2025-01-01",
      expiresAt: "2027-01-01",
      provider: "Training provider",
    },
  ];

  it("accepts licensed and trained drivers", () => {
    expect(
      driverEligibility(driver, pool, training, new Date("2026-01-01")),
    ).toMatchObject({ eligible: true, reasons: [] });
  });

  it("rejects expired licenses and missing training", () => {
    const result = driverEligibility(
      { ...driver, licenseExpiresAt: "2025-01-01" },
      pool,
      [],
      new Date("2026-01-01"),
    );
    expect(result.eligible).toBe(false);
    expect(result.reasons).toHaveLength(2);
  });

  it("finds available vehicles while respecting overlaps", () => {
    const reservations: VehicleReservation[] = [
      {
        id: "reservation",
        poolId: pool.id,
        vehicleId: vehicle.id,
        driverId: driver.id,
        startsAt: "2026-01-10T09:00:00Z",
        endsAt: "2026-01-10T12:00:00Z",
        purpose: "Site visit",
        status: "confirmed",
      },
    ];
    const available = availablePoolVehicles(
      pool,
      state.vehicles,
      reservations,
      "2026-01-10T10:00:00Z",
      "2026-01-10T11:00:00Z",
    );
    expect(available.some((candidate) => candidate.id === vehicle.id)).toBe(
      false,
    );
  });

  it("validates and completes a reservation lifecycle", () => {
    const reservation: VehicleReservation = {
      id: "reservation",
      poolId: pool.id,
      vehicleId: vehicle.id,
      driverId: driver.id,
      startsAt: "2026-01-10T09:00:00Z",
      endsAt: "2026-01-10T12:00:00Z",
      purpose: "Site visit",
      status: "confirmed",
    };
    expect(
      validateReservation(
        reservation,
        pool,
        driver,
        state.vehicles,
        [],
        training,
        new Date("2026-01-01"),
      ),
    ).toEqual([]);
    const checkedOut = checkoutReservation(
      reservation,
      50000,
      "2026-01-10T08:30:00Z",
    );
    expect(checkedOut.status).toBe("checked-out");
    const returned = returnReservation(checkedOut, 50100);
    expect(returned).toMatchObject({
      status: "completed",
      returnedOdometerKm: 50100,
    });
  });

  it("prevents overlapping primary assignments", () => {
    const existing = {
      id: "assignment-a",
      vehicleId: vehicle.id,
      driverId: driver.id,
      startsAt: "2026-01-01",
      kind: "primary" as const,
      department: "Operations",
    };
    const candidate = {
      ...existing,
      id: "assignment-b",
      driverId: "driver-b",
      startsAt: "2026-02-01",
    };
    expect(validateAssignment(candidate, [existing])).toEqual([
      "Vehicle already has a primary assignment in this period.",
    ]);
  });

  it("weights driver incidents by severity and preventability", () => {
    const risk = driverRiskScore(
      driver,
      [
        {
          id: "incident-1",
          driverId: driver.id,
          occurredAt: "2025-06-01",
          category: "collision",
          severity: "major",
          description: "Collision",
          preventable: true,
        },
        {
          id: "incident-2",
          driverId: driver.id,
          occurredAt: "2025-08-01",
          category: "citation",
          severity: "moderate",
          description: "Citation",
          preventable: true,
        },
      ],
      new Date("2026-01-01"),
    );
    expect(risk.level).toBe("high");
    expect(risk.incidentCount).toBe(2);
  });

  it("applies local role permissions", () => {
    expect(can("viewer", "assets.read")).toBe(true);
    expect(can("viewer", "assets.write")).toBe(false);
    expect(can("administrator", "settings.manage")).toBe(true);
    expect(() => requirePermission("driver", "purchasing.approve")).toThrow(
      /lacks permission/,
    );
  });
});
