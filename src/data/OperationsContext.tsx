import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import type {
  ApprovalRequest,
  AssetLifecycleEvent,
  BatteryAsset,
  BatteryTest,
  ComplianceDocument,
  CostLedgerEntry,
  DowntimeEvent,
  FuelTransaction,
  ImportBatch,
  InspectionTemplate,
  InventoryMovement,
  MeterReading,
  Part,
  PurchaseOrder,
  Recall,
  StockBalance,
  StockLocation,
  TelematicsDevice,
  TireAsset,
  TireReading,
  Warranty,
  WarrantyClaim,
} from "../domain/operations";
import type { Id, ISODate } from "../domain/types";
import type {
  Assignment,
  DriverIncident,
  DriverProfile,
  DriverTraining,
  LocalRole,
  VehiclePool,
  VehicleReservation,
} from "../services/assignmentService";
import type {
  ChargingSession,
  EvBatterySnapshot,
  FuelCard,
  TankDelivery,
  TankDispense,
  TankReading,
} from "../services/energyService";
import type {
  MaintenanceCompletion,
  MaintenancePlan,
  VehicleMeter,
} from "../services/maintenancePlanning";
import type {
  Technician,
  TechnicianBooking,
  WorkEstimate,
  WorkLog,
} from "../services/workManagement";

const STORAGE_KEY = "fleetwise.operations.v1";

export interface NotificationRule {
  id: Id;
  name: string;
  event:
    | "service-due"
    | "defect-escalated"
    | "document-expiring"
    | "approval-requested"
    | "stock-low"
    | "device-stale";
  channels: Array<"in-app" | "email">;
  audienceRoles: LocalRole[];
  leadTimeDays?: number;
  active: boolean;
}

export interface NotificationItem {
  id: Id;
  ruleId?: Id;
  createdAt: ISODate;
  title: string;
  message: string;
  severity: "info" | "warning" | "critical";
  entityType?: string;
  entityId?: Id;
  readAt?: ISODate;
  dismissedAt?: ISODate;
}

export interface CostCenter {
  id: Id;
  code: string;
  name: string;
  department: string;
  manager: string;
  active: boolean;
}

export interface Budget {
  id: Id;
  costCenterId: Id;
  fiscalYear: number;
  category: "fuel" | "maintenance" | "tires" | "compliance" | "capital";
  amount: number;
  committed: number;
  actual: number;
}

export interface SavedReport {
  id: Id;
  name: string;
  dataset:
    "work-orders" | "fuel" | "tco" | "downtime" | "inventory" | "compliance";
  dimensions: string[];
  measures: string[];
  filters: Array<{
    field: string;
    operator: "equals" | "contains" | "before" | "after" | "in";
    value: string;
  }>;
  sort?: { field: string; direction: "asc" | "desc" };
  createdBy: string;
  createdAt: ISODate;
  shared: boolean;
}

export interface LocalProfile {
  id: Id;
  displayName: string;
  initials: string;
  role: LocalRole;
  active: boolean;
  lastActiveAt?: ISODate;
}

export interface OperationsState {
  schemaVersion: 1;
  revision: number;
  lifecycleEvents: AssetLifecycleEvent[];
  meterReadings: MeterReading[];
  devices: TelematicsDevice[];
  imports: ImportBatch[];
  maintenancePlans: MaintenancePlan[];
  maintenanceCompletions: MaintenanceCompletion[];
  vehicleMeters: VehicleMeter[];
  inspectionTemplates: InspectionTemplate[];
  approvals: ApprovalRequest[];
  estimates: WorkEstimate[];
  technicians: Technician[];
  technicianBookings: TechnicianBooking[];
  workLogs: WorkLog[];
  parts: Part[];
  locations: StockLocation[];
  balances: StockBalance[];
  movements: InventoryMovement[];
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
  fuelCards: FuelCard[];
  fuelTransactions: FuelTransaction[];
  tankReadings: TankReading[];
  tankDeliveries: TankDelivery[];
  tankDispenses: TankDispense[];
  chargingSessions: ChargingSession[];
  evBatterySnapshots: EvBatterySnapshot[];
  drivers: DriverProfile[];
  training: DriverTraining[];
  incidents: DriverIncident[];
  pools: VehiclePool[];
  reservations: VehicleReservation[];
  assignments: Assignment[];
  costCenters: CostCenter[];
  budgets: Budget[];
  ledger: CostLedgerEntry[];
  notificationRules: NotificationRule[];
  notifications: NotificationItem[];
  savedReports: SavedReport[];
  profiles: LocalProfile[];
  activeProfileId?: Id;
}

const emptyState = (): OperationsState => ({
  schemaVersion: 1,
  revision: 0,
  lifecycleEvents: [],
  meterReadings: [],
  devices: [],
  imports: [],
  maintenancePlans: [],
  maintenanceCompletions: [],
  vehicleMeters: [],
  inspectionTemplates: [],
  approvals: [],
  estimates: [],
  technicians: [],
  technicianBookings: [],
  workLogs: [],
  parts: [],
  locations: [],
  balances: [],
  movements: [],
  purchaseOrders: [],
  tires: [],
  tireReadings: [],
  batteries: [],
  batteryTests: [],
  warranties: [],
  warrantyClaims: [],
  recalls: [],
  documents: [],
  downtime: [],
  fuelCards: [],
  fuelTransactions: [],
  tankReadings: [],
  tankDeliveries: [],
  tankDispenses: [],
  chargingSessions: [],
  evBatterySnapshots: [],
  drivers: [],
  training: [],
  incidents: [],
  pools: [],
  reservations: [],
  assignments: [],
  costCenters: [],
  budgets: [],
  ledger: [],
  notificationRules: [],
  notifications: [],
  savedReports: [],
  profiles: [],
});

const collections = [
  "lifecycleEvents",
  "meterReadings",
  "devices",
  "imports",
  "maintenancePlans",
  "maintenanceCompletions",
  "vehicleMeters",
  "inspectionTemplates",
  "approvals",
  "estimates",
  "technicians",
  "technicianBookings",
  "workLogs",
  "parts",
  "locations",
  "balances",
  "movements",
  "purchaseOrders",
  "tires",
  "tireReadings",
  "batteries",
  "batteryTests",
  "warranties",
  "warrantyClaims",
  "recalls",
  "documents",
  "downtime",
  "fuelCards",
  "fuelTransactions",
  "tankReadings",
  "tankDeliveries",
  "tankDispenses",
  "chargingSessions",
  "evBatterySnapshots",
  "drivers",
  "training",
  "incidents",
  "pools",
  "reservations",
  "assignments",
  "costCenters",
  "budgets",
  "ledger",
  "notificationRules",
  "notifications",
  "savedReports",
  "profiles",
] as const;

type CollectionName = (typeof collections)[number];
type CollectionValue<K extends CollectionName> =
  OperationsState[K] extends Array<infer T> ? T : never;

export type OperationsAction =
  | {
      type: "upsert";
      collection: CollectionName;
      record: CollectionValue<CollectionName>;
    }
  | { type: "remove"; collection: CollectionName; id: Id }
  | {
      type: "replace-collection";
      collection: CollectionName;
      records: CollectionValue<CollectionName>[];
    }
  | { type: "set-active-profile"; profileId?: Id }
  | { type: "mark-notification-read"; id: Id; at: ISODate }
  | { type: "dismiss-notification"; id: Id; at: ISODate }
  | {
      type: "adjust-stock";
      partId: Id;
      locationId: Id;
      onHandDelta: number;
      reservedDelta?: number;
      onOrderDelta?: number;
    }
  | {
      type: "receive-purchase-order";
      purchaseOrder: PurchaseOrder;
      balances: StockBalance[];
      movements: InventoryMovement[];
    }
  | {
      type: "commit-import";
      batch: ImportBatch;
      meterReadings?: MeterReading[];
      fuelTransactions?: FuelTransaction[];
    }
  | { type: "restore"; state: OperationsState }
  | { type: "reset" };

const hasId = (value: unknown): value is { id: Id } =>
  Boolean(
    value &&
    typeof value === "object" &&
    "id" in value &&
    typeof (value as { id?: unknown }).id === "string",
  );

function reducer(
  state: OperationsState,
  action: OperationsAction,
): OperationsState {
  if (action.type === "reset") return emptyState();
  if (action.type === "restore")
    return { ...action.state, revision: state.revision + 1 };
  if (action.type === "set-active-profile")
    return {
      ...state,
      revision: state.revision + 1,
      activeProfileId: action.profileId,
    };
  if (action.type === "mark-notification-read") {
    return {
      ...state,
      revision: state.revision + 1,
      notifications: state.notifications.map((item) =>
        item.id === action.id ? { ...item, readAt: action.at } : item,
      ),
    };
  }
  if (action.type === "dismiss-notification") {
    return {
      ...state,
      revision: state.revision + 1,
      notifications: state.notifications.map((item) =>
        item.id === action.id ? { ...item, dismissedAt: action.at } : item,
      ),
    };
  }
  if (action.type === "adjust-stock") {
    let matched = false;
    const balances = state.balances.map((balance) => {
      if (
        balance.partId !== action.partId ||
        balance.locationId !== action.locationId
      )
        return balance;
      matched = true;
      const onHand = balance.onHand + action.onHandDelta;
      const reserved = balance.reserved + (action.reservedDelta ?? 0);
      const onOrder = balance.onOrder + (action.onOrderDelta ?? 0);
      if (onHand < 0 || reserved < 0 || onOrder < 0 || reserved > onHand)
        throw new Error("Stock adjustment violates quantity invariants.");
      return { ...balance, onHand, reserved, onOrder };
    });
    if (!matched) throw new Error("Stock balance was not found.");
    return { ...state, revision: state.revision + 1, balances };
  }
  if (action.type === "receive-purchase-order") {
    const purchaseOrders = state.purchaseOrders.some(
      (order) => order.id === action.purchaseOrder.id,
    )
      ? state.purchaseOrders.map((order) =>
          order.id === action.purchaseOrder.id ? action.purchaseOrder : order,
        )
      : [...state.purchaseOrders, action.purchaseOrder];
    return {
      ...state,
      revision: state.revision + 1,
      purchaseOrders,
      balances: action.balances,
      movements: [...action.movements, ...state.movements],
    };
  }
  if (action.type === "commit-import") {
    if (
      state.imports.some(
        (batch) =>
          batch.fingerprint === action.batch.fingerprint &&
          batch.status === "committed",
      )
    )
      throw new Error("Import batch was already committed.");
    return {
      ...state,
      revision: state.revision + 1,
      imports: [action.batch, ...state.imports],
      meterReadings: [...(action.meterReadings ?? []), ...state.meterReadings],
      fuelTransactions: [
        ...(action.fuelTransactions ?? []),
        ...state.fuelTransactions,
      ],
    };
  }
  if (action.type === "replace-collection") {
    return {
      ...state,
      revision: state.revision + 1,
      [action.collection]: action.records,
    } as OperationsState;
  }
  if (action.type === "remove") {
    const current = state[action.collection] as unknown[];
    return {
      ...state,
      revision: state.revision + 1,
      [action.collection]: current.filter(
        (record) => !hasId(record) || record.id !== action.id,
      ),
    } as OperationsState;
  }
  const current = state[action.collection] as unknown[];
  const record = action.record;
  if (!hasId(record))
    throw new Error(`Records in ${action.collection} require an id.`);
  const exists = current.some(
    (candidate) => hasId(candidate) && candidate.id === record.id,
  );
  return {
    ...state,
    revision: state.revision + 1,
    [action.collection]: exists
      ? current.map((candidate) =>
          hasId(candidate) && candidate.id === record.id ? record : candidate,
        )
      : [action.record, ...current],
  } as OperationsState;
}

const parseStoredState = (raw: string | null): OperationsState => {
  if (!raw) return emptyState();
  try {
    const parsed = JSON.parse(raw) as Partial<OperationsState>;
    if (parsed.schemaVersion !== 1) return emptyState();
    const baseline = emptyState();
    for (const collection of collections) {
      if (!Array.isArray(parsed[collection])) return baseline;
    }
    return { ...baseline, ...parsed } as OperationsState;
  } catch {
    return emptyState();
  }
};

interface OperationsContextValue {
  state: OperationsState;
  dispatch: React.Dispatch<OperationsAction>;
  upsert: <K extends CollectionName>(
    collection: K,
    record: CollectionValue<K>,
  ) => void;
  remove: (collection: CollectionName, id: Id) => void;
  exportBackup: () => void;
  restoreBackup: (file: File) => Promise<void>;
  clearAll: () => void;
}

const OperationsContext = createContext<OperationsContextValue | undefined>(
  undefined,
);

export function OperationsProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    parseStoredState(window.localStorage.getItem(STORAGE_KEY)),
  );

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const upsert = useCallback(
    <K extends CollectionName>(collection: K, record: CollectionValue<K>) => {
      dispatch({
        type: "upsert",
        collection,
        record: record as CollectionValue<CollectionName>,
      });
    },
    [],
  );

  const remove = useCallback((collection: CollectionName, id: Id) => {
    dispatch({ type: "remove", collection, id });
  }, []);

  const exportBackup = useCallback(() => {
    const body = JSON.stringify(
      {
        format: "fleetwise-operations",
        version: 1,
        exportedAt: new Date().toISOString(),
        state,
      },
      null,
      2,
    );
    const url = URL.createObjectURL(
      new Blob([body], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `fleetwise-operations-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [state]);

  const restoreBackup = useCallback(async (file: File) => {
    const parsed = JSON.parse(await file.text()) as {
      format?: string;
      version?: number;
      state?: OperationsState;
    };
    if (
      parsed.format !== "fleetwise-operations" ||
      parsed.version !== 1 ||
      !parsed.state
    )
      throw new Error("Backup format is invalid.");
    const validated = parseStoredState(JSON.stringify(parsed.state));
    if (validated.schemaVersion !== 1)
      throw new Error("Backup schema is unsupported.");
    dispatch({ type: "restore", state: validated });
  }, []);

  const clearAll = useCallback(() => dispatch({ type: "reset" }), []);
  const value = useMemo(
    () => ({
      state,
      dispatch,
      upsert,
      remove,
      exportBackup,
      restoreBackup,
      clearAll,
    }),
    [state, upsert, remove, exportBackup, restoreBackup, clearAll],
  );
  return (
    <OperationsContext.Provider value={value}>
      {children}
    </OperationsContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components -- provider and typed hook share one persistence boundary
export function useOperations() {
  const context = useContext(OperationsContext);
  if (!context)
    throw new Error("useOperations must be used within OperationsProvider.");
  return context;
}

// oxlint-disable-next-line react/only-export-components -- exported for reducer contract tests
export const createEmptyOperationsState = emptyState;
// oxlint-disable-next-line react/only-export-components -- exported for reducer contract tests
export const reduceOperationsState = reducer;
