import type { Id, ISODate, Priority, VehicleStatus } from "./types";

export type LifecycleStage =
  "ordered" | "in-service" | "restricted" | "stored" | "disposed";
export type MeterSource =
  "manual" | "fuel" | "inspection" | "work-order" | "telematics" | "import";
export type ApprovalState =
  "not-required" | "pending" | "approved" | "rejected" | "expired";
export type PurchaseOrderState =
  "draft" | "submitted" | "partially-received" | "received" | "cancelled";
export type DocumentStatus = "valid" | "due-soon" | "expired" | "missing";
export type InventoryMovementKind =
  "receipt" | "issue" | "return" | "adjustment" | "transfer";

export interface MoneyValue {
  amount: number;
  currency: "USD" | "CAD" | "EUR" | "GBP";
}

export interface AssetLifecycleEvent {
  id: Id;
  vehicleId: Id;
  occurredAt: ISODate;
  stage: LifecycleStage;
  previousStage?: LifecycleStage;
  status: VehicleStatus;
  reason: string;
  odometerKm: number;
  bookValue?: number;
  saleProceeds?: number;
  actor: string;
  note?: string;
}

export interface MeterReading {
  id: Id;
  vehicleId: Id;
  recordedAt: ISODate;
  odometerKm: number;
  engineHours?: number;
  source: MeterSource;
  sourceReference?: string;
  confidence: "verified" | "reported" | "estimated";
  coordinates?: { latitude: number; longitude: number };
  importedBatchId?: Id;
  supersedesReadingId?: Id;
}

export interface TelematicsDevice {
  id: Id;
  vehicleId: Id;
  provider: string;
  serialNumber: string;
  installedAt: ISODate;
  lastSeenAt?: ISODate;
  status: "active" | "offline" | "removed";
  odometerOffsetKm: number;
  engineHoursOffset: number;
}

export interface ImportBatch {
  id: Id;
  kind: "meters" | "fuel" | "assets" | "parts" | "vendors";
  fileName: string;
  importedAt: ISODate;
  importedBy: string;
  sourceRowCount: number;
  acceptedRowCount: number;
  rejectedRowCount: number;
  duplicateRowCount: number;
  status: "validated" | "committed" | "rolled-back";
  errors: ImportRowError[];
  fingerprint: string;
}

export interface ImportRowError {
  row: number;
  field?: string;
  code:
    | "required"
    | "invalid"
    | "unknown-reference"
    | "duplicate"
    | "regression"
    | "outlier";
  message: string;
  rawValue?: string;
}

export interface InspectionTemplate {
  id: Id;
  name: string;
  description: string;
  vehicleTypes: Array<"van" | "truck" | "car" | "specialty">;
  jurisdiction?: string;
  version: number;
  effectiveAt: ISODate;
  retiredAt?: ISODate;
  sections: InspectionTemplateSection[];
}

export interface InspectionTemplateSection {
  id: Id;
  name: string;
  order: number;
  items: InspectionTemplateItem[];
}

export interface InspectionTemplateItem {
  id: Id;
  prompt: string;
  guidance?: string;
  responseType: "pass-fail" | "numeric" | "text" | "choice";
  required: boolean;
  safetyCritical: boolean;
  defectPriorityOnFailure: Priority;
  minimum?: number;
  maximum?: number;
  unit?: string;
  options?: string[];
}

export interface ApprovalRequest {
  id: Id;
  workOrderId: Id;
  state: ApprovalState;
  requestedAt: ISODate;
  requestedBy: string;
  thresholdAmount: number;
  estimatedAmount: number;
  approverRole: string;
  decidedAt?: ISODate;
  decidedBy?: string;
  reason?: string;
  expiresAt?: ISODate;
}

export interface Part {
  id: Id;
  sku: string;
  name: string;
  description: string;
  manufacturer?: string;
  manufacturerPartNumber?: string;
  category: string;
  unitOfMeasure: "each" | "liter" | "meter" | "kit";
  averageUnitCost: number;
  standardUnitCost?: number;
  taxable: boolean;
  active: boolean;
  compatibleVehicleIds: Id[];
  reorderPoint: number;
  reorderQuantity: number;
  preferredVendorId?: Id;
}

export interface StockLocation {
  id: Id;
  name: string;
  code: string;
  address?: string;
  active: boolean;
}

export interface StockBalance {
  partId: Id;
  locationId: Id;
  onHand: number;
  reserved: number;
  onOrder: number;
  lastCountedAt?: ISODate;
}

export interface InventoryMovement {
  id: Id;
  partId: Id;
  locationId: Id;
  occurredAt: ISODate;
  kind: InventoryMovementKind;
  quantity: number;
  unitCost?: number;
  workOrderId?: Id;
  purchaseOrderId?: Id;
  reason?: string;
  actor: string;
}

export interface PurchaseOrder {
  id: Id;
  number: string;
  vendorId: Id;
  locationId: Id;
  state: PurchaseOrderState;
  orderedAt?: ISODate;
  expectedAt?: ISODate;
  submittedBy?: string;
  approvedBy?: string;
  currency: MoneyValue["currency"];
  freight: number;
  taxRate: number;
  notes?: string;
  lines: PurchaseOrderLine[];
}

export interface PurchaseOrderLine {
  id: Id;
  partId: Id;
  description: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  workOrderId?: Id;
}

export interface TireAsset {
  id: Id;
  serialNumber: string;
  brand: string;
  model: string;
  size: string;
  type: "all-season" | "winter" | "summer" | "steer" | "drive" | "trailer";
  purchasedAt: ISODate;
  purchaseCost: number;
  initialTreadDepthMm: number;
  currentTreadDepthMm: number;
  status: "in-stock" | "mounted" | "repair" | "retired";
  vehicleId?: Id;
  position?: string;
  mountedAt?: ISODate;
  mountedOdometerKm?: number;
  retiredAt?: ISODate;
  retirementReason?: string;
}

export interface TireReading {
  id: Id;
  tireId: Id;
  vehicleId: Id;
  recordedAt: ISODate;
  odometerKm: number;
  treadDepthMm: number;
  pressureKpa?: number;
  position: string;
  inspectionId?: Id;
}

export interface BatteryAsset {
  id: Id;
  serialNumber: string;
  brand: string;
  model: string;
  chemistry: "lead-acid" | "agm" | "lithium-ion";
  capacityAh?: number;
  coldCrankingAmps?: number;
  purchasedAt: ISODate;
  purchaseCost: number;
  warrantyMonths: number;
  vehicleId?: Id;
  installedAt?: ISODate;
  installedOdometerKm?: number;
  status: "in-stock" | "installed" | "charging" | "retired";
}

export interface BatteryTest {
  id: Id;
  batteryId: Id;
  testedAt: ISODate;
  voltage: number;
  measuredColdCrankingAmps?: number;
  stateOfHealthPercent: number;
  result: "good" | "recharge" | "replace";
  tester: string;
}

export interface Warranty {
  id: Id;
  provider: string;
  name: string;
  vehicleId?: Id;
  partId?: Id;
  tireId?: Id;
  batteryId?: Id;
  startsAt: ISODate;
  endsAt?: ISODate;
  distanceLimitKm?: number;
  startingOdometerKm?: number;
  terms: string;
  claimPhone?: string;
  claimEmail?: string;
  status: "active" | "expired" | "voided";
}

export interface WarrantyClaim {
  id: Id;
  warrantyId: Id;
  workOrderId?: Id;
  openedAt: ISODate;
  claimedAmount: number;
  approvedAmount?: number;
  state:
    | "draft"
    | "submitted"
    | "approved"
    | "partially-approved"
    | "denied"
    | "paid";
  externalReference?: string;
  note?: string;
}

export interface Recall {
  id: Id;
  campaignNumber: string;
  manufacturer: string;
  title: string;
  description: string;
  publishedAt: ISODate;
  severity: "advisory" | "safety" | "stop-drive";
  affectedVehicleIds: Id[];
  completedVehicleIds: Id[];
  remedy: string;
  deadline?: ISODate;
  sourceUrl?: string;
}

export interface ComplianceDocument {
  id: Id;
  vehicleId?: Id;
  kind:
    | "registration"
    | "insurance"
    | "inspection-certificate"
    | "permit"
    | "emissions"
    | "lease"
    | "other";
  name: string;
  documentNumber?: string;
  issuer?: string;
  issuedAt?: ISODate;
  expiresAt?: ISODate;
  reminderDays: number[];
  fileName?: string;
  fileSizeBytes?: number;
  checksum?: string;
  status: DocumentStatus;
  note?: string;
}

export interface DowntimeEvent {
  id: Id;
  vehicleId: Id;
  startedAt: ISODate;
  endedAt?: ISODate;
  category:
    | "scheduled-maintenance"
    | "unscheduled-repair"
    | "accident"
    | "compliance"
    | "parts-delay"
    | "other";
  workOrderId?: Id;
  reason: string;
  planned: boolean;
  operatingHoursLost?: number;
}

export interface FuelTransaction {
  id: Id;
  cardNumberMasked: string;
  vehicleId?: Id;
  driverReference?: string;
  occurredAt: ISODate;
  merchant: string;
  product: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  odometerKm?: number;
  authorizationCode?: string;
  externalReference: string;
  reconciliationState: "unmatched" | "matched" | "exception" | "ignored";
  matchedFuelLogId?: Id;
  exceptions: FuelException[];
}

export interface FuelException {
  code:
    | "duplicate"
    | "volume"
    | "product"
    | "time"
    | "location"
    | "odometer"
    | "cost"
    | "unknown-card";
  severity: Priority;
  message: string;
  observedValue?: number | string;
  expectedValue?: number | string;
}

export interface CostLedgerEntry {
  id: Id;
  vehicleId?: Id;
  occurredAt: ISODate;
  category:
    | "acquisition"
    | "depreciation"
    | "fuel"
    | "maintenance"
    | "insurance"
    | "registration"
    | "lease"
    | "tax"
    | "disposal";
  amount: number;
  currency: MoneyValue["currency"];
  sourceType: string;
  sourceId: Id;
  vendorId?: Id;
  description: string;
}

export interface VehicleTco {
  vehicleId: Id;
  from: ISODate;
  to: ISODate;
  distanceKm: number;
  acquisition: number;
  depreciation: number;
  fuel: number;
  maintenance: number;
  compliance: number;
  other: number;
  disposalCredit: number;
  total: number;
  costPerKm?: number;
}

export interface OperationalState {
  lifecycleEvents: AssetLifecycleEvent[];
  meterReadings: MeterReading[];
  telematicsDevices: TelematicsDevice[];
  importBatches: ImportBatch[];
  inspectionTemplates: InspectionTemplate[];
  approvals: ApprovalRequest[];
  parts: Part[];
  stockLocations: StockLocation[];
  stockBalances: StockBalance[];
  inventoryMovements: InventoryMovement[];
  purchaseOrders: PurchaseOrder[];
  tires: TireAsset[];
  tireReadings: TireReading[];
  batteries: BatteryAsset[];
  batteryTests: BatteryTest[];
  warranties: Warranty[];
  warrantyClaims: WarrantyClaim[];
  recalls: Recall[];
  documents: ComplianceDocument[];
  downtime: DowntimeEvent[];
  fuelTransactions: FuelTransaction[];
  costLedger: CostLedgerEntry[];
}
