import type {
  InventoryMovement,
  Part,
  PurchaseOrder,
  PurchaseOrderLine,
  StockBalance,
} from "../domain/operations";
import type { Id } from "../domain/types";

export interface Availability {
  partId: Id;
  locationId: Id;
  onHand: number;
  reserved: number;
  available: number;
  onOrder: number;
  belowReorderPoint: boolean;
  suggestedOrderQuantity: number;
}

export interface ReservationRequest {
  partId: Id;
  locationId: Id;
  workOrderId: Id;
  quantity: number;
}

export interface ReceiptRequest {
  purchaseOrderId: Id;
  lineId: Id;
  quantity: number;
  receivedAt: string;
  actor: string;
  unitCost?: number;
}

const requirePositive = (value: number, label: string) => {
  if (!Number.isFinite(value) || value <= 0)
    throw new Error(`${label} must be positive.`);
};

export function calculateAvailability(
  parts: Part[],
  balances: StockBalance[],
): Availability[] {
  return balances.map((balance) => {
    const part = parts.find((candidate) => candidate.id === balance.partId);
    if (!part) throw new Error(`Unknown part ${balance.partId}.`);
    const available = balance.onHand - balance.reserved;
    const projected = available + balance.onOrder;
    return {
      ...balance,
      available,
      belowReorderPoint: projected <= part.reorderPoint,
      suggestedOrderQuantity:
        projected <= part.reorderPoint
          ? Math.max(part.reorderQuantity, part.reorderPoint - projected)
          : 0,
    };
  });
}

export function reservePart(
  balance: StockBalance,
  request: ReservationRequest,
): StockBalance {
  requirePositive(request.quantity, "Reservation quantity");
  if (
    balance.partId !== request.partId ||
    balance.locationId !== request.locationId
  )
    throw new Error("Reservation does not match stock balance.");
  if (balance.onHand - balance.reserved < request.quantity)
    throw new Error("Insufficient available stock.");
  return { ...balance, reserved: balance.reserved + request.quantity };
}

export function releaseReservation(
  balance: StockBalance,
  quantity: number,
): StockBalance {
  requirePositive(quantity, "Release quantity");
  if (quantity > balance.reserved)
    throw new Error("Release exceeds reserved stock.");
  return { ...balance, reserved: balance.reserved - quantity };
}

export function issueReservedPart(
  balance: StockBalance,
  request: ReservationRequest,
  occurredAt: string,
  actor: string,
  createId: () => Id,
): { balance: StockBalance; movement: InventoryMovement } {
  requirePositive(request.quantity, "Issue quantity");
  if (balance.reserved < request.quantity)
    throw new Error("Issue exceeds reserved stock.");
  if (balance.onHand < request.quantity)
    throw new Error("Issue exceeds stock on hand.");
  return {
    balance: {
      ...balance,
      onHand: balance.onHand - request.quantity,
      reserved: balance.reserved - request.quantity,
    },
    movement: {
      id: createId(),
      partId: request.partId,
      locationId: request.locationId,
      occurredAt,
      kind: "issue",
      quantity: -request.quantity,
      workOrderId: request.workOrderId,
      actor,
    },
  };
}

export function returnPart(
  balance: StockBalance,
  partId: Id,
  locationId: Id,
  workOrderId: Id,
  quantity: number,
  occurredAt: string,
  actor: string,
  createId: () => Id,
): { balance: StockBalance; movement: InventoryMovement } {
  requirePositive(quantity, "Return quantity");
  if (balance.partId !== partId || balance.locationId !== locationId)
    throw new Error("Return does not match stock balance.");
  return {
    balance: { ...balance, onHand: balance.onHand + quantity },
    movement: {
      id: createId(),
      partId,
      locationId,
      occurredAt,
      kind: "return",
      quantity,
      workOrderId,
      actor,
    },
  };
}

export function weightedAverageCost(
  currentQuantity: number,
  currentAverageCost: number,
  receivedQuantity: number,
  receivedUnitCost: number,
) {
  if (
    [
      currentQuantity,
      currentAverageCost,
      receivedQuantity,
      receivedUnitCost,
    ].some((value) => !Number.isFinite(value) || value < 0)
  ) {
    throw new Error("Cost inputs must be non-negative.");
  }
  const resultingQuantity = currentQuantity + receivedQuantity;
  return resultingQuantity
    ? (currentQuantity * currentAverageCost +
        receivedQuantity * receivedUnitCost) /
        resultingQuantity
    : 0;
}

export function purchaseOrderSubtotal(order: PurchaseOrder) {
  return order.lines.reduce(
    (sum, line) => sum + line.quantityOrdered * line.unitCost,
    0,
  );
}

export function purchaseOrderTotal(order: PurchaseOrder) {
  return (
    Math.round(
      (purchaseOrderSubtotal(order) + order.freight) *
        (1 + order.taxRate) *
        100,
    ) / 100
  );
}

export function outstandingPurchaseOrderValue(order: PurchaseOrder) {
  return order.lines.reduce(
    (sum, line) =>
      sum +
      Math.max(0, line.quantityOrdered - line.quantityReceived) * line.unitCost,
    0,
  );
}

export function receivePurchaseOrderLine(
  order: PurchaseOrder,
  balance: StockBalance,
  request: ReceiptRequest,
  createId: () => Id,
): {
  order: PurchaseOrder;
  balance: StockBalance;
  movement: InventoryMovement;
} {
  if (!["submitted", "partially-received"].includes(order.state))
    throw new Error("Purchase order is not receivable.");
  if (order.id !== request.purchaseOrderId)
    throw new Error("Receipt references another purchase order.");
  requirePositive(request.quantity, "Receipt quantity");
  const line = order.lines.find((candidate) => candidate.id === request.lineId);
  if (!line) throw new Error("Purchase order line was not found.");
  const remaining = line.quantityOrdered - line.quantityReceived;
  if (request.quantity > remaining)
    throw new Error("Receipt quantity exceeds outstanding order quantity.");
  if (balance.partId !== line.partId || balance.locationId !== order.locationId)
    throw new Error("Receipt stock balance does not match order line.");
  const lines = order.lines.map((candidate): PurchaseOrderLine =>
    candidate.id === line.id
      ? {
          ...candidate,
          quantityReceived: candidate.quantityReceived + request.quantity,
        }
      : candidate,
  );
  const complete = lines.every(
    (candidate) => candidate.quantityReceived >= candidate.quantityOrdered,
  );
  const unitCost = request.unitCost ?? line.unitCost;
  return {
    order: {
      ...order,
      lines,
      state: complete ? "received" : "partially-received",
    },
    balance: {
      ...balance,
      onHand: balance.onHand + request.quantity,
      onOrder: Math.max(0, balance.onOrder - request.quantity),
    },
    movement: {
      id: createId(),
      partId: line.partId,
      locationId: order.locationId,
      occurredAt: request.receivedAt,
      kind: "receipt",
      quantity: request.quantity,
      unitCost,
      purchaseOrderId: order.id,
      actor: request.actor,
    },
  };
}

export function buildReorderDrafts(
  parts: Part[],
  balances: StockBalance[],
  vendorMinimums: Map<Id, number>,
  locationId: Id,
): Array<{
  vendorId: Id;
  lines: Array<{ partId: Id; quantity: number; estimatedUnitCost: number }>;
  estimatedTotal: number;
  meetsMinimum: boolean;
}> {
  const availability = calculateAvailability(
    parts,
    balances.filter((balance) => balance.locationId === locationId),
  );
  const grouped = new Map<
    Id,
    Array<{ partId: Id; quantity: number; estimatedUnitCost: number }>
  >();
  for (const item of availability.filter((entry) => entry.belowReorderPoint)) {
    const part = parts.find((candidate) => candidate.id === item.partId);
    if (!part?.preferredVendorId || !part.active) continue;
    const lines = grouped.get(part.preferredVendorId) ?? [];
    lines.push({
      partId: part.id,
      quantity: item.suggestedOrderQuantity,
      estimatedUnitCost: part.averageUnitCost,
    });
    grouped.set(part.preferredVendorId, lines);
  }
  return [...grouped].map(([vendorId, lines]) => {
    const estimatedTotal = lines.reduce(
      (sum, line) => sum + line.quantity * line.estimatedUnitCost,
      0,
    );
    return {
      vendorId,
      lines,
      estimatedTotal,
      meetsMinimum: estimatedTotal >= (vendorMinimums.get(vendorId) ?? 0),
    };
  });
}

export interface CycleCountLine {
  partId: Id;
  locationId: Id;
  expected: number;
  counted: number;
  unitCost: number;
}

export function applyCycleCount(
  balance: StockBalance,
  count: CycleCountLine,
  occurredAt: string,
  actor: string,
  createId: () => Id,
): {
  balance: StockBalance;
  movement?: InventoryMovement;
  varianceValue: number;
} {
  if (
    count.partId !== balance.partId ||
    count.locationId !== balance.locationId
  )
    throw new Error("Count line does not match balance.");
  if (!Number.isFinite(count.counted) || count.counted < 0)
    throw new Error("Counted quantity must be non-negative.");
  const variance = count.counted - balance.onHand;
  return {
    balance: { ...balance, onHand: count.counted, lastCountedAt: occurredAt },
    movement:
      variance === 0
        ? undefined
        : {
            id: createId(),
            partId: balance.partId,
            locationId: balance.locationId,
            occurredAt,
            kind: "adjustment",
            quantity: variance,
            unitCost: count.unitCost,
            reason: `Cycle count adjusted from ${balance.onHand} to ${count.counted}.`,
            actor,
          },
    varianceValue: variance * count.unitCost,
  };
}

export function movementLedgerBalance(
  opening: number,
  movements: InventoryMovement[],
) {
  return movements.reduce(
    (quantity, movement) => quantity + movement.quantity,
    opening,
  );
}

export function validatePart(part: Part): string[] {
  const errors: string[] = [];
  if (!part.sku.trim()) errors.push("SKU is required.");
  if (!part.name.trim()) errors.push("Part name is required.");
  if (part.averageUnitCost < 0)
    errors.push("Average unit cost cannot be negative.");
  if (part.reorderPoint < 0) errors.push("Reorder point cannot be negative.");
  if (part.reorderQuantity <= 0)
    errors.push("Reorder quantity must be positive.");
  return errors;
}
