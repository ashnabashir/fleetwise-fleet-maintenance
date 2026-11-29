import { describe, expect, it } from "vitest";
import { createSeedState } from "../data/seed";
import type {
  AssetLifecycleEvent,
  ComplianceDocument,
  FuelTransaction,
  InventoryMovement,
  Part,
  PurchaseOrder,
  StockBalance,
} from "../domain/operations";
import {
  calculateVehicleTco,
  currentBookValue,
  depreciationSchedule,
  evaluateDisposal,
  scoreReplacement,
  summarizeDowntime,
  validateLifecycleTransition,
} from "./lifecycleService";
import {
  applyCycleCount,
  buildReorderDrafts,
  calculateAvailability,
  issueReservedPart,
  movementLedgerBalance,
  purchaseOrderTotal,
  receivePurchaseOrderLine,
  reservePart,
  returnPart,
  validatePart,
  weightedAverageCost,
} from "./inventoryService";
import {
  assessDefectEscalations,
  assessDocuments,
  buildRecallWorkOrder,
  recallExposure,
  validateDocument,
  warrantyEligibility,
} from "./complianceService";
import {
  batteryHealthTrend,
  chargingEfficiency,
  defaultFuelPolicy,
  evaluateFuelTransaction,
  matchFuelTransaction,
  reconcileTank,
} from "./energyService";

const state = createSeedState();
const vehicle = state.vehicles[0];

describe("asset lifecycle accounting", () => {
  it("creates a capped straight-line schedule", () => {
    const points = depreciationSchedule(
      vehicle,
      {
        method: "straight-line",
        usefulLifeMonths: 60,
        residualValue: 5800,
      },
      "2030-12-01T00:00:00Z",
    );
    expect(points).toHaveLength(60);
    expect(points.at(-1)?.bookValue).toBeCloseTo(5800);
    expect(
      points.reduce((sum, point) => sum + point.periodExpense, 0),
    ).toBeCloseTo(46000);
  });

  it("supports declining-balance depreciation without passing residual", () => {
    const points = depreciationSchedule(
      vehicle,
      {
        method: "declining-balance",
        usefulLifeMonths: 120,
        residualValue: 10000,
        annualDecliningRate: 0.4,
      },
      "2035-01-01T00:00:00Z",
    );
    expect(points.every((point) => point.bookValue >= 10000)).toBe(true);
    expect(
      currentBookValue(
        vehicle,
        {
          method: "declining-balance",
          usefulLifeMonths: 120,
          residualValue: 10000,
          annualDecliningRate: 0.4,
        },
        "2025-01-01T00:00:00Z",
      ),
    ).toBeLessThan(vehicle.acquisitionCost);
  });

  it("calculates usage depreciation from meter snapshots", () => {
    const points = depreciationSchedule(
      vehicle,
      {
        method: "usage",
        usefulLifeMonths: 60,
        usefulDistanceKm: 200000,
        residualValue: 11800,
      },
      "2023-05-01T00:00:00Z",
      [
        { at: "2023-02-28T00:00:00Z", odometerKm: 0 },
        { at: "2023-03-31T00:00:00Z", odometerKm: 4000 },
        { at: "2023-04-30T00:00:00Z", odometerKm: 9000 },
      ],
    );
    expect(points.length).toBeGreaterThan(0);
    expect(points[0].periodExpense).toBeGreaterThanOrEqual(0);
  });

  it("evaluates disposal proceeds, tax, and accounting lines", () => {
    const result = evaluateDisposal({
      vehicleId: vehicle.id,
      proposedAt: "2026-01-01T00:00:00Z",
      saleProceeds: 20000,
      fees: 500,
      bookValue: 15000,
      taxRate: 0.1,
    });
    expect(result.taxAmount).toBe(450);
    expect(result.netProceeds).toBe(19050);
    expect(result.gainOrLoss).toBe(4050);
    expect(result.ledgerEntries).toHaveLength(3);
  });

  it("enforces lifecycle stage and odometer invariants", () => {
    const prior: AssetLifecycleEvent = {
      id: "life-1",
      vehicleId: vehicle.id,
      occurredAt: "2025-01-01T00:00:00Z",
      stage: "in-service",
      status: "active",
      reason: "Commissioned",
      odometerKm: 1000,
      actor: "Manager",
    };
    const valid: AssetLifecycleEvent = {
      id: "life-2",
      vehicleId: vehicle.id,
      occurredAt: "2025-02-01T00:00:00Z",
      previousStage: "in-service",
      stage: "restricted",
      status: "out-of-service",
      reason: "Safety hold",
      odometerKm: 2000,
      actor: "Manager",
    };
    expect(validateLifecycleTransition(prior, valid)).toEqual([]);
    expect(
      validateLifecycleTransition(prior, {
        ...valid,
        stage: "ordered",
        odometerKm: 500,
      }),
    ).toHaveLength(2);
  });

  it("summarizes overlapping downtime within report boundaries", () => {
    const summary = summarizeDowntime(
      [
        {
          id: "down-1",
          vehicleId: vehicle.id,
          startedAt: "2026-01-01T00:00:00Z",
          endedAt: "2026-01-03T00:00:00Z",
          category: "scheduled-maintenance",
          reason: "Service",
          planned: true,
        },
        {
          id: "down-2",
          vehicleId: vehicle.id,
          startedAt: "2026-01-04T00:00:00Z",
          endedAt: "2026-01-05T00:00:00Z",
          category: "unscheduled-repair",
          reason: "Failure",
          planned: false,
        },
      ],
      "2026-01-02T00:00:00Z",
      "2026-01-05T00:00:00Z",
    );
    expect(summary.get(vehicle.id)?.hours).toBe(48);
    expect(summary.get(vehicle.id)?.plannedHours).toBe(24);
  });

  it("builds a complete TCO result", () => {
    const entries = [
      {
        id: "1",
        vehicleId: vehicle.id,
        occurredAt: "2026-01-01",
        category: "fuel" as const,
        amount: 1000,
        currency: "USD" as const,
        sourceType: "fuel",
        sourceId: "f",
        description: "Fuel",
      },
      {
        id: "2",
        vehicleId: vehicle.id,
        occurredAt: "2026-02-01",
        category: "maintenance" as const,
        amount: 500,
        currency: "USD" as const,
        sourceType: "wo",
        sourceId: "w",
        description: "Repair",
      },
      {
        id: "3",
        vehicleId: vehicle.id,
        occurredAt: "2026-03-01",
        category: "disposal" as const,
        amount: -200,
        currency: "USD" as const,
        sourceType: "sale",
        sourceId: "s",
        description: "Credit",
      },
    ];
    const result = calculateVehicleTco(
      vehicle.id,
      entries,
      10000,
      "2026-01-01",
      "2026-12-31",
    );
    expect(result.total).toBe(1300);
    expect(result.costPerKm).toBe(0.13);
  });

  it("scores high-cost, high-downtime replacement candidates", () => {
    const score = scoreReplacement({
      vehicle,
      asOf: "2033-01-01T00:00:00Z",
      expectedLifeYears: 7,
      expectedDistanceKm: 200000,
      maintenanceCost12Months: 20000,
      replacementValue: 50000,
      downtimeHours12Months: 300,
      safetyDefects12Months: 4,
    });
    expect(score.total).toBeGreaterThan(50);
    expect(["monitor", "replace"]).toContain(score.recommendation);
  });
});

describe("parts and purchasing", () => {
  const part: Part = {
    id: "part-a",
    sku: "FILTER-A",
    name: "Engine filter",
    description: "Service filter",
    category: "Filters",
    unitOfMeasure: "each",
    averageUnitCost: 20,
    taxable: true,
    active: true,
    compatibleVehicleIds: [],
    reorderPoint: 4,
    reorderQuantity: 10,
    preferredVendorId: "vendor-a",
  };
  const balance: StockBalance = {
    partId: part.id,
    locationId: "main",
    onHand: 5,
    reserved: 2,
    onOrder: 0,
  };

  it("calculates available and reorder stock", () => {
    const [available] = calculateAvailability([part], [balance]);
    expect(available.available).toBe(3);
    expect(available.belowReorderPoint).toBe(true);
    expect(available.suggestedOrderQuantity).toBe(10);
  });

  it("reserves, issues, and returns inventory", () => {
    const reserved = reservePart(balance, {
      partId: part.id,
      locationId: "main",
      workOrderId: "wo",
      quantity: 2,
    });
    expect(reserved.reserved).toBe(4);
    const issued = issueReservedPart(
      reserved,
      { partId: part.id, locationId: "main", workOrderId: "wo", quantity: 2 },
      "2026-01-01",
      "Tech",
      () => "move-1",
    );
    expect(issued.balance).toMatchObject({ onHand: 3, reserved: 2 });
    expect(issued.movement.quantity).toBe(-2);
    const returned = returnPart(
      issued.balance,
      part.id,
      "main",
      "wo",
      1,
      "2026-01-02",
      "Tech",
      () => "move-2",
    );
    expect(returned.balance.onHand).toBe(4);
  });

  it("rejects over-reservation and invalid part configuration", () => {
    expect(() =>
      reservePart(balance, {
        partId: part.id,
        locationId: "main",
        workOrderId: "wo",
        quantity: 4,
      }),
    ).toThrow(/Insufficient/);
    expect(validatePart({ ...part, sku: "", reorderQuantity: 0 })).toEqual(
      expect.arrayContaining([
        "SKU is required.",
        "Reorder quantity must be positive.",
      ]),
    );
  });

  it("computes weighted average cost", () => {
    expect(weightedAverageCost(10, 5, 10, 7)).toBe(6);
    expect(() => weightedAverageCost(-1, 5, 1, 5)).toThrow();
  });

  it("receives a purchase order and closes it", () => {
    const order: PurchaseOrder = {
      id: "po",
      number: "PO-1",
      vendorId: "vendor-a",
      locationId: "main",
      state: "submitted",
      currency: "USD",
      freight: 10,
      taxRate: 0.1,
      lines: [
        {
          id: "line",
          partId: part.id,
          description: part.name,
          quantityOrdered: 4,
          quantityReceived: 0,
          unitCost: 20,
        },
      ],
    };
    expect(purchaseOrderTotal(order)).toBe(99);
    const receipt = receivePurchaseOrderLine(
      order,
      balance,
      {
        purchaseOrderId: "po",
        lineId: "line",
        quantity: 4,
        receivedAt: "2026-01-01",
        actor: "Clerk",
      },
      () => "receipt",
    );
    expect(receipt.order.state).toBe("received");
    expect(receipt.balance.onHand).toBe(9);
    expect(receipt.balance.onOrder).toBe(0);
  });

  it("groups reorder drafts by preferred vendor", () => {
    const drafts = buildReorderDrafts(
      [part],
      [balance],
      new Map([["vendor-a", 100]]),
      "main",
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      vendorId: "vendor-a",
      estimatedTotal: 200,
      meetsMinimum: true,
    });
  });

  it("records count variances and rebuilds ledger quantities", () => {
    const counted = applyCycleCount(
      balance,
      {
        partId: part.id,
        locationId: "main",
        expected: 5,
        counted: 3,
        unitCost: 20,
      },
      "2026-01-01",
      "Counter",
      () => "count",
    );
    expect(counted.varianceValue).toBe(-40);
    expect(counted.movement?.quantity).toBe(-2);
    expect(
      movementLedgerBalance(5, [counted.movement!] as InventoryMovement[]),
    ).toBe(3);
  });
});

describe("compliance, recalls, and warranties", () => {
  it("flags expired and missing blocking documents", () => {
    const document: ComplianceDocument = {
      id: "doc",
      vehicleId: vehicle.id,
      kind: "registration",
      name: "Registration",
      expiresAt: "2026-01-01",
      reminderDays: [30],
      status: "valid",
    };
    const findings = assessDocuments(
      [document],
      [vehicle],
      new Date("2026-02-01"),
    );
    expect(
      findings.some(
        (finding) => finding.document.id === "doc" && finding.blocksOperation,
      ),
    ).toBe(true);
    expect(
      findings.filter((finding) => finding.status === "missing"),
    ).toHaveLength(3);
  });

  it("tracks stop-drive recall exposure and creates work", () => {
    const recall = {
      id: "recall",
      campaignNumber: "SAFE-26",
      manufacturer: vehicle.make,
      title: "Steering fastener",
      description: "Fastener may loosen.",
      publishedAt: "2026-01-01",
      severity: "stop-drive" as const,
      affectedVehicleIds: [vehicle.id],
      completedVehicleIds: [],
      remedy: "Replace fastener",
      deadline: "2026-01-15",
    };
    const exposure = recallExposure(
      [recall],
      [vehicle],
      new Date("2026-02-01"),
    );
    expect(exposure[0]).toMatchObject({ overdue: true, blocksOperation: true });
    expect(
      buildRecallWorkOrder(recall, vehicle, "WO-2000", "2026-01-02"),
    ).toMatchObject({ priority: "critical", vehicleId: vehicle.id });
  });

  it("checks date and distance warranty eligibility", () => {
    const eligible = warrantyEligibility(
      {
        id: "war",
        provider: "Provider",
        name: "Powertrain",
        vehicleId: vehicle.id,
        startsAt: "2025-01-01",
        endsAt: "2027-01-01",
        distanceLimitKm: 50000,
        startingOdometerKm: 10000,
        terms: "Covered components",
        status: "active",
      },
      "2026-01-01",
      30000,
    );
    expect(eligible.eligible).toBe(true);
    expect(eligible.distanceRemainingKm).toBe(30000);
  });

  it("validates document chronology and size", () => {
    expect(
      validateDocument({
        id: "doc",
        kind: "permit",
        name: "",
        issuedAt: "2026-02-01",
        expiresAt: "2026-01-01",
        reminderDays: [-1],
        fileSizeBytes: 30 * 1024 * 1024,
        status: "valid",
      }),
    ).toHaveLength(4);
  });

  it("escalates unresolved safety findings", () => {
    const escalations = assessDefectEscalations(
      state.defects,
      undefined,
      new Date("2030-01-01"),
    );
    expect(escalations.every((entry) => entry.breached)).toBe(true);
    expect(
      escalations.find((entry) => entry.defect.safetyRelated)
        ?.shouldRemoveFromService,
    ).toBe(true);
  });
});

describe("fuel and energy controls", () => {
  const transaction: FuelTransaction = {
    id: "tx",
    cardNumberMasked: "****1234",
    vehicleId: vehicle.id,
    occurredAt: "2026-01-01T02:00:00Z",
    merchant: "Station",
    product: "gasoline",
    quantity: 120,
    unitPrice: 1.5,
    totalAmount: 180,
    externalReference: "external-1",
    reconciliationState: "unmatched",
    exceptions: [],
  };

  it("flags tank overfill and outside-hours transactions", () => {
    const exceptions = evaluateFuelTransaction(
      transaction,
      {
        id: "card",
        maskedNumber: "****1234",
        status: "active",
        assignedVehicleId: vehicle.id,
        dailyAmountLimit: 500,
        dailyTransactionLimit: 3,
        allowedProducts: ["gasoline"],
      },
      vehicle,
      [],
      defaultFuelPolicy,
    );
    expect(exceptions.map((exception) => exception.code)).toEqual(
      expect.arrayContaining(["volume", "time"]),
    );
  });

  it("matches card transactions to entered fuel logs", () => {
    const log = {
      ...state.fuelLogs[0],
      vehicleId: vehicle.id,
      fueledAt: transaction.occurredAt,
      totalCost: transaction.totalAmount,
    };
    expect(matchFuelTransaction(transaction, [log])?.log.id).toBe(log.id);
  });

  it("reconciles bulk tanks and flags excess variance", () => {
    const result = reconcileTank(
      {
        id: "open",
        tankId: "tank",
        recordedAt: "2026-01-01",
        volumeLiters: 1000,
        source: "gauge",
      },
      {
        id: "close",
        tankId: "tank",
        recordedAt: "2026-01-31",
        volumeLiters: 850,
        source: "gauge",
      },
      [
        {
          id: "delivery",
          tankId: "tank",
          deliveredAt: "2026-01-10",
          volumeLiters: 500,
          invoiceAmount: 700,
        },
      ],
      [
        {
          id: "dispense",
          tankId: "tank",
          dispensedAt: "2026-01-20",
          volumeLiters: 600,
        },
      ],
      1,
    );
    expect(result.expectedClosing).toBe(900);
    expect(result.varianceLiters).toBe(-50);
    expect(result.exception).toBe(true);
  });

  it("calculates charging power, cost, and loss", () => {
    const result = chargingEfficiency(
      {
        id: "charge",
        vehicleId: vehicle.id,
        stationId: "station",
        startedAt: "2026-01-01T00:00:00Z",
        endedAt: "2026-01-01T02:00:00Z",
        energyKwh: 50,
        cost: 10,
        startingStateOfChargePercent: 20,
        endingStateOfChargePercent: 70,
      },
      80,
    );
    expect(result.averagePowerKw).toBe(25);
    expect(result.costPerKwh).toBe(0.2);
    expect(result.chargingLossPercent).toBe(20);
  });

  it("detects degrading EV batteries", () => {
    const trend = batteryHealthTrend([
      {
        id: "a",
        vehicleId: vehicle.id,
        recordedAt: "2025-01-01",
        stateOfChargePercent: 50,
        stateOfHealthPercent: 95,
      },
      {
        id: "b",
        vehicleId: vehicle.id,
        recordedAt: "2026-01-01",
        stateOfChargePercent: 50,
        stateOfHealthPercent: 72,
      },
    ]);
    expect(trend.warning).toBe(true);
    expect(trend.annualDegradationPercent).toBeGreaterThan(20);
  });
});
