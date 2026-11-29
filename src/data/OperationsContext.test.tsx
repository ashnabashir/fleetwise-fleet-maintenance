import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import {
  createEmptyOperationsState,
  OperationsProvider,
  reduceOperationsState,
  useOperations,
} from "./OperationsContext";
import type { Part, PurchaseOrder, StockBalance } from "../domain/operations";

const part: Part = {
  id: "part-a",
  sku: "FLT-A",
  name: "Service filter",
  description: "Synthetic media filter",
  category: "Filters",
  unitOfMeasure: "each",
  averageUnitCost: 18,
  taxable: true,
  active: true,
  compatibleVehicleIds: [],
  reorderPoint: 4,
  reorderQuantity: 12,
};

const balance: StockBalance = {
  partId: part.id,
  locationId: "main",
  onHand: 10,
  reserved: 2,
  onOrder: 5,
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <OperationsProvider>{children}</OperationsProvider>
);

beforeEach(() => {
  window.localStorage.clear();
});

describe("operations reducer", () => {
  it("creates a fully initialized empty state", () => {
    const state = createEmptyOperationsState();
    expect(state.schemaVersion).toBe(1);
    expect(state.revision).toBe(0);
    expect(state.parts).toEqual([]);
    expect(state.reservations).toEqual([]);
    expect(state.notifications).toEqual([]);
  });

  it("upserts records while preserving collection identity rules", () => {
    const initial = createEmptyOperationsState();
    const created = reduceOperationsState(initial, {
      type: "upsert",
      collection: "parts",
      record: part,
    });
    expect(created.parts).toEqual([part]);
    expect(created.revision).toBe(1);
    const updated = reduceOperationsState(created, {
      type: "upsert",
      collection: "parts",
      record: { ...part, averageUnitCost: 21 },
    });
    expect(updated.parts).toHaveLength(1);
    expect(updated.parts[0].averageUnitCost).toBe(21);
    expect(updated.revision).toBe(2);
  });

  it("removes only the selected record", () => {
    const initial = {
      ...createEmptyOperationsState(),
      parts: [part, { ...part, id: "part-b", sku: "FLT-B" }],
    };
    const result = reduceOperationsState(initial, {
      type: "remove",
      collection: "parts",
      id: part.id,
    });
    expect(result.parts.map((record) => record.id)).toEqual(["part-b"]);
  });

  it("replaces a collection atomically", () => {
    const initial = { ...createEmptyOperationsState(), parts: [part] };
    const replacement = [{ ...part, id: "part-b", sku: "FLT-B" }];
    const result = reduceOperationsState(initial, {
      type: "replace-collection",
      collection: "parts",
      records: replacement,
    });
    expect(result.parts).toEqual(replacement);
    expect(result.revision).toBe(1);
  });

  it("adjusts stock while enforcing physical invariants", () => {
    const initial = { ...createEmptyOperationsState(), balances: [balance] };
    const result = reduceOperationsState(initial, {
      type: "adjust-stock",
      partId: part.id,
      locationId: "main",
      onHandDelta: -3,
      reservedDelta: -1,
      onOrderDelta: -2,
    });
    expect(result.balances[0]).toMatchObject({
      onHand: 7,
      reserved: 1,
      onOrder: 3,
    });
    expect(() =>
      reduceOperationsState(initial, {
        type: "adjust-stock",
        partId: part.id,
        locationId: "main",
        onHandDelta: -9,
      }),
    ).toThrow(/invariants/);
  });

  it("rejects adjustment for an unknown balance", () => {
    expect(() =>
      reduceOperationsState(createEmptyOperationsState(), {
        type: "adjust-stock",
        partId: part.id,
        locationId: "main",
        onHandDelta: 1,
      }),
    ).toThrow(/not found/);
  });

  it("commits purchase order receipt as one state transition", () => {
    const order: PurchaseOrder = {
      id: "po-a",
      number: "PO-100",
      vendorId: "vendor-a",
      locationId: "main",
      state: "received",
      currency: "USD",
      freight: 0,
      taxRate: 0,
      lines: [
        {
          id: "line-a",
          partId: part.id,
          description: part.name,
          quantityOrdered: 5,
          quantityReceived: 5,
          unitCost: 17,
        },
      ],
    };
    const movement = {
      id: "move-a",
      partId: part.id,
      locationId: "main",
      occurredAt: "2026-01-01",
      kind: "receipt" as const,
      quantity: 5,
      purchaseOrderId: order.id,
      actor: "Parts Clerk",
    };
    const result = reduceOperationsState(createEmptyOperationsState(), {
      type: "receive-purchase-order",
      purchaseOrder: order,
      balances: [{ ...balance, onHand: 15, onOrder: 0 }],
      movements: [movement],
    });
    expect(result.purchaseOrders).toEqual([order]);
    expect(result.balances[0].onHand).toBe(15);
    expect(result.movements).toEqual([movement]);
  });

  it("prevents a committed import fingerprint from running twice", () => {
    const batch = {
      id: "batch-a",
      kind: "meters" as const,
      fileName: "meters.csv",
      importedAt: "2026-01-01",
      importedBy: "Fleet Manager",
      sourceRowCount: 1,
      acceptedRowCount: 1,
      rejectedRowCount: 0,
      duplicateRowCount: 0,
      status: "committed" as const,
      errors: [],
      fingerprint: "sha256:a",
    };
    const first = reduceOperationsState(createEmptyOperationsState(), {
      type: "commit-import",
      batch,
      meterReadings: [
        {
          id: "meter-a",
          vehicleId: "veh-a",
          recordedAt: "2026-01-01",
          odometerKm: 100,
          source: "import",
          confidence: "reported",
          importedBatchId: batch.id,
        },
      ],
    });
    expect(first.imports).toEqual([batch]);
    expect(first.meterReadings).toHaveLength(1);
    expect(() =>
      reduceOperationsState(first, {
        type: "commit-import",
        batch: { ...batch, id: "batch-b" },
      }),
    ).toThrow(/already committed/);
  });

  it("marks and dismisses notifications independently", () => {
    const notification = {
      id: "notice-a",
      createdAt: "2026-01-01",
      title: "Service due",
      message: "Unit requires service.",
      severity: "warning" as const,
    };
    const initial = {
      ...createEmptyOperationsState(),
      notifications: [notification],
    };
    const read = reduceOperationsState(initial, {
      type: "mark-notification-read",
      id: notification.id,
      at: "2026-01-02",
    });
    expect(read.notifications[0].readAt).toBe("2026-01-02");
    const dismissed = reduceOperationsState(read, {
      type: "dismiss-notification",
      id: notification.id,
      at: "2026-01-03",
    });
    expect(dismissed.notifications[0]).toMatchObject({
      readAt: "2026-01-02",
      dismissedAt: "2026-01-03",
    });
  });

  it("switches local active profiles", () => {
    const result = reduceOperationsState(createEmptyOperationsState(), {
      type: "set-active-profile",
      profileId: "profile-a",
    });
    expect(result.activeProfileId).toBe("profile-a");
  });
});

describe("operations provider persistence", () => {
  it("exposes typed upsert and remove helpers", () => {
    const { result } = renderHook(() => useOperations(), { wrapper });
    act(() => result.current.upsert("parts", part));
    expect(result.current.state.parts).toEqual([part]);
    act(() => result.current.remove("parts", part.id));
    expect(result.current.state.parts).toEqual([]);
  });

  it("persists revisions to local storage", async () => {
    const { result } = renderHook(() => useOperations(), { wrapper });
    act(() => result.current.upsert("parts", part));
    await Promise.resolve();
    const stored = JSON.parse(
      window.localStorage.getItem("fleetwise.operations.v1") ?? "{}",
    );
    expect(stored.parts).toEqual([part]);
    expect(stored.revision).toBe(1);
  });

  it("clears all operational collections", () => {
    const { result } = renderHook(() => useOperations(), { wrapper });
    act(() => result.current.upsert("parts", part));
    act(() => result.current.clearAll());
    expect(result.current.state.parts).toEqual([]);
    expect(result.current.state.schemaVersion).toBe(1);
  });
});
