import { describe, expect, it } from "vitest";
import { createSeedState } from "../data/seed";
import {
  allForecasts,
  dashboardMetrics,
  forecastSchedule,
  fuelEfficiencyForVehicle,
  nextWorkOrderNumber,
  validateVin,
  workOrderSubtotal,
  workOrderTotal,
} from "./rules";

describe("work-order cost rules", () => {
  it("calculates parts, labor, discount and tax without taxing a negative balance", () => {
    const state = createSeedState();
    const order = state.workOrders[0];
    expect(workOrderSubtotal(order)).toBe(830.5);
    expect(workOrderTotal(order)).toBeCloseTo(896.94, 2);
    expect(workOrderTotal({ ...order, discount: 9999 })).toBe(0);
  });

  it("generates the next number while ignoring malformed numbers", () => {
    const state = createSeedState();
    expect(nextWorkOrderNumber(state.workOrders)).toBe("WO-1062");
    expect(
      nextWorkOrderNumber([{ ...state.workOrders[0], number: "pending" }]),
    ).toBe("WO-1001");
  });
});

describe("service forecasting", () => {
  it("marks a distance-based schedule overdue when the odometer passed its due value", () => {
    const state = createSeedState();
    const vehicle = state.vehicles[0];
    const result = forecastSchedule(
      state,
      {
        ...state.schedules[0],
        basis: "distance",
        intervalKm: 1000,
        lastServiceOdometerKm: vehicle.odometerKm - 1001,
        intervalDays: undefined,
        lastServiceDate: undefined,
      },
      new Date("2026-01-01T00:00:00Z"),
    );
    expect(result?.status).toBe("overdue");
    expect(result?.kmRemaining).toBe(-1);
  });

  it("sorts overdue items before current items", () => {
    const forecasts = allForecasts(
      createSeedState(),
      new Date("2026-11-29T00:00:00Z"),
    );
    const statuses = forecasts.map((forecast) => forecast.status);
    const firstCurrent = statuses.indexOf("current");
    const lastOverdue = statuses.lastIndexOf("overdue");
    expect(firstCurrent === -1 || lastOverdue < firstCurrent).toBe(true);
  });
});

describe("fuel anomaly checks", () => {
  it("computes full-tank efficiency and flags meaningful deviations", () => {
    const state = createSeedState();
    const vehicle = state.vehicles[0];
    const entries = fuelEfficiencyForVehicle(vehicle, state.fuelLogs, 20);
    expect(entries.some((entry) => entry.litersPer100Km !== undefined)).toBe(
      true,
    );
    expect(entries.some((entry) => entry.isAnomaly)).toBe(true);
  });

  it("flags a non-increasing odometer reading", () => {
    const state = createSeedState();
    const vehicle = state.vehicles[0];
    const logs = state.fuelLogs
      .filter((log) => log.vehicleId === vehicle.id)
      .slice(0, 2);
    const result = fuelEfficiencyForVehicle(
      vehicle,
      [
        { ...logs[0], odometerKm: 10 },
        { ...logs[1], odometerKm: 10 },
      ],
      25,
    );
    expect(result[0].isAnomaly).toBe(true);
    expect(result[0].anomalyReason).toMatch(/Odometer/);
  });
});

describe("fleet metrics and validation", () => {
  it("counts only operationally active vehicles", () => {
    const metrics = dashboardMetrics(createSeedState(), new Date());
    expect(metrics.activeVehicles).toBe(3);
    expect(metrics.unavailableVehicles).toBe(2);
    expect(metrics.openDefects).toBe(3);
  });

  it("accepts valid VIN characters and rejects I, O and short values", () => {
    expect(validateVin("1FTBR1C80PKA00101")).toBe(true);
    expect(validateVin("1FTBR1C80PIA00101")).toBe(false);
    expect(validateVin("short")).toBe(false);
  });
});
