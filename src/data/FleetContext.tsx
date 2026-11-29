import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createSeedState } from "./seed";
import type {
  AuditEvent,
  FleetState,
  Id,
  Reminder,
  Vehicle,
  WorkOrder,
} from "../domain/types";

const STORAGE_KEY = "fleetwise.state.v1";

type FleetAction =
  | { type: "save-vehicle"; vehicle: Vehicle }
  | { type: "save-work-order"; workOrder: WorkOrder }
  | { type: "set-work-order-status"; id: Id; status: WorkOrder["status"] }
  | { type: "toggle-reminder"; id: Id }
  | { type: "save-reminder"; reminder: Reminder }
  | { type: "update-settings"; settings: Partial<FleetState["settings"]> }
  | { type: "reset-demo" };

interface FleetContextValue {
  state: FleetState;
  dispatch: (action: FleetAction) => void;
  exportData: () => void;
  importData: (file: File) => Promise<void>;
  storageError?: string;
}

const FleetContext = createContext<FleetContextValue | undefined>(undefined);

const loadState = (): FleetState => {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return createSeedState();
    const parsed = JSON.parse(saved) as FleetState;
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.vehicles))
      return createSeedState();
    return parsed;
  } catch {
    return createSeedState();
  }
};

const audit = (
  action: AuditEvent["action"],
  entityType: string,
  entityId: string,
  summary: string,
): AuditEvent => ({
  id: crypto.randomUUID(),
  occurredAt: new Date().toISOString(),
  actor: "Fleet Manager",
  action,
  entityType,
  entityId,
  summary,
});

export function FleetProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FleetState>(loadState);
  const storageError = undefined;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error("FleetWise could not persist browser data.", error);
    }
  }, [state]);

  const dispatch = useCallback((action: FleetAction) => {
    if (action.type === "reset-demo") {
      setState(createSeedState());
      return;
    }
    setState((current) => {
      switch (action.type) {
        case "save-vehicle": {
          const exists = current.vehicles.some(
            (vehicle) => vehicle.id === action.vehicle.id,
          );
          return {
            ...current,
            vehicles: exists
              ? current.vehicles.map((vehicle) =>
                  vehicle.id === action.vehicle.id ? action.vehicle : vehicle,
                )
              : [action.vehicle, ...current.vehicles],
            audit: [
              audit(
                exists ? "update" : "create",
                "vehicle",
                action.vehicle.id,
                `${exists ? "Updated" : "Created"} vehicle ${action.vehicle.unitNumber}.`,
              ),
              ...current.audit,
            ],
          };
        }
        case "save-work-order": {
          const exists = current.workOrders.some(
            (order) => order.id === action.workOrder.id,
          );
          return {
            ...current,
            workOrders: exists
              ? current.workOrders.map((order) =>
                  order.id === action.workOrder.id ? action.workOrder : order,
                )
              : [action.workOrder, ...current.workOrders],
            audit: [
              audit(
                exists ? "update" : "create",
                "work-order",
                action.workOrder.id,
                `${exists ? "Updated" : "Created"} ${action.workOrder.number}.`,
              ),
              ...current.audit,
            ],
          };
        }
        case "set-work-order-status": {
          const selected = current.workOrders.find(
            (order) => order.id === action.id,
          );
          if (!selected || selected.status === action.status) return current;
          const completedAt =
            action.status === "completed"
              ? new Date().toISOString()
              : selected.completedAt;
          return {
            ...current,
            workOrders: current.workOrders.map((order) =>
              order.id === action.id
                ? { ...order, status: action.status, completedAt }
                : order,
            ),
            audit: [
              audit(
                "status-change",
                "work-order",
                action.id,
                `Changed ${selected.number} from ${selected.status} to ${action.status}.`,
              ),
              ...current.audit,
            ],
          };
        }
        case "toggle-reminder": {
          const selected = current.reminders.find(
            (reminder) => reminder.id === action.id,
          );
          if (!selected) return current;
          return {
            ...current,
            reminders: current.reminders.map((reminder) =>
              reminder.id === action.id
                ? { ...reminder, completed: !reminder.completed }
                : reminder,
            ),
            audit: [
              audit(
                "status-change",
                "reminder",
                action.id,
                `${selected.completed ? "Reopened" : "Completed"} reminder “${selected.title}”.`,
              ),
              ...current.audit,
            ],
          };
        }
        case "save-reminder":
          return {
            ...current,
            reminders: [action.reminder, ...current.reminders],
            audit: [
              audit(
                "create",
                "reminder",
                action.reminder.id,
                `Created reminder “${action.reminder.title}”.`,
              ),
              ...current.audit,
            ],
          };
        case "update-settings":
          return {
            ...current,
            settings: { ...current.settings, ...action.settings },
            audit: [
              audit(
                "update",
                "settings",
                "global",
                "Updated application settings.",
              ),
              ...current.audit,
            ],
          };
      }
    });
  }, []);

  const exportData = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `fleetwise-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, [state]);

  const importData = useCallback(async (file: File) => {
    const parsed = JSON.parse(await file.text()) as FleetState;
    if (
      parsed.schemaVersion !== 1 ||
      !Array.isArray(parsed.vehicles) ||
      !parsed.settings
    ) {
      throw new Error("This file is not a supported FleetWise backup.");
    }
    setState({
      ...parsed,
      audit: [
        audit(
          "import",
          "backup",
          "global",
          `Imported backup file ${file.name}.`,
        ),
        ...parsed.audit,
      ],
    });
  }, []);

  const value = useMemo(
    () => ({ state, dispatch, exportData, importData, storageError }),
    [dispatch, exportData, importData, state, storageError],
  );
  return (
    <FleetContext.Provider value={value}>{children}</FleetContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components -- provider and typed hook form one context boundary
export const useFleet = () => {
  const value = useContext(FleetContext);
  if (!value) throw new Error("useFleet must be used within FleetProvider");
  return value;
};
