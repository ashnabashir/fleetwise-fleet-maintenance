import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CircleHelp,
  ClipboardList,
  Gauge,
  Plus,
  Search,
  Settings2,
  Wrench,
  X,
} from "lucide-react";
import { useFleet } from "../data/FleetContext";
import { useOperations } from "../data/OperationsContext";
import type { Priority } from "../domain/types";
import { money, nextWorkOrderNumber, vehicleDisplayName } from "../domain/rules";
import {
  bundleForecasts,
  completionFromWorkOrder,
  forecastFleetMaintenance,
  validateMaintenancePlan,
  workOrderFromPlanBundle,
  type MaintenancePlan,
  type PlanForecast,
  type PlanStatus,
  type TriggerMode,
} from "../services/maintenancePlanning";
import "./MaintenancePlansPage.css";

type StatusFilter = PlanStatus | "all";

interface PlanDraft {
  name: string;
  description: string;
  vehicleIds: string[];
  triggerMode: TriggerMode;
  intervalDays: string;
  intervalKm: string;
  intervalEngineHours: string;
  warningDays: string;
  warningKm: string;
  warningEngineHours: string;
  estimatedLaborHours: string;
  estimatedPartsCost: string;
  priority: Priority;
  checklist: string;
}

const emptyDraft = (): PlanDraft => ({
  name: "",
  description: "",
  vehicleIds: [],
  triggerMode: "any",
  intervalDays: "",
  intervalKm: "",
  intervalEngineHours: "",
  warningDays: "30",
  warningKm: "1500",
  warningEngineHours: "50",
  estimatedLaborHours: "0",
  estimatedPartsCost: "0",
  priority: "medium",
  checklist: "",
});

const optionalNumber = (value: string) =>
  value.trim() === "" ? undefined : Number(value);

const draftForPlan = (plan: MaintenancePlan): PlanDraft => ({
  name: plan.name,
  description: plan.description,
  vehicleIds: [...plan.vehicleIds],
  triggerMode: plan.triggerMode,
  intervalDays: plan.intervalDays?.toString() ?? "",
  intervalKm: plan.intervalKm?.toString() ?? "",
  intervalEngineHours: plan.intervalEngineHours?.toString() ?? "",
  warningDays: plan.warningDays?.toString() ?? "",
  warningKm: plan.warningKm?.toString() ?? "",
  warningEngineHours: plan.warningEngineHours?.toString() ?? "",
  estimatedLaborHours: String(plan.estimatedLaborHours),
  estimatedPartsCost: String(plan.estimatedPartsCost),
  priority: plan.priority,
  checklist: plan.checklist.join("\n"),
});

const planFromDraft = (draft: PlanDraft, id: string): MaintenancePlan => ({
  id,
  name: draft.name.trim(),
  description: draft.description.trim(),
  vehicleIds: [...new Set(draft.vehicleIds)],
  triggerMode: draft.triggerMode,
  intervalDays: optionalNumber(draft.intervalDays),
  intervalKm: optionalNumber(draft.intervalKm),
  intervalEngineHours: optionalNumber(draft.intervalEngineHours),
  warningDays: optionalNumber(draft.warningDays),
  warningKm: optionalNumber(draft.warningKm),
  warningEngineHours: optionalNumber(draft.warningEngineHours),
  estimatedLaborHours: Number(draft.estimatedLaborHours),
  estimatedPartsCost: Number(draft.estimatedPartsCost),
  priority: draft.priority,
  active: true,
  checklist: draft.checklist
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean),
});

const statusLabel: Record<PlanStatus, string> = {
  current: "Current",
  "due-soon": "Due soon",
  overdue: "Overdue",
  unknown: "Needs meter",
};

const statusClass: Record<PlanStatus, string> = {
  current: "plan-status-current",
  "due-soon": "plan-status-soon",
  overdue: "plan-status-overdue",
  unknown: "plan-status-unknown",
};

function remainingLabel(forecast: PlanForecast) {
  if (!forecast.dimensions.length) return "No usable meter";
  const driving = [...forecast.dimensions].sort((a, b) => {
    const rank = { overdue: 0, "due-soon": 1, current: 2, unknown: 3 };
    return rank[a.status] - rank[b.status] || a.remaining - b.remaining;
  })[0];
  if (driving.kind === "time")
    return driving.remaining < 0
      ? `${Math.abs(driving.remaining)} days overdue`
      : `${driving.remaining} days`;
  const unit = driving.kind === "distance" ? "km" : "engine hours";
  const remaining = Math.round(driving.remaining).toLocaleString();
  return driving.remaining < 0
    ? `${Math.abs(driving.remaining).toLocaleString()} ${unit} overdue`
    : `${remaining} ${unit}`;
}

function PlanForm({
  draft,
  vehicles,
  errors,
  onChange,
  onSubmit,
  onClose,
}: {
  draft: PlanDraft;
  vehicles: ReturnType<typeof useFleet>["state"]["vehicles"];
  errors: string[];
  onChange: (draft: PlanDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const update = <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) =>
    onChange({ ...draft, [key]: value });
  const toggleVehicle = (vehicleId: string) =>
    update(
      "vehicleIds",
      draft.vehicleIds.includes(vehicleId)
        ? draft.vehicleIds.filter((id) => id !== vehicleId)
        : [...draft.vehicleIds, vehicleId],
    );

  return (
    <div className="plan-modal-backdrop" role="presentation">
      <section
        className="plan-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-form-title"
      >
        <header className="plan-modal-heading">
          <div>
            <h2 id="plan-form-title">
              {draft.name ? "Edit maintenance plan" : "Create maintenance plan"}
            </h2>
            <p>Define meter triggers, eligible vehicles and shop estimates.</p>
          </div>
          <button
            type="button"
            className="plan-icon-button"
            aria-label="Close maintenance plan form"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <form className="plan-form" onSubmit={onSubmit}>
          <div className="plan-form-grid">
            <label>
              Plan name
              <input
                autoFocus
                value={draft.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="e.g. Annual safety inspection"
                aria-required="true"
              />
            </label>
            <label>
              Priority
              <select
                value={draft.priority}
                onChange={(event) =>
                  update("priority", event.target.value as Priority)
                }
              >
                {(["low", "medium", "high", "critical"] as const).map(
                  (priority) => (
                    <option key={priority} value={priority}>
                      {priority[0].toUpperCase() + priority.slice(1)}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="plan-form-wide">
              Description
              <textarea
                rows={2}
                value={draft.description}
                onChange={(event) => update("description", event.target.value)}
                placeholder="What work should the technician perform?"
              />
            </label>
            <fieldset className="plan-form-wide plan-trigger-fields">
              <legend>Service intervals</legend>
              <p>
                At least one interval is required. Unselected triggers are not
                used for this plan.
              </p>
              <div className="plan-form-grid">
                <label>
                  Every days
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={draft.intervalDays}
                    onChange={(event) =>
                      update("intervalDays", event.target.value)
                    }
                    placeholder="e.g. 180"
                  />
                </label>
                <label>
                  Every kilometers
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={draft.intervalKm}
                    onChange={(event) => update("intervalKm", event.target.value)}
                    placeholder="e.g. 10000"
                  />
                </label>
                <label>
                  Every engine hours
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={draft.intervalEngineHours}
                    onChange={(event) =>
                      update("intervalEngineHours", event.target.value)
                    }
                    placeholder="e.g. 500"
                  />
                </label>
                <label>
                  Trigger behavior
                  <select
                    value={draft.triggerMode}
                    onChange={(event) =>
                      update("triggerMode", event.target.value as TriggerMode)
                    }
                  >
                    <option value="any">Whichever occurs first</option>
                    <option value="all">Require all intervals</option>
                  </select>
                </label>
              </div>
            </fieldset>
            <fieldset className="plan-form-wide plan-trigger-fields">
              <legend>Warning thresholds</legend>
              <p>Show a due-soon warning when a trigger enters this window.</p>
              <div className="plan-form-grid">
                <label>
                  Days before due
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draft.warningDays}
                    onChange={(event) =>
                      update("warningDays", event.target.value)
                    }
                  />
                </label>
                <label>
                  Kilometers before due
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draft.warningKm}
                    onChange={(event) => update("warningKm", event.target.value)}
                  />
                </label>
                <label>
                  Engine hours before due
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={draft.warningEngineHours}
                    onChange={(event) =>
                      update("warningEngineHours", event.target.value)
                    }
                  />
                </label>
              </div>
            </fieldset>
            <fieldset className="plan-form-wide plan-vehicle-picker">
              <legend>Assigned vehicles</legend>
              <p>Select every vehicle covered by this policy.</p>
              <div className="plan-vehicle-options">
                {vehicles
                  .filter((vehicle) => vehicle.status !== "retired")
                  .map((vehicle) => (
                  <label key={vehicle.id}>
                    <input
                      type="checkbox"
                      checked={draft.vehicleIds.includes(vehicle.id)}
                      onChange={() => toggleVehicle(vehicle.id)}
                    />
                    <span>{vehicleDisplayName(vehicle)}</span>
                  </label>
                  ))}
              </div>
            </fieldset>
            <label>
              Estimated labor hours
              <input
                type="number"
                min="0"
                step="0.1"
                value={draft.estimatedLaborHours}
                onChange={(event) =>
                  update("estimatedLaborHours", event.target.value)
                }
              />
            </label>
            <label>
              Estimated parts cost
              <input
                type="number"
                min="0"
                step="0.01"
                value={draft.estimatedPartsCost}
                onChange={(event) =>
                  update("estimatedPartsCost", event.target.value)
                }
              />
            </label>
            <label className="plan-form-wide">
              Technician checklist
              <textarea
                rows={4}
                value={draft.checklist}
                onChange={(event) => update("checklist", event.target.value)}
                placeholder={"Inspect fluid levels\nCheck brakes and tires"}
              />
              <small>Enter one checklist task per line.</small>
            </label>
          </div>
          {errors.length > 0 && (
            <div className="plan-form-errors" role="alert">
              <strong>Review these items before saving</strong>
              <ul>
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}
          <footer className="plan-form-actions">
            <button type="button" className="plan-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="plan-button plan-button-primary">
              Save plan
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function ForecastRow({
  forecast,
  activeOrderNumber,
  completionOrder,
  onEdit,
  onRecordCompletion,
  onPause,
}: {
  forecast: PlanForecast;
  activeOrderNumber?: string;
  completionOrder?: string;
  onEdit: () => void;
  onRecordCompletion: () => void;
  onPause: () => void;
}) {
  return (
    <tr>
      <td>
        <strong>{forecast.plan.name}</strong>
        <span className="plan-table-subtitle">{forecast.plan.description}</span>
      </td>
      <td>
        <strong>{forecast.vehicle.unitNumber}</strong>
        <span className="plan-table-subtitle">
          {forecast.vehicle.year} {forecast.vehicle.make}{" "}
          {forecast.vehicle.model}
        </span>
      </td>
      <td>
        <span className={`plan-status ${statusClass[forecast.status]}`}>
          {forecast.status === "overdue" && <AlertTriangle size={14} />}
          {statusLabel[forecast.status]}
        </span>
      </td>
      <td>{remainingLabel(forecast)}</td>
      <td>
        <span>{forecast.plan.triggerMode === "any" ? "First" : "All"}</span>
        <span className="plan-table-subtitle">
          {forecast.plan.intervalDays
            ? `${forecast.plan.intervalDays}d`
            : ""}
          {forecast.plan.intervalKm
            ? ` ${forecast.plan.intervalKm.toLocaleString()}km`
            : ""}
          {forecast.plan.intervalEngineHours
            ? ` ${forecast.plan.intervalEngineHours}h`
            : ""}
        </span>
      </td>
      <td>
        <span>{forecast.plan.priority}</span>
        <span className="plan-table-subtitle">
          {forecast.plan.estimatedLaborHours}h ·{" "}
          {money(forecast.plan.estimatedPartsCost)}
        </span>
      </td>
      <td className="plan-row-actions">
        {completionOrder ? (
          <button
            className="plan-button plan-button-small"
            onClick={onRecordCompletion}
            title={`Record completion from ${completionOrder}`}
          >
            <Check size={14} /> Record completion
          </button>
        ) : activeOrderNumber ? (
          <span className="plan-linked-order">{activeOrderNumber}</span>
        ) : (
          <span className="plan-no-order">Not scheduled</span>
        )}
        <button className="plan-link-button" onClick={onEdit}>
          Edit
        </button>
        <button className="plan-link-button" onClick={onPause}>
          Pause
        </button>
      </td>
    </tr>
  );
}

export function MaintenancePlansPage() {
  const fleet = useFleet();
  const operations = useOperations();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MaintenancePlan>();
  const [draft, setDraft] = useState<PlanDraft>();
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  const forecasts = useMemo(
    () =>
      forecastFleetMaintenance(
        operations.state.maintenancePlans,
        fleet.state.vehicles,
        operations.state.maintenanceCompletions,
        operations.state.vehicleMeters,
      ),
    [
      fleet.state.vehicles,
      operations.state.maintenanceCompletions,
      operations.state.maintenancePlans,
      operations.state.vehicleMeters,
    ],
  );

  const nonCancelledOrders = useMemo(
    () => fleet.state.workOrders.filter((order) => order.status !== "cancelled"),
    [fleet.state.workOrders],
  );

  const scheduledPlanIds = useMemo(
    () =>
      new Set(
        nonCancelledOrders.flatMap((order) =>
          order.scheduleIds.filter(
            (planId) =>
              order.status !== "completed" ||
              !operations.state.maintenanceCompletions.some(
                (completion) =>
                  completion.planId === planId &&
                  completion.workOrderId === order.id,
              ),
          ),
        ),
      ),
    [nonCancelledOrders, operations.state.maintenanceCompletions],
  );

  const filteredForecasts = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase();
    return forecasts.filter((forecast) => {
      if (filter !== "all" && forecast.status !== filter) return false;
      if (!normalized) return true;
      return [
        forecast.plan.name,
        forecast.plan.description,
        forecast.vehicle.unitNumber,
        forecast.vehicle.make,
        forecast.vehicle.model,
      ].some((value) => value.toLocaleLowerCase().includes(normalized));
    });
  }, [filter, forecasts, search]);

  const summary = useMemo(
    () => ({
      activePlans: operations.state.maintenancePlans.filter((plan) => plan.active)
        .length,
      dueSoon: forecasts.filter((forecast) => forecast.status === "due-soon")
        .length,
      overdue: forecasts.filter((forecast) => forecast.status === "overdue")
        .length,
      unknown: forecasts.filter((forecast) => forecast.status === "unknown")
        .length,
    }),
    [forecasts, operations.state.maintenancePlans],
  );

  const activeOrderFor = (planId: string, vehicleId: string) =>
    nonCancelledOrders.find(
      (order) =>
        order.vehicleId === vehicleId &&
        order.scheduleIds.includes(planId) &&
        order.status !== "completed",
    );

  const completionCandidateFor = (planId: string, vehicleId: string) =>
    nonCancelledOrders
      .filter(
        (order) =>
          order.vehicleId === vehicleId &&
          order.scheduleIds.includes(planId) &&
          order.status === "completed" &&
          !operations.state.maintenanceCompletions.some(
            (completion) =>
              completion.planId === planId &&
              completion.workOrderId === order.id,
          ),
      )
      .sort((a, b) =>
        (b.completedAt ?? "").localeCompare(a.completedAt ?? ""),
      )[0];

  const openNewPlan = () => {
    setEditingPlan(undefined);
    setDraft(emptyDraft());
    setFormErrors([]);
    setNotice("");
  };

  const openEditPlan = (plan: MaintenancePlan) => {
    setEditingPlan(plan);
    setDraft(draftForPlan(plan));
    setFormErrors([]);
    setNotice("");
  };

  const closeForm = () => {
    setDraft(undefined);
    setEditingPlan(undefined);
    setFormErrors([]);
  };

  const savePlan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const candidate = planFromDraft(
      draft,
      editingPlan?.id ?? crypto.randomUUID(),
    );
    const errors = validateMaintenancePlan(candidate);
    if (
      [candidate.intervalDays, candidate.intervalKm, candidate.intervalEngineHours].some(
        (value) => value !== undefined && !Number.isFinite(value),
      )
    )
      errors.push("Intervals must be valid numbers.");
    if (
      [
        candidate.warningDays,
        candidate.warningKm,
        candidate.warningEngineHours,
        candidate.estimatedLaborHours,
        candidate.estimatedPartsCost,
      ].some((value) => value !== undefined && !Number.isFinite(value))
    )
      errors.push("Warnings and estimates must be valid numbers.");
    if (errors.length) {
      setFormErrors(errors);
      return;
    }
    operations.upsert("maintenancePlans", {
      ...candidate,
      active: editingPlan?.active ?? true,
    });
    setNotice(`${candidate.name} ${editingPlan ? "updated" : "created"}.`);
    closeForm();
  };

  const togglePlan = (plan: MaintenancePlan) => {
    operations.upsert("maintenancePlans", {
      ...plan,
      active: !plan.active,
    });
    setNotice(
      `${plan.name} ${plan.active ? "paused" : "activated"}.`,
    );
  };

  const createDueWorkOrders = () => {
    const actionable = forecasts.filter(
      (forecast) =>
        ["overdue", "due-soon"].includes(forecast.status) &&
        !scheduledPlanIds.has(forecast.plan.id),
    );
    const bundles = bundleForecasts(actionable);
    if (!bundles.length) {
      setNotice("No unscheduled due maintenance plans need a work order.");
      return;
    }
    let orderNumber = nextWorkOrderNumber(fleet.state.workOrders);
    const generated = bundles.map((bundle, index) => {
      const currentNumber = index === 0 ? orderNumber : nextSequence(orderNumber);
      orderNumber = currentNumber;
      const vehicle = fleet.state.vehicles.find(
        (item) => item.id === bundle.vehicleId,
      );
      return workOrderFromPlanBundle(
        bundle,
        currentNumber,
        new Date().toISOString(),
        vehicle?.odometerKm ?? 0,
      );
    });
    generated.forEach((workOrder) =>
      fleet.dispatch({ type: "save-work-order", workOrder }),
    );
    setNotice(
      `${generated.length} bundled work order${generated.length === 1 ? "" : "s"} created.`,
    );
  };

  const recordCompletion = (forecast: PlanForecast, workOrderId: string) => {
    const workOrder = fleet.state.workOrders.find(
      (item) => item.id === workOrderId,
    );
    if (!workOrder) return;
    const meterAtCompletion = operations.state.vehicleMeters
      .filter(
        (meter) =>
          meter.vehicleId === forecast.vehicle.id &&
          meter.at <= (workOrder.completedAt ?? ""),
      )
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    try {
      operations.upsert(
        "maintenanceCompletions",
        completionFromWorkOrder(
          forecast.plan,
          workOrder,
          meterAtCompletion?.engineHours,
        ),
      );
      setNotice(`Completion recorded for ${forecast.plan.name}.`);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Completion could not be recorded.",
      );
    }
  };

  const inactivePlans = operations.state.maintenancePlans.filter(
    (plan) => !plan.active,
  );
  const actionableCount = forecasts.filter(
    (forecast) =>
      ["overdue", "due-soon"].includes(forecast.status) &&
      !scheduledPlanIds.has(forecast.plan.id),
  ).length;

  return (
    <main className="maintenance-plans-page">
      <div className="plan-page-heading">
        <div>
          <span className="plan-eyebrow">Preventive maintenance</span>
          <h1>Maintenance plans</h1>
          <p>
            Set repeatable service policies, see which vehicles need work, and
            turn due items into bundled work orders.
          </p>
        </div>
        <div className="plan-heading-actions">
          <button
            className="plan-button"
            onClick={() => setShowInactive((visible) => !visible)}
          >
            <Settings2 size={16} />
            {showInactive ? "Hide paused plans" : `Paused (${inactivePlans.length})`}
          </button>
          <button
            className="plan-button plan-button-primary"
            onClick={openNewPlan}
          >
            <Plus size={16} /> New plan
          </button>
        </div>
      </div>

      {notice && (
        <div className="plan-notice" role="status">
          <Check size={16} />
          <span>{notice}</span>
          <button
            className="plan-icon-button"
            aria-label="Dismiss status message"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}

      <section className="plan-summary" aria-label="Maintenance plan summary">
        <article>
          <ClipboardList />
          <span>
            Active plans<strong>{summary.activePlans}</strong>
            <small>Policies currently in use</small>
          </span>
        </article>
        <article className="plan-summary-warning">
          <CalendarClock />
          <span>
            Due soon<strong>{summary.dueSoon}</strong>
            <small>Inside warning thresholds</small>
          </span>
        </article>
        <article className="plan-summary-critical">
          <AlertTriangle />
          <span>
            Overdue<strong>{summary.overdue}</strong>
            <small>Needs maintenance action</small>
          </span>
        </article>
        <article>
          <Gauge />
          <span>
            Needs meter<strong>{summary.unknown}</strong>
            <small>Forecast needs a valid reading</small>
          </span>
        </article>
      </section>

      <section className="plan-forecast-panel">
        <header className="plan-section-heading">
          <div>
            <h2>Vehicle forecasts</h2>
            <p>
              {forecasts.length} active plan assignments · due work can be
              grouped by vehicle
            </p>
          </div>
          <button
            className="plan-button plan-button-primary"
            onClick={createDueWorkOrders}
            disabled={!actionableCount}
          >
            <Wrench size={16} />
            Create due work orders
            {actionableCount > 0 && (
              <span className="plan-button-count">{actionableCount}</span>
            )}
          </button>
        </header>

        <div className="plan-forecast-toolbar">
          <div className="plan-filter-tabs" role="group" aria-label="Filter forecasts">
            {(
              [
                ["all", "All"],
                ["overdue", "Overdue"],
                ["due-soon", "Due soon"],
                ["current", "Current"],
                ["unknown", "Needs meter"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                className={filter === value ? "is-selected" : ""}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="plan-search">
            <Search size={16} />
            <span className="visually-hidden">Search forecasts</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search plan or vehicle"
            />
          </label>
        </div>

        {filteredForecasts.length ? (
          <div className="plan-table-wrap">
            <table className="plan-table">
              <thead>
                <tr>
                  <th scope="col">Plan</th>
                  <th scope="col">Vehicle</th>
                  <th scope="col">Status</th>
                  <th scope="col">Next trigger</th>
                  <th scope="col">Policy</th>
                  <th scope="col">Priority & estimate</th>
                  <th scope="col">Work order</th>
                </tr>
              </thead>
              <tbody>
                {filteredForecasts.map((forecast) => {
                  const activeOrder = activeOrderFor(
                    forecast.plan.id,
                    forecast.vehicle.id,
                  );
                  const completionCandidate = completionCandidateFor(
                    forecast.plan.id,
                    forecast.vehicle.id,
                  );
                  return (
                    <ForecastRow
                      key={`${forecast.plan.id}-${forecast.vehicle.id}`}
                      forecast={forecast}
                      activeOrderNumber={activeOrder?.number}
                      completionOrder={completionCandidate?.number}
                      onEdit={() => openEditPlan(forecast.plan)}
                      onRecordCompletion={() =>
                        completionCandidate &&
                        recordCompletion(forecast, completionCandidate.id)
                      }
                      onPause={() => togglePlan(forecast.plan)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="plan-empty-state">
            <CircleHelp size={24} />
            <strong>
              {forecasts.length
                ? "No forecasts match these filters"
                : "No active maintenance plans yet"}
            </strong>
            <p>
              {forecasts.length
                ? "Try another status or search term."
                : "Create a plan to forecast service by date, distance or engine hours."}
            </p>
            {!forecasts.length && (
              <button className="plan-button" onClick={openNewPlan}>
                <Plus size={15} /> Create first plan
              </button>
            )}
          </div>
        )}
      </section>

      {showInactive && (
        <section className="plan-paused-panel">
          <header className="plan-section-heading">
            <div>
              <h2>Paused plans</h2>
              <p>Paused policies remain available for review and reactivation.</p>
            </div>
          </header>
          {inactivePlans.length ? (
            <div className="plan-paused-list">
              {inactivePlans.map((plan) => (
                <article key={plan.id}>
                  <div>
                    <strong>{plan.name}</strong>
                    <span>
                      {plan.vehicleIds.length} vehicles · {plan.checklist.length}{" "}
                      checklist tasks
                    </span>
                  </div>
                  <div>
                    <button
                      className="plan-link-button"
                      onClick={() => openEditPlan(plan)}
                    >
                      Edit
                    </button>
                    <button
                      className="plan-button plan-button-small"
                      onClick={() => togglePlan(plan)}
                    >
                      Reactivate
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="plan-paused-empty">There are no paused plans.</p>
          )}
        </section>
      )}

      {draft && (
        <PlanForm
          draft={draft}
          vehicles={fleet.state.vehicles}
          errors={formErrors}
          onChange={setDraft}
          onSubmit={savePlan}
          onClose={closeForm}
        />
      )}
    </main>
  );
}

function nextSequence(number: string) {
  const sequence = Number(number.replace(/\D/g, ""));
  return `WO-${sequence + 1}`;
}
