/* oxlint-disable react/purity, react/set-state-in-effect -- persistence hydration and operator timestamps intentionally synchronize browser state */
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import "./EnterpriseOperationsPage.css";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  CalendarClock,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Filter,
  Gauge,
  Link2,
  LoaderCircle,
  Play,
  Plus,
  RefreshCcw,
  Route,
  Search,
  ShieldCheck,
  Truck,
  UserRoundCheck,
  WalletCards,
  X,
} from "lucide-react";
import { useFleet } from "../data/FleetContext";
import {
  useOperations,
  type Budget,
  type CostCenter,
} from "../data/OperationsContext";
import type { ComplianceDocument, CostLedgerEntry } from "../domain/operations";
import { money, shortDate, vehicleDisplayName } from "../domain/rules";
import type { Id, Priority, Vehicle } from "../domain/types";
import { DEMO_DRIVER_PROFILES } from "../services/assignmentService";
import {
  allocateCost,
  analyzeDispatchPerformance,
  applyDispatchPlan,
  assessPolicyCoverage,
  assignDispatch,
  budgetPosition,
  claimNetCost,
  closeOutDispatch,
  compareDispatchPerformance,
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
  type AllocatedCost,
  type AllocationRule,
  type DispatchJob,
  type DispatchCompletionInput,
  type DispatchTripPerformance,
  type DispatchPerformanceSummary,
  type DispatchPlanningPolicy,
  type InsuranceClaim,
  type InsurancePolicy,
  type IntegrationEndpoint,
  type IntegrationRun,
  type RenewalTask,
} from "../services/enterpriseOperations";

type Workspace =
  "dispatch" | "insurance" | "costs" | "compliance" | "integrations";

type Notice = {
  tone: "success" | "warning" | "danger";
  text: string;
};

type PageState = {
  version: 1;
  jobs: DispatchJob[];
  dispatchPlanning: DispatchPlanningPolicy;
  policies: InsurancePolicy[];
  claims: InsuranceClaim[];
  rules: AllocationRule[];
  allocations: AllocatedCost[];
  renewals: RenewalTask[];
  endpoints: IntegrationEndpoint[];
  runs: IntegrationRun[];
};

const STORAGE_KEY = "fleetwise.enterprise-operations.v1";

const emptyPageState = (): PageState => ({
  version: 1,
  jobs: [],
  dispatchPlanning: {
    turnaroundMinutes: 45,
    maxDriverDutyHours: 10,
    vehicleCapacitiesKg: {},
  },
  policies: [],
  claims: [],
  rules: [],
  allocations: [],
  renewals: [],
  endpoints: [],
  runs: [],
});

function loadPageState(): PageState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyPageState();
    const parsed = JSON.parse(raw) as Partial<PageState>;
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.jobs) ||
      !Array.isArray(parsed.policies) ||
      !Array.isArray(parsed.claims) ||
      !Array.isArray(parsed.rules) ||
      !Array.isArray(parsed.allocations) ||
      !Array.isArray(parsed.renewals) ||
      !Array.isArray(parsed.endpoints) ||
      !Array.isArray(parsed.runs)
    ) {
      return emptyPageState();
    }
    const savedPolicy = parsed.dispatchPlanning;
    const capacities = Object.fromEntries(
      Object.entries(savedPolicy?.vehicleCapacitiesKg ?? {}).filter(
        ([vehicleId, capacity]) =>
          vehicleId.trim() &&
          Number.isFinite(capacity) &&
          capacity > 0,
      ),
    ) as Record<Id, number>;
    const savedTurnaroundMinutes = savedPolicy?.turnaroundMinutes;
    const savedMaxDriverDutyHours = savedPolicy?.maxDriverDutyHours;
    return {
      ...(parsed as PageState),
      dispatchPlanning: {
        turnaroundMinutes:
          typeof savedTurnaroundMinutes === "number" &&
          Number.isInteger(savedTurnaroundMinutes) &&
          savedTurnaroundMinutes >= 0 &&
          savedTurnaroundMinutes <= 240
            ? savedTurnaroundMinutes
            : 45,
        maxDriverDutyHours:
          typeof savedMaxDriverDutyHours === "number" &&
          Number.isFinite(savedMaxDriverDutyHours) &&
          savedMaxDriverDutyHours >= 1 &&
          savedMaxDriverDutyHours <= 16
            ? savedMaxDriverDutyHours
            : 10,
        vehicleCapacitiesKg: capacities,
      },
    };
  } catch {
    return emptyPageState();
  }
}

const now = () => new Date().toISOString();

const localInputValue = (date = new Date()) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const toIso = (value: FormDataEntryValue | null) =>
  new Date(String(value)).toISOString();

const normalize = (value: string) => value.trim().toLowerCase();

const labelize = (value: string) =>
  value.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const amount = (value: FormDataEntryValue | null) => Number(value ?? 0);

const statusTone = (status: string) => {
  if (
    [
      "active",
      "assigned",
      "completed",
      "succeeded",
      "received",
      "paid",
      "closed",
      "approved",
      "valid",
    ].includes(status)
  ) {
    return "success";
  }
  if (
    ["failed", "error", "expired", "cancelled", "denied", "missing"].includes(
      status,
    )
  ) {
    return "danger";
  }
  if (
    [
      "partially-succeeded",
      "due-soon",
      "investigating",
      "submitted",
      "en-route",
    ].includes(status)
  ) {
    return "warning";
  }
  return "default";
};

function Page({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="persistent-page">
      {actions ? <div className="persistent-actions">{actions}</div> : null}
      {children}
    </div>
  );
}

function Panel({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="persistent-panel">
      <header>
        <div>
          <h2>{title}</h2>
          {note ? <p>{note}</p> : null}
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className={error ? "workflow-field invalid" : "workflow-field"}>
      <span>{label}</span>
      {children}
      {error ? (
        <small role="alert">{error}</small>
      ) : hint ? (
        <small>{hint}</small>
      ) : null}
    </label>
  );
}

function Modal({
  title,
  detail,
  onClose,
  children,
}: {
  title: string;
  detail: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <section
        className="workflow-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="enterprise-modal-title"
      >
        <header>
          <div>
            <h2 id="enterprise-modal-title">{title}</h2>
            <p>{detail}</p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function Pill({ value, tone }: { value: string; tone?: string }) {
  return (
    <span className={`workflow-status ${tone ?? statusTone(value)}`}>
      {labelize(value)}
    </span>
  );
}

function SearchBox({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="advanced-search">
      <Search size={16} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function EmptyState({
  icon,
  title,
  detail,
  action,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <div className="workflow-empty" role="status">
      {icon}
      <strong>{title}</strong>
      <span>{detail}</span>
      {action}
    </div>
  );
}

function NoticeBanner({
  notice,
  onDismiss,
}: {
  notice?: Notice;
  onDismiss: () => void;
}) {
  if (!notice) return null;
  return (
    <div
      className={`banner ${notice.tone === "success" ? "" : "warning"}`}
      role={notice.tone === "danger" ? "alert" : "status"}
    >
      {notice.tone === "success" ? (
        <Check size={16} />
      ) : (
        <AlertCircle size={16} />
      )}
      <span className="grow">{notice.text}</span>
      <button
        type="button"
        className="icon-button"
        aria-label="Dismiss message"
        onClick={onDismiss}
      >
        <X size={15} />
      </button>
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  note,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  note: string;
  tone?: string;
}) {
  return (
    <article className="metric-card">
      <span className={`metric-icon ${tone ?? ""}`}>{icon}</span>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-note">{note}</span>
    </article>
  );
}

function ErrorSummary({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <div className="banner warning" role="alert">
      <AlertCircle size={17} />
      <div>
        <strong>Review the following</strong>
        <ul>
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function DispatchWorkspace({
  jobs,
  vehicles,
  drivers,
  planningPolicy,
  onPlanningPolicy,
  onSave,
  onAssign,
  onStatus,
  onApplyPlan,
  onCloseout,
}: {
  jobs: DispatchJob[];
  vehicles: Vehicle[];
  drivers: ReturnType<typeof useOperations>["state"]["drivers"];
  planningPolicy: DispatchPlanningPolicy;
  onPlanningPolicy: (policy: DispatchPlanningPolicy) => void;
  onSave: (job: DispatchJob) => void;
  onAssign: (
    jobId: Id,
    vehicleId: Id,
    driverId: Id,
    capacityKg?: number,
  ) => string | undefined;
  onStatus: (jobId: Id, status: DispatchJob["status"]) => void;
  onApplyPlan: (
    proposals: Array<{ jobId: Id; vehicleId: Id; driverId: Id }>,
    policy: DispatchPlanningPolicy,
  ) => string | undefined;
  onCloseout: (
    jobId: Id,
    input: DispatchCompletionInput,
  ) => {
    errors: string[];
    warnings: string[];
    completed: boolean;
  };
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("open");
  const [selectedId, setSelectedId] = useState(jobs[0]?.id ?? "");
  const [showCreate, setShowCreate] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [assignmentErrors, setAssignmentErrors] = useState<string[]>([]);
  const [planningDate, setPlanningDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [plan, setPlan] = useState<ReturnType<typeof createDispatchPlan>>();
  const [selectedProposalIds, setSelectedProposalIds] = useState<Set<Id>>(
    new Set(),
  );
  const [candidateIndexes, setCandidateIndexes] = useState<
    Record<Id, number>
  >({});
  const [planningError, setPlanningError] = useState<string>();
  const [closeoutErrors, setCloseoutErrors] = useState<string[]>([]);
  const [closeoutWarnings, setCloseoutWarnings] = useState<string[]>([]);
  const selected = jobs.find((job) => job.id === selectedId);
  const visible = jobs
    .filter((job) => {
      const searchable = `${job.reference} ${job.origin} ${job.destination} ${job.notes ?? ""}`;
      const matchesQuery = normalize(searchable).includes(normalize(query));
      const matchesStatus =
        status === "all" ||
        (status === "open" &&
          !["completed", "cancelled"].includes(job.status)) ||
        job.status === status;
      return matchesQuery && matchesStatus;
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  useEffect(() => {
    if (!selectedId && jobs[0]) setSelectedId(jobs[0].id);
  }, [jobs, selectedId]);

  useEffect(() => {
    setPlan(undefined);
    setSelectedProposalIds(new Set());
    setCandidateIndexes({});
  }, [jobs, vehicles, drivers]);

  const updatePlanningPolicy = (patch: Partial<DispatchPlanningPolicy>) => {
    onPlanningPolicy({ ...planningPolicy, ...patch });
    setPlan(undefined);
    setPlanningError(undefined);
  };

  const generatePlan = () => {
    try {
      const nextPlan = createDispatchPlan(jobs, vehicles, drivers, {
        date: planningDate,
        turnaroundMinutes: planningPolicy.turnaroundMinutes,
        maxDriverDutyHours: planningPolicy.maxDriverDutyHours,
        vehicleCapacitiesKg: planningPolicy.vehicleCapacitiesKg,
      });
      setPlan(nextPlan);
      setSelectedProposalIds(
        new Set(nextPlan.proposals.map((proposal) => proposal.jobId)),
      );
      setCandidateIndexes({});
      setPlanningError(undefined);
    } catch (error) {
      setPlan(undefined);
      setPlanningError(
        error instanceof Error ? error.message : "Could not generate dispatch plan.",
      );
    }
  };

  const applySelectedPlan = () => {
    if (!plan) return;
    const proposals = plan.rows.flatMap((row) => {
      if (!selectedProposalIds.has(row.jobId)) return [];
      const pairing = row.candidates[candidateIndexes[row.jobId] ?? 0];
      return pairing
        ? [{ jobId: row.jobId, vehicleId: pairing.vehicleId, driverId: pairing.driverId }]
        : [];
    });
    if (!proposals.length) {
      setPlanningError("Select at least one recommended assignment to apply.");
      return;
    }
    const error = onApplyPlan(proposals, plan.policy);
    if (error) {
      setPlanningError(error);
      return;
    }
    setPlan(undefined);
    setSelectedProposalIds(new Set());
    setPlanningError(undefined);
  };

  const downloadPlan = () => {
    if (!plan) return;
    const file = new Blob([dispatchPlanToCsv(plan, vehicles, drivers)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fleetwise-dispatch-plan-${plan.date}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const createJob = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const reference = String(data.get("reference") ?? "").trim();
    const origin = String(data.get("origin") ?? "").trim();
    const destination = String(data.get("destination") ?? "").trim();
    const startsAt = toIso(data.get("startsAt"));
    const endsAt = toIso(data.get("endsAt"));
    const distanceKm = amount(data.get("distanceKm"));
    const payloadKg = amount(data.get("payloadKg"));
    const nextErrors = [
      ...(!reference ? ["Dispatch reference is required."] : []),
      ...(jobs.some((job) => normalize(job.reference) === normalize(reference))
        ? ["Dispatch reference must be unique."]
        : []),
      ...(!origin ? ["Origin is required."] : []),
      ...(!destination ? ["Destination is required."] : []),
      ...(endsAt <= startsAt ? ["End must follow start."] : []),
      ...(!Number.isFinite(distanceKm) || distanceKm <= 0
        ? ["Distance must be positive."]
        : []),
      ...(!Number.isFinite(payloadKg) || payloadKg < 0
        ? ["Payload cannot be negative."]
        : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    const types = data.getAll("vehicleTypes") as Vehicle["type"][];
    if (!types.length) {
      setErrors(["Choose at least one acceptable vehicle type."]);
      return;
    }
    const job: DispatchJob = {
      id: crypto.randomUUID(),
      reference,
      startsAt,
      endsAt,
      origin,
      destination,
      distanceKm,
      payloadKg: payloadKg || undefined,
      requiredVehicleTypes: types,
      requiredLicenseClass:
        String(data.get("licenseClass") ?? "").trim() || undefined,
      requiredEndorsements: String(data.get("endorsements") ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      priority: data.get("priority") as Priority,
      status: "unassigned",
      notes: String(data.get("notes") ?? "").trim() || undefined,
    };
    onSave(job);
    setSelectedId(job.id);
    setShowCreate(false);
    setErrors([]);
  };

  const submitAssignment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    const vehicleId = String(data.get("vehicleId"));
    const driverId = String(data.get("driverId"));
    const capacity = amount(data.get("capacityKg"));
    const nextErrors = [
      ...(!vehicleId ? ["Select a vehicle."] : []),
      ...(!driverId ? ["Select a driver."] : []),
      ...(!Number.isFinite(capacity) || capacity < 0
        ? ["Capacity cannot be negative."]
        : []),
    ];
    if (nextErrors.length) {
      setAssignmentErrors(nextErrors);
      return;
    }
    const error = onAssign(
      selected.id,
      vehicleId,
      driverId,
      capacity || undefined,
    );
    setAssignmentErrors(error ? [error] : []);
  };

  const submitCloseout = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    const arrivalValue = String(data.get("actualArrivalAt") ?? "");
    const arrivalMs = Date.parse(arrivalValue);
    const result = onCloseout(selected.id, {
      actualArrivalAt: Number.isFinite(arrivalMs)
        ? new Date(arrivalMs).toISOString()
        : arrivalValue,
      actualDistanceKm: amount(data.get("actualDistanceKm")),
      fuelUsedLitres:
        String(data.get("fuelUsedLitres") ?? "").trim() === ""
          ? undefined
          : amount(data.get("fuelUsedLitres")),
      outcome: String(data.get("outcome")) as DispatchCompletionInput["outcome"],
      exceptionNotes: String(data.get("exceptionNotes") ?? ""),
    });
    setCloseoutErrors(result.errors);
    setCloseoutWarnings(result.errors.length ? [] : result.warnings);
    if (result.completed) event.currentTarget.reset();
  };

  const previewVehicle = vehicles.find(
    (vehicle) => vehicle.id === selected?.vehicleId,
  );
  const previewDriver = drivers.find(
    (driver) => driver.id === selected?.driverId,
  );

  return (
    <>
      <div className="metrics-grid">
        <SummaryCard
          icon={<Route />}
          label="Open dispatches"
          value={
            jobs.filter(
              (job) => !["completed", "cancelled"].includes(job.status),
            ).length
          }
          note="Jobs still requiring operational attention"
        />
        <SummaryCard
          icon={<CalendarClock />}
          label="Unassigned"
          value={jobs.filter((job) => job.status === "unassigned").length}
          note="Vehicle and driver pairing required"
          tone="amber"
        />
        <SummaryCard
          icon={<Truck />}
          label="En route"
          value={jobs.filter((job) => job.status === "en-route").length}
          note="Active work currently in motion"
          tone="green"
        />
        <SummaryCard
          icon={<AlertCircle />}
          label="Critical priority"
          value={
            jobs.filter(
              (job) =>
                job.priority === "critical" &&
                !["completed", "cancelled"].includes(job.status),
            ).length
          }
          note="Dispatches needing immediate coordination"
          tone="red"
        />
      </div>
      <div className="toolbar">
        <SearchBox
          label="Search dispatches"
          value={query}
          onChange={setQuery}
          placeholder="Reference, route or note…"
        />
        <label>
          <span className="sr-only">Filter dispatch status</span>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="open">Open work</option>
            <option value="all">All statuses</option>
            <option value="unassigned">Unassigned</option>
            <option value="assigned">Assigned</option>
            <option value="en-route">En route</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <button
          type="button"
          className="button primary"
          onClick={() => {
            setErrors([]);
            setShowCreate(true);
          }}
        >
          <Plus size={16} />
          New dispatch
        </button>
      </div>
      <div className="advanced-two-column">
        <Panel
          title="Dispatch queue"
          note={`${visible.length} matching ${visible.length === 1 ? "job" : "jobs"}`}
        >
          {visible.length ? (
            <div className="asset-list">
              {visible.map((job) => (
                <button
                  type="button"
                  key={job.id}
                  className={selected?.id === job.id ? "selected" : ""}
                  onClick={() => {
                    setSelectedId(job.id);
                    setAssignmentErrors([]);
                  }}
                >
                  <span className={`status-icon ${job.priority}`}>
                    <Route size={17} />
                  </span>
                  <div>
                    <strong>{job.reference}</strong>
                    <small>
                      {job.origin} → {job.destination}
                    </small>
                  </div>
                  <Pill value={job.status} />
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Filter />}
              title={jobs.length ? "No dispatches match" : "No dispatches yet"}
              detail={
                jobs.length
                  ? "Adjust the search or status filter."
                  : "Create the first job to begin assignment planning."
              }
            />
          )}
        </Panel>
        <Panel
          title={selected ? selected.reference : "Dispatch detail"}
          note={
            selected
              ? `${shortDate(selected.startsAt)} · ${selected.distanceKm.toLocaleString()} km`
              : "Select a dispatch to inspect and assign"
          }
        >
          {selected ? (
            <div className="workflow-form">
              <div className="cost-summary">
                <div>
                  <span>Route</span>
                  <strong>
                    {selected.origin} → {selected.destination}
                  </strong>
                </div>
                <div>
                  <span>Window</span>
                  <strong>
                    {new Date(selected.startsAt).toLocaleString()} –{" "}
                    {new Date(selected.endsAt).toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span>Requirements</span>
                  <strong>
                    {selected.requiredVehicleTypes.map(labelize).join(", ")}
                    {selected.requiredLicenseClass
                      ? ` · Class ${selected.requiredLicenseClass}`
                      : ""}
                  </strong>
                </div>
                <div>
                  <span>Assignment</span>
                  <strong>
                    {previewVehicle
                      ? vehicleDisplayName(previewVehicle)
                      : "No vehicle"}
                    {" · "}
                    {previewDriver?.displayName ?? "No driver"}
                  </strong>
                </div>
              </div>
              {selected.notes ? <p>{selected.notes}</p> : null}
              {selected.completion ? (
                <div className="dispatch-closeout-summary">
                  <strong>Trip close-out</strong>
                  <span>
                    {labelize(selected.completion.outcome)} ·{" "}
                    {selected.completion.actualDistanceKm.toLocaleString()} actual km
                    {selected.completion.fuelUsedLitres !== undefined
                      ? ` · ${selected.completion.fuelUsedLitres.toLocaleString()} L fuel`
                      : ""}
                  </span>
                  <small>
                    Arrived {new Date(selected.completion.actualArrivalAt).toLocaleString()}
                    {selected.completion.exceptionNotes
                      ? ` · ${selected.completion.exceptionNotes}`
                      : ""}
                  </small>
                </div>
              ) : null}
              {selected.status === "unassigned" ? (
                <form onSubmit={submitAssignment}>
                  <ErrorSummary errors={assignmentErrors} />
                  <div className="workflow-form-grid">
                    <Field label="Vehicle">
                      <select name="vehicleId" defaultValue="">
                        <option value="">Select vehicle</option>
                        {vehicles.map((vehicle) => (
                          <option key={vehicle.id} value={vehicle.id}>
                            {vehicle.unitNumber} · {labelize(vehicle.type)} ·{" "}
                            {labelize(vehicle.status)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Driver">
                      <select name="driverId" defaultValue="">
                        <option value="">Select driver</option>
                        {drivers.map((driver) => (
                          <option key={driver.id} value={driver.id}>
                            {driver.displayName} · Class {driver.licenseClass} ·{" "}
                            {labelize(driver.status)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field
                      label="Vehicle payload capacity"
                      hint="Optional; checked against job payload"
                    >
                      <input
                        name="capacityKg"
                        type="number"
                        min="0"
                        step="1"
                        placeholder="kg"
                      />
                    </Field>
                  </div>
                  <footer>
                    <button
                      className="button primary"
                      disabled={!vehicles.length || !drivers.length}
                    >
                      <UserRoundCheck size={16} />
                      Validate and assign
                    </button>
                  </footer>
                </form>
              ) : (
                <div className="persistent-actions">
                  {selected.status === "assigned" ? (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => onStatus(selected.id, "en-route")}
                    >
                      <Play size={16} />
                      Mark en route
                    </button>
                  ) : null}
                  {!["completed", "cancelled"].includes(selected.status) ? (
                    <button
                      type="button"
                      className="button danger"
                      onClick={() => onStatus(selected.id, "cancelled")}
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              )}
              {selected.status === "en-route" ? (
                <form
                  key={`closeout-${selected.id}`}
                  className="workflow-form dispatch-closeout-form"
                  onSubmit={submitCloseout}
                >
                  <div>
                    <strong>Record trip close-out</strong>
                    <p>Capture actual arrival, distance, fuel, and delivery outcome.</p>
                  </div>
                  <ErrorSummary errors={closeoutErrors} />
                  {closeoutWarnings.length ? (
                    <div className="banner warning" role="status">
                      <AlertCircle size={17} />
                      <div>
                        <strong>Review before closing</strong>
                        <ul>
                          {closeoutWarnings.map((warning) => (
                            <li key={warning}>{warning}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}
                  <div className="workflow-form-grid">
                    <Field label="Actual arrival">
                      <input
                        name="actualArrivalAt"
                        type="datetime-local"
                        defaultValue={localInputValue()}
                        required
                      />
                    </Field>
                    <Field label="Actual distance" hint="km">
                      <input
                        name="actualDistanceKm"
                        type="number"
                        min="0.1"
                        step="0.1"
                        defaultValue={selected.distanceKm}
                        required
                      />
                    </Field>
                    <Field label="Fuel used" hint="Litres; optional">
                      <input
                        name="fuelUsedLitres"
                        type="number"
                        min="0"
                        step="0.1"
                        placeholder="Optional"
                      />
                    </Field>
                    <Field label="Delivery outcome">
                      <select name="outcome" defaultValue="delivered">
                        <option value="delivered">Delivered</option>
                        <option value="partial">Partially delivered</option>
                        <option value="failed">Failed delivery</option>
                      </select>
                    </Field>
                    <Field
                      label="Exception notes"
                      hint="Required for partial or failed deliveries; 500 characters max"
                    >
                      <textarea
                        name="exceptionNotes"
                        maxLength={500}
                        rows={3}
                      />
                    </Field>
                  </div>
                  <footer>
                    <button className="button primary">
                      <Check size={16} />
                      Validate and close trip
                    </button>
                  </footer>
                </form>
              ) : null}
            </div>
          ) : (
            <EmptyState
              icon={<Route />}
              title="Select a dispatch"
              detail="Route, requirements, assignment conflicts, and status actions appear here."
            />
          )}
        </Panel>
      </div>
      <section className="dispatch-planner" aria-label="Dispatch readiness planner">
        <Panel
          title="Dispatch readiness planner"
          note="Rank eligible vehicle and driver pairings before committing assignments."
        >
          <div className="dispatch-planner-controls">
            <Field label="Planning date">
              <input
                type="date"
                value={planningDate}
                onChange={(event) => {
                  setPlanningDate(event.target.value);
                  setPlan(undefined);
                  setPlanningError(undefined);
                }}
              />
            </Field>
            <Field
              label="Vehicle turnaround"
              hint="Buffer between jobs on the same asset"
            >
              <input
                type="number"
                min="0"
                max="240"
                step="5"
                value={planningPolicy.turnaroundMinutes}
                onChange={(event) =>
                  updatePlanningPolicy({
                    turnaroundMinutes: Number(event.target.value),
                  })
                }
              />
            </Field>
            <Field
              label="Daily driver duty limit"
              hint="Scheduled dispatch time per UTC calendar day"
            >
              <input
                type="number"
                min="1"
                max="16"
                step="0.5"
                value={planningPolicy.maxDriverDutyHours}
                onChange={(event) =>
                  updatePlanningPolicy({
                    maxDriverDutyHours: Number(event.target.value),
                  })
                }
              />
            </Field>
          </div>
          <div className="dispatch-capacity-list">
            <div>
              <strong>Vehicle payload capacities</strong>
              <p>Required for recommending any job with a declared payload.</p>
            </div>
            {vehicles.filter((vehicle) => vehicle.status === "active").length ? (
              <div className="dispatch-capacity-grid">
                {vehicles
                  .filter((vehicle) => vehicle.status === "active")
                  .map((vehicle) => (
                    <Field
                      key={vehicle.id}
                      label={`${vehicle.unitNumber} · ${labelize(vehicle.type)}`}
                    >
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={
                          planningPolicy.vehicleCapacitiesKg[vehicle.id] ?? ""
                        }
                        placeholder="Capacity in kg"
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          const capacities = {
                            ...planningPolicy.vehicleCapacitiesKg,
                          };
                          if (event.target.value && Number.isFinite(value) && value > 0) {
                            capacities[vehicle.id] = value;
                          } else {
                            delete capacities[vehicle.id];
                          }
                          updatePlanningPolicy({
                            vehicleCapacitiesKg: capacities,
                          });
                        }}
                      />
                    </Field>
                  ))}
              </div>
            ) : (
              <p>No active vehicles are available for planning.</p>
            )}
          </div>
          <ErrorSummary errors={planningError ? [planningError] : []} />
          <div className="dispatch-planner-actions">
            <button type="button" className="button primary" onClick={generatePlan}>
              <RefreshCcw size={16} />
              Generate reviewable plan
            </button>
            {plan ? (
              <>
                <button type="button" className="button" onClick={downloadPlan}>
                  <FileText size={16} />
                  Export CSV
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={applySelectedPlan}
                  disabled={!selectedProposalIds.size}
                >
                  <Check size={16} />
                  Apply selected ({selectedProposalIds.size})
                </button>
              </>
            ) : null}
          </div>
          {plan ? (
            <div className="dispatch-plan-results">
              <div className="dispatch-plan-summary">
                <SummaryCard
                  icon={<Route />}
                  label="Reviewed"
                  value={plan.summary.jobsReviewed}
                  note="Unassigned jobs on the planning date"
                />
                <SummaryCard
                  icon={<Check />}
                  label="Pairings proposed"
                  value={plan.summary.jobsProposed}
                  note={`${plan.summary.jobsBlocked} job${plan.summary.jobsBlocked === 1 ? "" : "s"} blocked by readiness rules`}
                  tone={plan.summary.jobsBlocked ? "amber" : "green"}
                />
                <SummaryCard
                  icon={<Truck />}
                  label="Proposed distance"
                  value={`${plan.summary.proposedDistanceKm.toLocaleString()} km`}
                  note={`${plan.summary.proposedPayloadKg.toLocaleString()} kg payload`}
                />
                <SummaryCard
                  icon={<CalendarClock />}
                  label="Estimated duty"
                  value={`${plan.summary.estimatedDutyHours.toFixed(1)} h`}
                  note="Sum of proposed job windows"
                />
              </div>
              {plan.rows.length ? (
                <div className="dispatch-plan-table-wrap">
                  <table className="dispatch-plan-table">
                    <thead>
                      <tr>
                        <th scope="col">Apply</th>
                        <th scope="col">Dispatch</th>
                        <th scope="col">Start</th>
                        <th scope="col">Priority</th>
                        <th scope="col">Recommended pairing</th>
                        <th scope="col">Readiness</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.rows.map((row) => {
                        const pairing =
                          row.candidates[candidateIndexes[row.jobId] ?? 0];
                        const chosen = selectedProposalIds.has(row.jobId);
                        return (
                          <tr key={row.jobId}>
                            <td>
                              <input
                                aria-label={`Include ${row.reference} in plan`}
                                type="checkbox"
                                disabled={!row.candidates.length}
                                checked={chosen}
                                onChange={(event) =>
                                  setSelectedProposalIds((current) => {
                                    const next = new Set(current);
                                    if (event.target.checked) next.add(row.jobId);
                                    else next.delete(row.jobId);
                                    return next;
                                  })
                                }
                              />
                            </td>
                            <td>
                              <strong>{row.reference}</strong>
                              {row.candidates.length > 1 ? (
                                <small>
                                  {row.candidates.length - 1} alternative
                                  {row.candidates.length === 2 ? "" : "s"}
                                </small>
                              ) : null}
                            </td>
                            <td>{new Date(row.startsAt).toLocaleString()}</td>
                            <td><Pill value={row.priority} /></td>
                            <td>
                              {pairing ? (
                                <select
                                  aria-label={`Pairing for ${row.reference}`}
                                  value={candidateIndexes[row.jobId] ?? 0}
                                  onChange={(event) =>
                                    setCandidateIndexes((current) => ({
                                      ...current,
                                      [row.jobId]: Number(event.target.value),
                                    }))
                                  }
                                >
                                  {row.candidates.map((candidate, index) => {
                                    const candidateVehicle = vehicles.find(
                                      (vehicle) => vehicle.id === candidate.vehicleId,
                                    );
                                    const candidateDriver = drivers.find(
                                      (driver) => driver.id === candidate.driverId,
                                    );
                                    return (
                                      <option key={`${candidate.vehicleId}:${candidate.driverId}`} value={index}>
                                        {candidateVehicle?.unitNumber ?? "Vehicle"} ·{" "}
                                        {candidateDriver?.displayName ?? "Driver"} ·{" "}
                                        {candidate.driverLoadHours.toFixed(1)}h load
                                      </option>
                                    );
                                  })}
                                </select>
                              ) : (
                                <span>—</span>
                              )}
                            </td>
                            <td>
                              {pairing ? (
                                <Pill value="ready" />
                              ) : (
                                <details>
                                  <summary>{row.blockers.length} blocker(s)</summary>
                                  <ul>
                                    {row.blockers.map((blocker) => (
                                      <li key={blocker}>{blocker}</li>
                                    ))}
                                  </ul>
                                </details>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon={<CalendarClock />}
                  title="No unassigned dispatches for this date"
                  detail="Change the planning date or create a dispatch job for that day."
                />
              )}
            </div>
          ) : null}
        </Panel>
      </section>
      {showCreate ? (
        <Modal
          title="Create dispatch job"
          detail="Capture route, service window, vehicle constraints, and driver credentials."
          onClose={() => setShowCreate(false)}
        >
          <form className="workflow-form" onSubmit={createJob}>
            <ErrorSummary errors={errors} />
            <div className="workflow-form-grid">
              <Field label="Reference">
                <input name="reference" autoFocus placeholder="DSP-1042" />
              </Field>
              <Field label="Priority">
                <select name="priority" defaultValue="medium">
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </Field>
              <Field label="Origin">
                <input name="origin" placeholder="North depot" />
              </Field>
              <Field label="Destination">
                <input name="destination" placeholder="Customer site" />
              </Field>
              <Field label="Starts">
                <input
                  name="startsAt"
                  type="datetime-local"
                  defaultValue={localInputValue()}
                />
              </Field>
              <Field label="Ends">
                <input
                  name="endsAt"
                  type="datetime-local"
                  defaultValue={localInputValue(
                    new Date(Date.now() + 3_600_000),
                  )}
                />
              </Field>
              <Field label="Distance">
                <input
                  name="distanceKm"
                  type="number"
                  min="0.1"
                  step="0.1"
                  placeholder="km"
                />
              </Field>
              <Field label="Payload" hint="Optional">
                <input
                  name="payloadKg"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="kg"
                />
              </Field>
              <Field label="Minimum license class" hint="Optional">
                <input name="licenseClass" placeholder="B" />
              </Field>
              <Field
                label="Required endorsements"
                hint="Comma-separated, for example air-brake, hazmat"
              >
                <input name="endorsements" />
              </Field>
            </div>
            <fieldset>
              <legend>Acceptable vehicle types</legend>
              {(["van", "truck", "car", "specialty"] as const).map((type) => (
                <label key={type}>
                  <input type="checkbox" name="vehicleTypes" value={type} />
                  {labelize(type)}
                </label>
              ))}
            </fieldset>
            <Field label="Dispatch notes" hint="Optional handling instructions">
              <textarea name="notes" rows={3} />
            </Field>
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setShowCreate(false)}
              >
                Cancel
              </button>
              <button className="button primary">
                <Plus size={16} />
                Create dispatch
              </button>
            </footer>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function DispatchPerformancePanel({
  jobs,
  drivers,
  vehicles,
}: {
  jobs: DispatchJob[];
  drivers: ReturnType<typeof useOperations>["state"]["drivers"];
  vehicles: Vehicle[];
}) {
  const endDate = new Date().toISOString().slice(0, 10);
  const startDate = new Date(Date.now() - 29 * 24 * 60 * 60_000)
    .toISOString()
    .slice(0, 10);
  const [from, setFrom] = useState(startDate);
  const [to, setTo] = useState(endDate);
  const [report, setReport] = useState<DispatchPerformanceSummary>();
  const [previousReport, setPreviousReport] =
    useState<DispatchPerformanceSummary>();
  const [error, setError] = useState<string>();
  const [issueFilter, setIssueFilter] = useState("all");

  useEffect(() => {
    setReport(undefined);
    setPreviousReport(undefined);
  }, [jobs]);

  const generateReport = () => {
    try {
      const period = { from, to };
      const previousPeriod = previousDispatchPeriod(period);
      setReport(analyzeDispatchPerformance(jobs, period));
      setPreviousReport(analyzeDispatchPerformance(jobs, previousPeriod));
      setError(undefined);
    } catch (reason) {
      setReport(undefined);
      setPreviousReport(undefined);
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not generate dispatch performance report.",
      );
    }
  };

  const downloadReport = () => {
    if (!report) return;
    const file = new Blob([dispatchPerformanceToCsv(report)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fleetwise-dispatch-performance-${report.period.from}-to-${report.period.to}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const driverName = (driverId: Id) =>
    drivers.find((driver) => driver.id === driverId)?.displayName ?? driverId;
  const vehicleName = (vehicleId?: Id) =>
    vehicles.find((vehicle) => vehicle.id === vehicleId)?.unitNumber ??
    vehicleId ??
    "Not assigned";
  const exceptionTrips = report?.trips.filter(
    (trip) =>
      trip.issues.length > 0 &&
      (issueFilter === "all" ||
        trip.issues.some((issue) => issue.code === issueFilter)),
  ) ?? [];
  const assignmentGaps = report?.trips.filter(
    (trip) => !trip.vehicleId || !trip.driverId,
  ) ?? [];
  const formatDistanceVariance = (trip: DispatchTripPerformance) =>
    `${trip.distanceVarianceKm >= 0 ? "+" : ""}${trip.distanceVarianceKm.toFixed(1)} km`;
  const formatFuelRate = (rate?: number) =>
    rate === undefined ? "Not recorded" : `${rate.toFixed(1)} L/100 km`;

  return (
    <section className="dispatch-performance">
      <Panel
        title="Dispatch performance"
        note="Compare recorded trip outcomes against the planned route and window."
      >
        <div className="dispatch-performance-controls">
          <Field label="From">
            <input
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </Field>
          <Field label="Through">
            <input
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </Field>
          <div className="dispatch-performance-actions">
            <button
              type="button"
              className="button primary"
              onClick={generateReport}
            >
              Generate performance report
            </button>
            {report ? (
              <button
                type="button"
                className="button"
                onClick={downloadReport}
              >
                Export CSV
              </button>
            ) : null}
          </div>
        </div>
        <ErrorSummary errors={error ? [error] : []} />
        {report ? (
          report.closedTrips ? (
            <div className="dispatch-performance-results">
              <div className="dispatch-performance-metrics">
                <SummaryCard
                  icon={<Check />}
                  label="Trips closed"
                  value={report.closedTrips}
                  note={`${report.deliveredTrips} delivered successfully`}
                  tone="green"
                />
                <SummaryCard
                  icon={<CalendarClock />}
                  label="On-time arrival"
                  value={`${report.onTimePercent.toFixed(1)}%`}
                  note={`${report.onTimeTrips} of ${report.closedTrips} trips met window`}
                  tone={report.onTimePercent >= 90 ? "green" : "amber"}
                />
                <SummaryCard
                  icon={<AlertCircle />}
                  label="Exceptions"
                  value={report.exceptions}
                  note={`${report.lateArrivals} late arrival${report.lateArrivals === 1 ? "" : "s"}`}
                  tone={report.exceptions ? "amber" : "green"}
                />
                <SummaryCard
                  icon={<Route />}
                  label="Distance variance"
                  value={`${report.distanceVarianceKm >= 0 ? "+" : ""}${report.distanceVarianceKm.toFixed(1)} km`}
                  note={`${report.distanceVariancePercent.toFixed(1)}% against plan`}
                />
                <SummaryCard
                  icon={<Gauge />}
                  label="Fuel efficiency"
                  value={
                    report.fuelLitresPer100Km === undefined
                      ? "Not recorded"
                      : `${report.fuelLitresPer100Km.toFixed(1)} L/100 km`
                  }
                  note={`${report.fuelCoveragePercent.toFixed(0)}% coverage · ${report.fuelRecords} record${report.fuelRecords === 1 ? "" : "s"}`}
                />
              </div>
              {previousReport ? (
                <Panel
                  title="Period-over-period comparison"
                  note={`${report.period.from} – ${report.period.to} compared with ${previousReport.period.from} – ${previousReport.period.to}. Rates use percentage-point changes; fuel comparison appears only when both periods have measurements.`}
                >
                  <div className="dispatch-comparison-grid">
                    {compareDispatchPerformance(report, previousReport).map(
                      (comparison) => {
                        const favorable =
                          comparison.difference === 0
                            ? "unchanged"
                            : (comparison.difference > 0) ===
                                comparison.higherIsBetter
                              ? "improved"
                              : "worsened";
                        const displayCurrentValue = (value: number) => {
                          if (comparison.metric === "exception-trips")
                            return value.toLocaleString();
                          if (
                            comparison.metric === "on-time-rate" ||
                            comparison.metric === "distance-variance"
                          )
                            return `${value.toFixed(1)}%`;
                          if (comparison.metric === "fuel-efficiency")
                            return `${value.toFixed(1)} L/100 km`;
                          return value.toFixed(1);
                        };
                        const displayDifference = (value: number) => {
                          if (comparison.metric === "exception-trips")
                            return `${value > 0 ? "+" : ""}${value.toLocaleString()} trips`;
                          if (
                            comparison.metric === "on-time-rate" ||
                            comparison.metric === "distance-variance"
                          )
                            return `${value > 0 ? "+" : ""}${value.toFixed(1)} pp`;
                          if (comparison.metric === "fuel-efficiency")
                            return `${value > 0 ? "+" : ""}${value.toFixed(1)} L/100 km`;
                          return value.toFixed(1);
                        };
                        return (
                          <article
                            className={`dispatch-comparison-card ${favorable}`}
                            key={comparison.metric}
                          >
                            <span>
                              {labelize(comparison.metric).replace("On Time", "On-time")}
                            </span>
                            <strong>
                              {displayCurrentValue(comparison.current)}
                            </strong>
                            <small>
                              Previous {displayCurrentValue(comparison.previous)} ·{" "}
                              {favorable}
                            </small>
                            <small>
                              Change {displayDifference(comparison.difference)}
                            </small>
                          </article>
                        );
                      },
                    )}
                  </div>
                </Panel>
              ) : null}
              <Panel
                title="Trip record completeness"
                note="Assignment and fuel coverage help distinguish operational gaps from missing measurements."
              >
                <div className="dispatch-completeness-grid">
                  {[
                    {
                      label: "Vehicle assignment",
                      value: report.vehicleAssignmentCoveragePercent,
                      missing: report.tripsMissingVehicle,
                    },
                    {
                      label: "Driver assignment",
                      value: report.driverAssignmentCoveragePercent,
                      missing: report.tripsMissingDriver,
                    },
                    {
                      label: "Fuel measurement",
                      value: report.fuelCoveragePercent,
                      missing: report.closedTrips - report.fuelRecords,
                    },
                  ].map((item) => (
                    <article
                      className="dispatch-completeness-item"
                      key={item.label}
                    >
                      <div>
                        <strong>{item.label}</strong>
                        <span>{item.value.toFixed(0)}% recorded</span>
                      </div>
                      <div
                        className="dispatch-completeness-meter"
                        role="progressbar"
                        aria-label={`${item.label} coverage`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={item.value}
                      >
                        <span
                          style={{
                            width: `${Math.min(100, Math.max(0, item.value))}%`,
                          }}
                        />
                      </div>
                      <small>
                        {item.missing} of {report.closedTrips} trip
                        {report.closedTrips === 1 ? "" : "s"} missing
                      </small>
                    </article>
                  ))}
                </div>
                {assignmentGaps.length ? (
                  <div className="dispatch-data-gaps">
                    <strong>
                      {assignmentGaps.length} trip
                      {assignmentGaps.length === 1 ? "" : "s"} missing assignment
                      records
                    </strong>
                    <ul>
                      {assignmentGaps.map((trip) => (
                        <li key={trip.jobId}>
                          <span>{trip.reference}</span>
                          {" · "}
                          {trip.lane}
                          {" — "}
                          {!trip.vehicleId ? "vehicle" : ""}
                          {!trip.vehicleId && !trip.driverId ? " and " : ""}
                          {!trip.driverId ? "driver" : ""}
                          {" not recorded"}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="dispatch-completeness-note">
                    All closed trips have both a vehicle and driver reference.
                    Missing fuel measurements remain separate from assignment
                    completeness.
                  </p>
                )}
              </Panel>
              <Panel
                title="Weekly dispatch trend"
                note="On-time share and route distance by week of close-out."
              >
                {report.weeks.length ? (
                  <div className="dispatch-week-trends">
                    {report.weeks.map((week) => {
                      const onTimePercent = week.trips
                        ? (week.onTimeTrips / week.trips) * 100
                        : 0;
                      return (
                        <article
                          className="dispatch-week-row"
                          key={week.weekStarting}
                        >
                          <div className="dispatch-week-label">
                            <strong>
                              Week of{" "}
                              {new Date(
                                `${week.weekStarting}T00:00:00`,
                              ).toLocaleDateString()}
                            </strong>
                            <span>
                              {week.trips} trip{week.trips === 1 ? "" : "s"} ·{" "}
                              {week.exceptions} exception
                              {week.exceptions === 1 ? "" : "s"}
                            </span>
                          </div>
                          <div className="dispatch-week-meter">
                            <div
                              className={
                                onTimePercent >= 90
                                  ? "dispatch-week-meter-fill on-target"
                                  : "dispatch-week-meter-fill"
                              }
                              style={{ width: `${onTimePercent}%` }}
                              role="img"
                              aria-label={`${onTimePercent.toFixed(0)} percent of trips on time`}
                            />
                          </div>
                          <div className="dispatch-week-values">
                            <strong>{onTimePercent.toFixed(0)}% on time</strong>
                            <span>
                              {week.plannedDistanceKm.toFixed(0)} planned /{" "}
                              {week.actualDistanceKm.toFixed(0)} actual km
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p>No weekly trend data is available for this period.</p>
                )}
              </Panel>
              <div className="dispatch-performance-tables">
                <div className="dispatch-performance-table-wrap">
                  <h3>Route lanes</h3>
                  {report.lanes.length ? (
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Lane</th>
                          <th scope="col">Trips</th>
                          <th scope="col">Planned / actual km</th>
                          <th scope="col">Fuel rate</th>
                          <th scope="col">Fuel coverage</th>
                          <th scope="col">Exceptions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.lanes.map((lane) => (
                          <tr key={lane.lane}>
                            <th scope="row">{lane.lane}</th>
                            <td>{lane.trips}</td>
                            <td>
                              {lane.plannedDistanceKm.toFixed(1)} /{" "}
                              {lane.actualDistanceKm.toFixed(1)}
                            </td>
                            <td>{formatFuelRate(lane.fuelLitresPer100Km)}</td>
                            <td>{lane.fuelCoveragePercent.toFixed(0)}%</td>
                            <td>{lane.exceptions}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p>No route data was recorded for this period.</p>
                  )}
                </div>
                <div className="dispatch-performance-table-wrap">
                  <h3>Driver outcomes</h3>
                  {report.drivers.length ? (
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Driver</th>
                          <th scope="col">Trips</th>
                          <th scope="col">Actual km</th>
                          <th scope="col">Fuel rate</th>
                          <th scope="col">Fuel coverage</th>
                          <th scope="col">Late</th>
                          <th scope="col">Exceptions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.drivers.map((driver) => (
                          <tr key={driver.driverId}>
                            <th scope="row">{driverName(driver.driverId)}</th>
                            <td>{driver.trips}</td>
                            <td>{driver.actualDistanceKm.toFixed(1)}</td>
                            <td>{formatFuelRate(driver.fuelLitresPer100Km)}</td>
                            <td>{driver.fuelCoveragePercent.toFixed(0)}%</td>
                            <td>{driver.lateArrivals}</td>
                            <td>{driver.exceptions}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p>No driver outcomes were recorded for this period.</p>
                  )}
                </div>
              </div>
              <Panel
                title="Trip exception review"
                note={`${exceptionTrips.length} matching trip${exceptionTrips.length === 1 ? "" : "s"} flagged for operator review. Flags are informational and do not change dispatch status.`}
                action={
                  <label className="dispatch-exception-filter">
                    <span>Show</span>
                    <select
                      value={issueFilter}
                      onChange={(event) => setIssueFilter(event.target.value)}
                    >
                      <option value="all">All issues</option>
                      <option value="delivery-outcome">Delivery outcome</option>
                      <option value="late-arrival">Late arrival</option>
                      <option value="distance-variance">Distance variance</option>
                      <option value="operator-note">Operator notes</option>
                    </select>
                  </label>
                }
              >
                {exceptionTrips.length ? (
                  <div className="dispatch-performance-table-wrap dispatch-exception-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Dispatch</th>
                          <th scope="col">Route</th>
                          <th scope="col">Outcome</th>
                          <th scope="col">Vehicle / driver</th>
                          <th scope="col">Distance variance</th>
                          <th scope="col">Review details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {exceptionTrips.map((trip) => (
                          <tr key={trip.jobId}>
                            <th scope="row">
                              <strong>{trip.reference}</strong>
                              <small>
                                {new Date(trip.closedAt).toLocaleDateString()}
                              </small>
                            </th>
                            <td>{trip.lane}</td>
                            <td>
                              <Pill value={trip.outcome} />
                            </td>
                            <td>
                              {vehicleName(trip.vehicleId)}
                              <small>
                                {trip.driverId
                                  ? driverName(trip.driverId)
                                  : "No driver recorded"}
                              </small>
                            </td>
                            <td>
                              {formatDistanceVariance(trip)}
                              <small>
                                {trip.distanceVariancePercent >= 0 ? "+" : ""}
                                {trip.distanceVariancePercent.toFixed(1)}%
                              </small>
                            </td>
                            <td>
                              <ul className="dispatch-trip-issues">
                                {trip.issues
                                  .filter(
                                    (issue) =>
                                      issueFilter === "all" ||
                                      issue.code === issueFilter,
                                  )
                                  .map((issue, index) => (
                                    <li
                                      className={issue.severity}
                                      key={`${issue.code}-${index}`}
                                    >
                                      {issue.message}
                                    </li>
                                  ))}
                              </ul>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    icon={<ShieldCheck />}
                    title={
                      report.trips.some((trip) => trip.issues.length)
                        ? "No trips match this issue filter"
                        : "No trip exceptions recorded"
                    }
                    detail="Late arrivals, distance variance, non-delivered outcomes, and operator notes appear here for follow-up."
                  />
                )}
              </Panel>
            </div>
          ) : (
            <EmptyState
              icon={<BarChart3 />}
              title="No completed trips in this period"
              detail="Closed dispatches with recorded actuals will appear here."
            />
          )
        ) : null}
      </Panel>
    </section>
  );
}

function InsuranceWorkspace({
  policies,
  claims,
  vehicles,
  onPolicy,
  onClaim,
  onTransition,
}: {
  policies: InsurancePolicy[];
  claims: InsuranceClaim[];
  vehicles: Vehicle[];
  onPolicy: (policy: InsurancePolicy) => void;
  onClaim: (claim: InsuranceClaim) => void;
  onTransition: (
    id: Id,
    status: InsuranceClaim["status"],
    patch?: Partial<InsuranceClaim>,
  ) => string | undefined;
}) {
  const [tab, setTab] = useState<"policies" | "claims">("policies");
  const [query, setQuery] = useState("");
  const [selectedPolicyId, setSelectedPolicyId] = useState(
    policies[0]?.id ?? "",
  );
  const [selectedClaimId, setSelectedClaimId] = useState(claims[0]?.id ?? "");
  const [modal, setModal] = useState<"policy" | "claim" | undefined>();
  const [errors, setErrors] = useState<string[]>([]);
  const selectedPolicy = policies.find(
    (policy) => policy.id === selectedPolicyId,
  );
  const selectedClaim = claims.find((claim) => claim.id === selectedClaimId);
  const openClaims = claims.filter(
    (claim) => !["closed", "denied"].includes(claim.status),
  );
  const activePremium = policies
    .filter((policy) => policy.status === "active")
    .reduce((sum, policy) => sum + policy.annualPremium, 0);
  const outstandingReserve = openClaims.reduce(
    (sum, claim) => sum + Math.max(0, claim.reserveAmount - claim.paidAmount),
    0,
  );
  const expiring = policies.filter((policy) => {
    const remaining = new Date(policy.endsAt).getTime() - Date.now();
    return (
      policy.status === "active" &&
      remaining >= 0 &&
      remaining <= 60 * 86_400_000
    );
  });
  const visiblePolicies = policies.filter((policy) =>
    normalize(
      `${policy.number} ${policy.provider} ${policy.coverageType}`,
    ).includes(normalize(query)),
  );
  const visibleClaims = claims.filter((claim) =>
    normalize(
      `${claim.description} ${claim.externalReference ?? ""} ${claim.status}`,
    ).includes(normalize(query)),
  );

  useEffect(() => {
    if (!selectedPolicyId && policies[0]) setSelectedPolicyId(policies[0].id);
    if (!selectedClaimId && claims[0]) setSelectedClaimId(claims[0].id);
  }, [claims, policies, selectedClaimId, selectedPolicyId]);

  const savePolicy = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const number = String(data.get("number") ?? "").trim();
    const provider = String(data.get("provider") ?? "").trim();
    const startsAt = toIso(data.get("startsAt"));
    const endsAt = toIso(data.get("endsAt"));
    const limit = amount(data.get("limit"));
    const deductible = amount(data.get("deductible"));
    const premium = amount(data.get("premium"));
    const vehicleIds = data.getAll("vehicleIds").map(String);
    const nextErrors = [
      ...(!number ? ["Policy number is required."] : []),
      ...(policies.some(
        (policy) => normalize(policy.number) === normalize(number),
      )
        ? ["Policy number must be unique."]
        : []),
      ...(!provider ? ["Provider is required."] : []),
      ...(endsAt <= startsAt ? ["Policy end must follow start."] : []),
      ...(!vehicleIds.length ? ["Endorse at least one vehicle."] : []),
      ...(!Number.isFinite(limit) || limit <= 0
        ? ["Coverage limit must be positive."]
        : []),
      ...(!Number.isFinite(deductible) || deductible < 0
        ? ["Deductible cannot be negative."]
        : []),
      ...(!Number.isFinite(premium) || premium <= 0
        ? ["Annual premium must be positive."]
        : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    const policy: InsurancePolicy = {
      id: crypto.randomUUID(),
      number,
      provider,
      startsAt,
      endsAt,
      coverageType: data.get("coverageType") as InsurancePolicy["coverageType"],
      vehicleIds,
      limit,
      deductible,
      annualPremium: premium,
      status: data.get("status") as InsurancePolicy["status"],
      brokerEmail: String(data.get("brokerEmail") ?? "").trim() || undefined,
    };
    onPolicy(policy);
    setSelectedPolicyId(policy.id);
    setModal(undefined);
  };

  const saveClaim = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const policyId = String(data.get("policyId"));
    const vehicleId = String(data.get("vehicleId"));
    const occurredAt = toIso(data.get("occurredAt"));
    const description = String(data.get("description") ?? "").trim();
    const claimedAmount = amount(data.get("claimedAmount"));
    const policy = policies.find((candidate) => candidate.id === policyId);
    const coverage = policy
      ? assessPolicyCoverage(policy, vehicleId, occurredAt)
      : { covered: false, reasons: ["Select a policy."] };
    const nextErrors = [
      ...(!policyId ? ["Policy is required."] : []),
      ...(!vehicleId ? ["Vehicle is required."] : []),
      ...(!description ? ["Incident description is required."] : []),
      ...(!Number.isFinite(claimedAmount) || claimedAmount <= 0
        ? ["Claimed amount must be positive."]
        : []),
      ...(!coverage.covered ? coverage.reasons : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length || !policy) return;
    const claim: InsuranceClaim = {
      id: crypto.randomUUID(),
      policyId,
      vehicleId,
      occurredAt,
      reportedAt: now(),
      description,
      claimedAmount,
      deductible: policy.deductible,
      reserveAmount: 0,
      paidAmount: 0,
      status: "draft",
      adjuster: String(data.get("adjuster") ?? "").trim() || undefined,
      externalReference:
        String(data.get("externalReference") ?? "").trim() || undefined,
      documents: [],
    };
    onClaim(claim);
    setSelectedClaimId(claim.id);
    setModal(undefined);
  };

  const transition = (
    status: InsuranceClaim["status"],
    patch?: Partial<InsuranceClaim>,
  ) => {
    if (!selectedClaim) return;
    const message = onTransition(selectedClaim.id, status, patch);
    setErrors(message ? [message] : []);
  };

  return (
    <>
      <div className="metrics-grid">
        <SummaryCard
          icon={<ShieldCheck />}
          label="Active policies"
          value={policies.filter((policy) => policy.status === "active").length}
          note={`${expiring.length} expiring within 60 days`}
        />
        <SummaryCard
          icon={<WalletCards />}
          label="Annual premium"
          value={money(activePremium)}
          note="Current active policy portfolio"
          tone="green"
        />
        <SummaryCard
          icon={<FileText />}
          label="Open claims"
          value={openClaims.length}
          note={`${claims.filter((claim) => claim.status === "investigating").length} under investigation`}
          tone="amber"
        />
        <SummaryCard
          icon={<CircleDollarSign />}
          label="Outstanding reserve"
          value={money(outstandingReserve)}
          note="Reserved less payments issued"
          tone="red"
        />
      </div>
      <div className="advanced-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "policies"}
          className={tab === "policies" ? "active" : ""}
          onClick={() => setTab("policies")}
        >
          Policies
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "claims"}
          className={tab === "claims" ? "active" : ""}
          onClick={() => setTab("claims")}
        >
          Claims
        </button>
      </div>
      <div className="toolbar">
        <SearchBox
          label={`Search ${tab}`}
          value={query}
          onChange={setQuery}
          placeholder={`Search ${tab}…`}
        />
        <button
          type="button"
          className="button primary"
          onClick={() => {
            setErrors([]);
            setModal(tab === "policies" ? "policy" : "claim");
          }}
        >
          <Plus size={16} />
          New {tab === "policies" ? "policy" : "claim"}
        </button>
      </div>
      {tab === "policies" ? (
        <div className="advanced-two-column">
          <Panel
            title="Policy register"
            note={`${visiblePolicies.length} matching policies`}
          >
            {visiblePolicies.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Policy</th>
                      <th>Coverage</th>
                      <th>Term</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePolicies.map((policy) => (
                      <tr
                        key={policy.id}
                        onClick={() => setSelectedPolicyId(policy.id)}
                      >
                        <td>
                          <strong>{policy.number}</strong>
                          <span>{policy.provider}</span>
                        </td>
                        <td>
                          <strong>{labelize(policy.coverageType)}</strong>
                          <span>{money(policy.limit)} limit</span>
                        </td>
                        <td>
                          <strong>{shortDate(policy.endsAt)}</strong>
                          <span>{policy.vehicleIds.length} vehicles</span>
                        </td>
                        <td>
                          <Pill value={policy.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={<ShieldCheck />}
                title={policies.length ? "No policies match" : "No policies"}
                detail={
                  policies.length
                    ? "Try a broader policy search."
                    : "Add a policy to track endorsed vehicles and coverage."
                }
              />
            )}
          </Panel>
          <Panel
            title={selectedPolicy?.number ?? "Policy detail"}
            note={selectedPolicy?.provider ?? "Select a policy"}
          >
            {selectedPolicy ? (
              <div className="cost-summary">
                <div>
                  <span>Coverage</span>
                  <strong>
                    {labelize(selectedPolicy.coverageType)} ·{" "}
                    {money(selectedPolicy.limit)}
                  </strong>
                </div>
                <div>
                  <span>Deductible</span>
                  <strong>{money(selectedPolicy.deductible)}</strong>
                </div>
                <div>
                  <span>Annual premium</span>
                  <strong>{money(selectedPolicy.annualPremium)}</strong>
                </div>
                <div>
                  <span>Term</span>
                  <strong>
                    {shortDate(selectedPolicy.startsAt)} –{" "}
                    {shortDate(selectedPolicy.endsAt)}
                  </strong>
                </div>
                <div>
                  <span>Endorsed fleet</span>
                  <strong>
                    {selectedPolicy.vehicleIds
                      .map(
                        (id) =>
                          vehicles.find((vehicle) => vehicle.id === id)
                            ?.unitNumber ?? id,
                      )
                      .join(", ")}
                  </strong>
                </div>
                <div>
                  <span>Broker contact</span>
                  <strong>
                    {selectedPolicy.brokerEmail ?? "Not recorded"}
                  </strong>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<FileText />}
                title="Select a policy"
                detail="Coverage limits, costs, and vehicle endorsements appear here."
              />
            )}
          </Panel>
        </div>
      ) : (
        <div className="advanced-two-column">
          <Panel
            title="Claims queue"
            note={`${visibleClaims.length} matching claims`}
          >
            {visibleClaims.length ? (
              <div className="asset-list">
                {visibleClaims.map((claim) => {
                  const vehicle = vehicles.find(
                    (item) => item.id === claim.vehicleId,
                  );
                  return (
                    <button
                      type="button"
                      key={claim.id}
                      className={
                        selectedClaim?.id === claim.id ? "selected" : ""
                      }
                      onClick={() => {
                        setSelectedClaimId(claim.id);
                        setErrors([]);
                      }}
                    >
                      <span className="status-icon">
                        <FileText size={17} />
                      </span>
                      <div>
                        <strong>
                          {claim.externalReference ?? "Draft claim"}
                        </strong>
                        <small>
                          {vehicle?.unitNumber ?? "Unknown vehicle"} ·{" "}
                          {money(claim.claimedAmount)}
                        </small>
                      </div>
                      <Pill value={claim.status} />
                      <ChevronRight size={16} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={<FileText />}
                title={claims.length ? "No claims match" : "No claims"}
                detail={
                  claims.length
                    ? "Try a broader claims search."
                    : "Create a claim after verifying policy coverage."
                }
              />
            )}
          </Panel>
          <Panel
            title={selectedClaim?.externalReference ?? "Claim detail"}
            note={
              selectedClaim
                ? `Reported ${shortDate(selectedClaim.reportedAt)}`
                : "Select a claim to manage its lifecycle"
            }
          >
            {selectedClaim ? (
              <div className="workflow-form">
                <ErrorSummary errors={errors} />
                <div className="cost-summary">
                  <div>
                    <span>Status</span>
                    <Pill value={selectedClaim.status} />
                  </div>
                  <div>
                    <span>Claimed</span>
                    <strong>{money(selectedClaim.claimedAmount)}</strong>
                  </div>
                  <div>
                    <span>Reserve / paid</span>
                    <strong>
                      {money(selectedClaim.reserveAmount)} /{" "}
                      {money(selectedClaim.paidAmount)}
                    </strong>
                  </div>
                  <div>
                    <span>Estimated net exposure</span>
                    <strong>{money(claimNetCost(selectedClaim))}</strong>
                  </div>
                </div>
                <p>{selectedClaim.description}</p>
                <div className="persistent-actions">
                  {selectedClaim.status === "draft" ? (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => transition("submitted")}
                    >
                      Submit claim
                    </button>
                  ) : null}
                  {selectedClaim.status === "submitted" ? (
                    <>
                      <button
                        type="button"
                        className="button primary"
                        onClick={() => transition("investigating")}
                      >
                        Begin investigation
                      </button>
                      <button
                        type="button"
                        className="button danger"
                        onClick={() => transition("denied")}
                      >
                        Deny
                      </button>
                    </>
                  ) : null}
                  {selectedClaim.status === "investigating" ? (
                    <>
                      <label className="workflow-field">
                        <span>Reserve amount</span>
                        <input
                          id="claim-reserve"
                          type="number"
                          min="0.01"
                          step="0.01"
                          defaultValue={selectedClaim.reserveAmount || ""}
                        />
                      </label>
                      <button
                        type="button"
                        className="button primary"
                        onClick={() => {
                          const input = document.getElementById(
                            "claim-reserve",
                          ) as HTMLInputElement | null;
                          transition("approved", {
                            reserveAmount: Number(input?.value ?? 0),
                          });
                        }}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="button danger"
                        onClick={() => transition("denied")}
                      >
                        Deny
                      </button>
                    </>
                  ) : null}
                  {selectedClaim.status === "approved" ? (
                    <>
                      <label className="workflow-field">
                        <span>Paid amount</span>
                        <input
                          id="claim-payment"
                          type="number"
                          min="0.01"
                          step="0.01"
                          max={selectedClaim.reserveAmount}
                        />
                      </label>
                      <button
                        type="button"
                        className="button primary"
                        onClick={() => {
                          const input = document.getElementById(
                            "claim-payment",
                          ) as HTMLInputElement | null;
                          transition("paid", {
                            paidAmount: Number(input?.value ?? 0),
                          });
                        }}
                      >
                        Record payment
                      </button>
                    </>
                  ) : null}
                  {["paid", "denied"].includes(selectedClaim.status) ? (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => transition("closed")}
                    >
                      Close claim
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<FileText />}
                title="Select a claim"
                detail="Reserve, payment, exposure, and valid next actions appear here."
              />
            )}
          </Panel>
        </div>
      )}
      {modal === "policy" ? (
        <Modal
          title="Add insurance policy"
          detail="Register coverage and explicitly endorse fleet vehicles."
          onClose={() => setModal(undefined)}
        >
          <form className="workflow-form" onSubmit={savePolicy}>
            <ErrorSummary errors={errors} />
            <div className="workflow-form-grid">
              <Field label="Policy number">
                <input name="number" autoFocus />
              </Field>
              <Field label="Provider">
                <input name="provider" />
              </Field>
              <Field label="Coverage type">
                <select name="coverageType">
                  <option value="liability">Liability</option>
                  <option value="collision">Collision</option>
                  <option value="comprehensive">Comprehensive</option>
                  <option value="cargo">Cargo</option>
                  <option value="roadside">Roadside</option>
                </select>
              </Field>
              <Field label="Status">
                <select name="status" defaultValue="active">
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="expired">Expired</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </Field>
              <Field label="Starts">
                <input
                  name="startsAt"
                  type="date"
                  defaultValue={now().slice(0, 10)}
                />
              </Field>
              <Field label="Ends">
                <input name="endsAt" type="date" />
              </Field>
              <Field label="Coverage limit">
                <input name="limit" type="number" min="0.01" step="0.01" />
              </Field>
              <Field label="Deductible">
                <input name="deductible" type="number" min="0" step="0.01" />
              </Field>
              <Field label="Annual premium">
                <input name="premium" type="number" min="0.01" step="0.01" />
              </Field>
              <Field label="Broker email" hint="Optional">
                <input name="brokerEmail" type="email" />
              </Field>
            </div>
            <fieldset>
              <legend>Endorsed vehicles</legend>
              {vehicles.length ? (
                vehicles.map((vehicle) => (
                  <label key={vehicle.id}>
                    <input
                      type="checkbox"
                      name="vehicleIds"
                      value={vehicle.id}
                    />
                    {vehicleDisplayName(vehicle)}
                  </label>
                ))
              ) : (
                <p>No vehicles are available in the fleet repository.</p>
              )}
            </fieldset>
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setModal(undefined)}
              >
                Cancel
              </button>
              <button className="button primary">Save policy</button>
            </footer>
          </form>
        </Modal>
      ) : null}
      {modal === "claim" ? (
        <Modal
          title="Open insurance claim"
          detail="Coverage is verified against policy term, status, and vehicle endorsement."
          onClose={() => setModal(undefined)}
        >
          <form className="workflow-form" onSubmit={saveClaim}>
            <ErrorSummary errors={errors} />
            <div className="workflow-form-grid">
              <Field label="Policy">
                <select name="policyId" defaultValue="">
                  <option value="">Select policy</option>
                  {policies.map((policy) => (
                    <option key={policy.id} value={policy.id}>
                      {policy.number} · {policy.provider}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Vehicle">
                <select name="vehicleId" defaultValue="">
                  <option value="">Select vehicle</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicleDisplayName(vehicle)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Occurred">
                <input
                  name="occurredAt"
                  type="datetime-local"
                  defaultValue={localInputValue()}
                />
              </Field>
              <Field label="Claimed amount">
                <input
                  name="claimedAmount"
                  type="number"
                  min="0.01"
                  step="0.01"
                />
              </Field>
              <Field label="External reference" hint="Optional">
                <input name="externalReference" />
              </Field>
              <Field label="Adjuster" hint="Optional">
                <input name="adjuster" />
              </Field>
            </div>
            <Field label="Incident description">
              <textarea name="description" rows={4} />
            </Field>
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setModal(undefined)}
              >
                Cancel
              </button>
              <button
                className="button primary"
                disabled={!policies.length || !vehicles.length}
              >
                Verify and create
              </button>
            </footer>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function CostWorkspace({
  rules,
  allocations,
  ledger,
  centers,
  budgets,
  vehicles,
  onRule,
  onAllocate,
}: {
  rules: AllocationRule[];
  allocations: AllocatedCost[];
  ledger: CostLedgerEntry[];
  centers: CostCenter[];
  budgets: Budget[];
  vehicles: Vehicle[];
  onRule: (rule: AllocationRule) => void;
  onAllocate: (allocations: AllocatedCost[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [selectedEntryId, setSelectedEntryId] = useState(ledger[0]?.id ?? "");
  const [showRule, setShowRule] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const selected = ledger.find((entry) => entry.id === selectedEntryId);
  const selectedVehicle = vehicles.find(
    (vehicle) => vehicle.id === selected?.vehicleId,
  );
  const visible = ledger.filter((entry) => {
    const matchesQuery = normalize(
      `${entry.description} ${entry.sourceType} ${entry.sourceId}`,
    ).includes(normalize(query));
    return matchesQuery && (category === "all" || entry.category === category);
  });
  const positions = budgets.map((budget) => ({
    budget,
    position: budgetPosition(budget),
    center: centers.find((center) => center.id === budget.costCenterId),
  }));
  const totalBudget = budgets.reduce((sum, budget) => sum + budget.amount, 0);
  const totalConsumed = budgets.reduce(
    (sum, budget) => sum + budget.committed + budget.actual,
    0,
  );
  const unallocated = ledger.filter(
    (entry) =>
      !allocations.some((allocation) => allocation.sourceEntryId === entry.id),
  );
  const atRisk = positions.filter(
    ({ position }) => position.overBudget || position.percentConsumed >= 85,
  );

  useEffect(() => {
    if (!selectedEntryId && ledger[0]) setSelectedEntryId(ledger[0].id);
  }, [ledger, selectedEntryId]);

  const saveRule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const method = data.get("method") as AllocationRule["method"];
    const costCenterIds = data.getAll("costCenterIds").map(String);
    const percentages = Object.fromEntries(
      costCenterIds.map((id) => [id, amount(data.get(`percent-${id}`))]),
    );
    const percentageTotal = Object.values(percentages).reduce(
      (sum, value) => sum + value,
      0,
    );
    const nextErrors = [
      ...(!name ? ["Rule name is required."] : []),
      ...(!costCenterIds.length ? ["Choose at least one cost center."] : []),
      ...(method === "vehicle" && Math.abs(percentageTotal - 100) > 0.001
        ? ["Vehicle allocation percentages must total 100%."]
        : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    onRule({
      id: crypto.randomUUID(),
      name,
      sourceCategory: data.get("sourceCategory") as CostLedgerEntry["category"],
      method,
      costCenterIds,
      percentages: method === "vehicle" ? percentages : undefined,
      active: true,
    });
    setShowRule(false);
  };

  const runAllocation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    const rule = rules.find((item) => item.id === String(data.get("ruleId")));
    if (!rule) {
      setErrors(["Select an allocation rule."]);
      return;
    }
    const distancesByCenter = Object.fromEntries(
      centers.map((center) => [
        center.id,
        amount(data.get(`distance-${center.id}`)),
      ]),
    );
    try {
      const result = allocateCost(selected, rule, centers, {
        vehicleDepartment: selectedVehicle?.department,
        distancesByCenter,
      });
      if (!result.length) {
        setErrors([
          "Rule is inactive or its source category does not match this entry.",
        ]);
        return;
      }
      onAllocate(result);
      setErrors([]);
    } catch (error) {
      setErrors([
        error instanceof Error ? error.message : "Allocation could not run.",
      ]);
    }
  };

  return (
    <>
      <div className="metrics-grid">
        <SummaryCard
          icon={<WalletCards />}
          label="Approved budget"
          value={money(totalBudget)}
          note={`${budgets.length} budget lines across ${centers.length} cost centers`}
        />
        <SummaryCard
          icon={<Gauge />}
          label="Consumed"
          value={money(totalConsumed)}
          note={
            totalBudget
              ? `${((totalConsumed / totalBudget) * 100).toFixed(1)}% of approved budget`
              : "No budget baseline"
          }
          tone="green"
        />
        <SummaryCard
          icon={<AlertCircle />}
          label="At-risk budgets"
          value={atRisk.length}
          note="At least 85% consumed or over budget"
          tone="red"
        />
        <SummaryCard
          icon={<BriefcaseBusiness />}
          label="Unallocated entries"
          value={unallocated.length}
          note="Ledger costs awaiting cost-center allocation"
          tone="amber"
        />
      </div>
      <Panel
        title="Budget position"
        note="Actuals and commitments compared with approved amounts"
      >
        {positions.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cost center</th>
                  <th>Category / year</th>
                  <th>Budget</th>
                  <th>Committed</th>
                  <th>Actual</th>
                  <th>Available</th>
                  <th>Position</th>
                </tr>
              </thead>
              <tbody>
                {positions.map(({ budget, position, center }) => (
                  <tr key={budget.id}>
                    <td>
                      <strong>{center?.code ?? "Unknown"}</strong>
                      <span>{center?.name ?? budget.costCenterId}</span>
                    </td>
                    <td>
                      <strong>{labelize(budget.category)}</strong>
                      <span>FY {budget.fiscalYear}</span>
                    </td>
                    <td>{money(budget.amount)}</td>
                    <td>{money(budget.committed)}</td>
                    <td>{money(budget.actual)}</td>
                    <td>{money(position.available)}</td>
                    <td>
                      <Pill
                        value={
                          position.overBudget
                            ? "over budget"
                            : position.percentConsumed >= 85
                              ? "watch"
                              : "available"
                        }
                        tone={
                          position.overBudget
                            ? "danger"
                            : position.percentConsumed >= 85
                              ? "warning"
                              : "success"
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<WalletCards />}
            title="No budget data"
            detail="Create cost centers and budgets in the operations repository to monitor position here."
          />
        )}
      </Panel>
      <div className="toolbar">
        <SearchBox
          label="Search ledger"
          value={query}
          onChange={setQuery}
          placeholder="Description, source, or reference…"
        />
        <select
          aria-label="Filter ledger category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="all">All categories</option>
          <option value="fuel">Fuel</option>
          <option value="maintenance">Maintenance</option>
          <option value="insurance">Insurance</option>
          <option value="registration">Registration</option>
          <option value="lease">Lease</option>
          <option value="tax">Tax</option>
          <option value="depreciation">Depreciation</option>
        </select>
        <button
          type="button"
          className="button primary"
          onClick={() => {
            setErrors([]);
            setShowRule(true);
          }}
        >
          <Plus size={16} />
          Allocation rule
        </button>
      </div>
      <div className="advanced-two-column">
        <Panel
          title="Cost ledger"
          note={`${visible.length} matching entries · ${rules.length} active rules`}
        >
          {visible.length ? (
            <div className="asset-list">
              {visible.map((entry) => {
                const isAllocated = allocations.some(
                  (item) => item.sourceEntryId === entry.id,
                );
                return (
                  <button
                    type="button"
                    key={entry.id}
                    className={selected?.id === entry.id ? "selected" : ""}
                    onClick={() => {
                      setSelectedEntryId(entry.id);
                      setErrors([]);
                    }}
                  >
                    <span className="status-icon">
                      <CircleDollarSign size={17} />
                    </span>
                    <div>
                      <strong>{entry.description}</strong>
                      <small>
                        {shortDate(entry.occurredAt)} ·{" "}
                        {labelize(entry.category)}
                      </small>
                    </div>
                    <strong>{money(entry.amount)}</strong>
                    <Pill
                      value={isAllocated ? "allocated" : "pending"}
                      tone={isAllocated ? "success" : "warning"}
                    />
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<CircleDollarSign />}
              title={ledger.length ? "No ledger entries match" : "No costs"}
              detail={
                ledger.length
                  ? "Adjust the search or category filter."
                  : "Ledger entries from operational workflows appear here."
              }
            />
          )}
        </Panel>
        <Panel
          title={selected ? "Allocate ledger entry" : "Allocation detail"}
          note={
            selected
              ? `${selected.description} · ${money(selected.amount)}`
              : "Select a ledger cost"
          }
        >
          {selected ? (
            <form className="workflow-form" onSubmit={runAllocation}>
              <ErrorSummary errors={errors} />
              <div className="cost-summary">
                <div>
                  <span>Source</span>
                  <strong>
                    {selected.sourceType} · {selected.sourceId}
                  </strong>
                </div>
                <div>
                  <span>Vehicle department</span>
                  <strong>{selectedVehicle?.department ?? "Not linked"}</strong>
                </div>
              </div>
              <Field label="Allocation rule">
                <select name="ruleId" defaultValue="">
                  <option value="">Select rule</option>
                  {rules.map((rule) => (
                    <option key={rule.id} value={rule.id}>
                      {rule.name} · {labelize(rule.method)} ·{" "}
                      {labelize(rule.sourceCategory)}
                    </option>
                  ))}
                </select>
              </Field>
              <fieldset>
                <legend>Distance basis by cost center</legend>
                <p>
                  Used only by distance rules. Enter attributable kilometers.
                </p>
                {centers
                  .filter((center) => center.active)
                  .map((center) => (
                    <Field
                      key={center.id}
                      label={`${center.code} · ${center.name}`}
                    >
                      <input
                        name={`distance-${center.id}`}
                        type="number"
                        min="0"
                        step="0.1"
                        defaultValue="0"
                      />
                    </Field>
                  ))}
              </fieldset>
              {allocations.some(
                (allocation) => allocation.sourceEntryId === selected.id,
              ) ? (
                <div className="cost-summary">
                  {allocations
                    .filter(
                      (allocation) => allocation.sourceEntryId === selected.id,
                    )
                    .map((allocation) => (
                      <div key={allocation.costCenterId}>
                        <span>
                          {centers.find(
                            (center) => center.id === allocation.costCenterId,
                          )?.code ?? allocation.costCenterId}
                        </span>
                        <strong>
                          {money(allocation.amount)} · {allocation.explanation}
                        </strong>
                      </div>
                    ))}
                </div>
              ) : null}
              <footer>
                <button
                  className="button primary"
                  disabled={!rules.length || !centers.length}
                >
                  <BarChart3 size={16} />
                  Run allocation
                </button>
              </footer>
            </form>
          ) : (
            <EmptyState
              icon={<BarChart3 />}
              title="Select a cost"
              detail="Apply a rule and review the resulting cost-center split."
            />
          )}
        </Panel>
      </div>
      {showRule ? (
        <Modal
          title="Create allocation rule"
          detail="Connect one ledger category to active cost centers using a defensible basis."
          onClose={() => setShowRule(false)}
        >
          <form className="workflow-form" onSubmit={saveRule}>
            <ErrorSummary errors={errors} />
            <div className="workflow-form-grid">
              <Field label="Rule name">
                <input
                  name="name"
                  autoFocus
                  placeholder="Fleet fuel by distance"
                />
              </Field>
              <Field label="Source category">
                <select name="sourceCategory">
                  <option value="fuel">Fuel</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="insurance">Insurance</option>
                  <option value="registration">Registration</option>
                  <option value="lease">Lease</option>
                  <option value="tax">Tax</option>
                  <option value="depreciation">Depreciation</option>
                </select>
              </Field>
              <Field
                label="Method"
                hint="Vehicle uses explicit percentages; department finds one matching center"
              >
                <select name="method">
                  <option value="equal">Equal</option>
                  <option value="department">Department</option>
                  <option value="distance">Distance</option>
                  <option value="vehicle">Vehicle percentage</option>
                </select>
              </Field>
            </div>
            <fieldset>
              <legend>Eligible cost centers</legend>
              {centers.length ? (
                centers.map((center) => (
                  <div key={center.id} className="list-row">
                    <label className="grow">
                      <input
                        type="checkbox"
                        name="costCenterIds"
                        value={center.id}
                        disabled={!center.active}
                      />
                      <strong>
                        {center.code} · {center.name}
                      </strong>
                      <span>
                        {center.department} ·{" "}
                        {center.active ? "Active" : "Inactive"}
                      </span>
                    </label>
                    <label className="workflow-field">
                      <span>Vehicle %</span>
                      <input
                        name={`percent-${center.id}`}
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        defaultValue="0"
                        disabled={!center.active}
                      />
                    </label>
                  </div>
                ))
              ) : (
                <p>No cost centers are available.</p>
              )}
            </fieldset>
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setShowRule(false)}
              >
                Cancel
              </button>
              <button
                className="button primary"
                disabled={!centers.some((center) => center.active)}
              >
                Save rule
              </button>
            </footer>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function ComplianceWorkspace({
  documents,
  renewals,
  vehicles,
  onPlan,
  onTask,
  onDocument,
}: {
  documents: ComplianceDocument[];
  renewals: RenewalTask[];
  vehicles: Vehicle[];
  onPlan: (tasks: RenewalTask[]) => void;
  onTask: (task: RenewalTask) => void;
  onDocument: (document: ComplianceDocument) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("attention");
  const [owner, setOwner] = useState("Compliance Coordinator");
  const [selectedTaskId, setSelectedTaskId] = useState(renewals[0]?.id ?? "");
  const [showDocument, setShowDocument] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const selectedTask = renewals.find((task) => task.id === selectedTaskId);
  const selectedDocument = documents.find(
    (document) => document.id === selectedTask?.documentId,
  );
  const visible = documents.filter((document) => {
    const vehicle = vehicles.find(
      (candidate) => candidate.id === document.vehicleId,
    );
    const matchesQuery = normalize(
      `${document.name} ${document.documentNumber ?? ""} ${document.issuer ?? ""} ${vehicle?.unitNumber ?? ""}`,
    ).includes(normalize(query));
    const matchesStatus =
      status === "all" ||
      (status === "attention" &&
        ["due-soon", "expired", "missing"].includes(document.status)) ||
      document.status === status;
    return matchesQuery && matchesStatus;
  });
  const overdueTasks = renewals.filter(
    (task) =>
      !["received", "cancelled"].includes(task.status) && task.dueAt < now(),
  );
  const expiringDocuments = documents.filter((document) =>
    ["due-soon", "expired", "missing"].includes(document.status),
  );

  useEffect(() => {
    if (!selectedTaskId && renewals[0]) setSelectedTaskId(renewals[0].id);
  }, [renewals, selectedTaskId]);

  const generatePlan = () => {
    if (!owner.trim()) {
      setErrors(["Renewal owner is required."]);
      return;
    }
    const tasks = planRenewals(documents, renewals, owner.trim());
    onPlan(tasks);
    setErrors(
      tasks.length
        ? []
        : ["No eligible expirations were found in the next 180 days."],
    );
    if (tasks[0]) setSelectedTaskId(tasks[0].id);
  };

  const submitTask = () => {
    if (!selectedTask || selectedTask.status !== "planned") return;
    onTask({
      ...selectedTask,
      status: "submitted",
      submittedAt: now(),
    });
    setErrors([]);
  };

  const receiveReplacement = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTask || !selectedDocument) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const number = String(data.get("number") ?? "").trim();
    const issuedAt = toIso(data.get("issuedAt"));
    const expiresAt = toIso(data.get("expiresAt"));
    const nextErrors = [
      ...(!name ? ["Replacement document name is required."] : []),
      ...(!number ? ["Document number is required."] : []),
      ...(expiresAt <= issuedAt ? ["Expiration must follow issue date."] : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    const replacement: ComplianceDocument = {
      id: crypto.randomUUID(),
      vehicleId: selectedTask.vehicleId,
      kind: selectedDocument.kind,
      name,
      documentNumber: number,
      issuer: String(data.get("issuer") ?? "").trim() || undefined,
      issuedAt,
      expiresAt,
      reminderDays: selectedDocument.reminderDays.length
        ? selectedDocument.reminderDays
        : [90, 30, 7],
      fileName: String(data.get("fileName") ?? "").trim() || undefined,
      status: "valid",
      note: `Replacement for ${selectedDocument.name}`,
    };
    try {
      const completed = completeRenewal(selectedTask, replacement, now());
      onDocument(replacement);
      onTask(completed);
      setErrors([]);
    } catch (error) {
      setErrors([
        error instanceof Error ? error.message : "Renewal could not complete.",
      ]);
    }
  };

  const saveDocument = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const expiresValue = String(data.get("expiresAt") ?? "");
    const reminderDays = String(data.get("reminderDays") ?? "")
      .split(",")
      .map(Number)
      .filter((value) => Number.isInteger(value) && value >= 0);
    const nextErrors = [
      ...(!name ? ["Document name is required."] : []),
      ...(!reminderDays.length
        ? ["Enter at least one non-negative reminder day."]
        : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    onDocument({
      id: crypto.randomUUID(),
      vehicleId: String(data.get("vehicleId") ?? "") || undefined,
      kind: data.get("kind") as ComplianceDocument["kind"],
      name,
      documentNumber:
        String(data.get("documentNumber") ?? "").trim() || undefined,
      issuer: String(data.get("issuer") ?? "").trim() || undefined,
      issuedAt: String(data.get("issuedAt") ?? "")
        ? toIso(data.get("issuedAt"))
        : undefined,
      expiresAt: expiresValue ? toIso(data.get("expiresAt")) : undefined,
      reminderDays,
      status: data.get("status") as ComplianceDocument["status"],
      fileName: String(data.get("fileName") ?? "").trim() || undefined,
      note: String(data.get("note") ?? "").trim() || undefined,
    });
    setShowDocument(false);
  };

  return (
    <>
      <div className="metrics-grid">
        <SummaryCard
          icon={<FileCheck2 />}
          label="Documents"
          value={documents.length}
          note={`${documents.filter((document) => document.status === "valid").length} currently valid`}
        />
        <SummaryCard
          icon={<CalendarClock />}
          label="Needs attention"
          value={expiringDocuments.length}
          note="Due soon, expired, or recorded missing"
          tone="amber"
        />
        <SummaryCard
          icon={<ClipboardCheck />}
          label="Open renewals"
          value={
            renewals.filter(
              (task) => !["received", "cancelled"].includes(task.status),
            ).length
          }
          note={`${renewals.filter((task) => task.status === "submitted").length} awaiting receipt`}
          tone="green"
        />
        <SummaryCard
          icon={<AlertCircle />}
          label="Overdue tasks"
          value={overdueTasks.length}
          note="Past due and not yet received"
          tone="red"
        />
      </div>
      <Panel
        title="Renewal planning"
        note="Generate one open task per eligible expiring document"
        action={
          <button
            type="button"
            className="button primary"
            onClick={generatePlan}
          >
            <RefreshCcw size={16} />
            Plan next 180 days
          </button>
        }
      >
        <ErrorSummary errors={errors} />
        <div className="toolbar">
          <label className="workflow-field">
            <span>Default owner</span>
            <input
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
            />
          </label>
          <SearchBox
            label="Search compliance documents"
            value={query}
            onChange={setQuery}
            placeholder="Document, number, issuer, or unit…"
          />
          <select
            aria-label="Filter document status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="attention">Needs attention</option>
            <option value="all">All statuses</option>
            <option value="valid">Valid</option>
            <option value="due-soon">Due soon</option>
            <option value="expired">Expired</option>
            <option value="missing">Missing</option>
          </select>
          <button
            type="button"
            className="button"
            onClick={() => {
              setErrors([]);
              setShowDocument(true);
            }}
          >
            <Plus size={16} />
            Add document
          </button>
        </div>
        {visible.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Vehicle</th>
                  <th>Issuer</th>
                  <th>Expiration</th>
                  <th>Reminders</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((document) => (
                  <tr key={document.id}>
                    <td>
                      <strong>{document.name}</strong>
                      <span>
                        {document.documentNumber ?? "No number"} ·{" "}
                        {labelize(document.kind)}
                      </span>
                    </td>
                    <td>
                      {vehicles.find(
                        (vehicle) => vehicle.id === document.vehicleId,
                      )?.unitNumber ?? "Organization"}
                    </td>
                    <td>{document.issuer ?? "—"}</td>
                    <td>
                      {document.expiresAt
                        ? shortDate(document.expiresAt)
                        : "No expiration"}
                    </td>
                    <td>
                      {document.reminderDays.length
                        ? document.reminderDays.join(", ") + " days"
                        : "None"}
                    </td>
                    <td>
                      <Pill value={document.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<FileCheck2 />}
            title={
              documents.length
                ? "No documents match"
                : "No compliance documents"
            }
            detail={
              documents.length
                ? "Adjust the search or status filter."
                : "Add registrations, permits, insurance certificates, and inspections."
            }
          />
        )}
      </Panel>
      <div className="advanced-two-column">
        <Panel
          title="Renewal queue"
          note={`${renewals.length} planned, submitted, or completed tasks`}
        >
          {renewals.length ? (
            <div className="asset-list">
              {[...renewals]
                .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
                .map((task) => {
                  const document = documents.find(
                    (item) => item.id === task.documentId,
                  );
                  return (
                    <button
                      type="button"
                      key={task.id}
                      className={selectedTask?.id === task.id ? "selected" : ""}
                      onClick={() => {
                        setSelectedTaskId(task.id);
                        setErrors([]);
                      }}
                    >
                      <span
                        className={`status-icon ${task.dueAt < now() && !["received", "cancelled"].includes(task.status) ? "critical" : ""}`}
                      >
                        <CalendarClock size={17} />
                      </span>
                      <div>
                        <strong>{document?.name ?? "Unknown document"}</strong>
                        <small>
                          Due {shortDate(task.dueAt)} · {task.owner}
                        </small>
                      </div>
                      <Pill value={task.status} />
                      <ChevronRight size={16} />
                    </button>
                  );
                })}
            </div>
          ) : (
            <EmptyState
              icon={<CalendarClock />}
              title="No renewal tasks"
              detail="Generate a plan from documents expiring within 180 days."
            />
          )}
        </Panel>
        <Panel
          title={selectedDocument?.name ?? "Renewal detail"}
          note={
            selectedTask
              ? `Due ${shortDate(selectedTask.dueAt)} · ${selectedTask.owner}`
              : "Select a renewal task"
          }
        >
          {selectedTask && selectedDocument ? (
            <div className="workflow-form">
              <div className="cost-summary">
                <div>
                  <span>Document</span>
                  <strong>
                    {selectedDocument.documentNumber ?? "No number"} ·{" "}
                    {labelize(selectedDocument.kind)}
                  </strong>
                </div>
                <div>
                  <span>Vehicle</span>
                  <strong>
                    {vehicles.find(
                      (vehicle) => vehicle.id === selectedTask.vehicleId,
                    )?.unitNumber ?? "Organization"}
                  </strong>
                </div>
                <div>
                  <span>Workflow status</span>
                  <Pill value={selectedTask.status} />
                </div>
              </div>
              {selectedTask.status === "planned" ? (
                <button
                  type="button"
                  className="button primary"
                  onClick={submitTask}
                >
                  <ArrowRight size={16} />
                  Mark submitted
                </button>
              ) : null}
              {selectedTask.status === "submitted" ? (
                <form onSubmit={receiveReplacement}>
                  <h3>Receive replacement document</h3>
                  <div className="workflow-form-grid">
                    <Field label="Document name">
                      <input name="name" defaultValue={selectedDocument.name} />
                    </Field>
                    <Field label="Document number">
                      <input name="number" />
                    </Field>
                    <Field label="Issuer">
                      <input
                        name="issuer"
                        defaultValue={selectedDocument.issuer}
                      />
                    </Field>
                    <Field label="Issued">
                      <input
                        name="issuedAt"
                        type="date"
                        defaultValue={now().slice(0, 10)}
                      />
                    </Field>
                    <Field label="Expires">
                      <input name="expiresAt" type="date" />
                    </Field>
                    <Field label="File name" hint="Metadata only">
                      <input
                        name="fileName"
                        placeholder="registration-2027.pdf"
                      />
                    </Field>
                  </div>
                  <button className="button primary">
                    <FileCheck2 size={16} />
                    Receive and complete
                  </button>
                </form>
              ) : null}
              {selectedTask.status === "received" ? (
                <div className="banner" role="status">
                  <Check size={16} />
                  Replacement received{" "}
                  {selectedTask.receivedAt
                    ? shortDate(selectedTask.receivedAt)
                    : ""}
                  .
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              icon={<ClipboardCheck />}
              title="Select a renewal"
              detail="Submit the task, then receive a validated replacement document."
            />
          )}
        </Panel>
      </div>
      {showDocument ? (
        <Modal
          title="Add compliance document"
          detail="Store structured metadata used by status queues and renewal planning."
          onClose={() => setShowDocument(false)}
        >
          <form className="workflow-form" onSubmit={saveDocument}>
            <ErrorSummary errors={errors} />
            <div className="workflow-form-grid">
              <Field label="Document name">
                <input name="name" autoFocus />
              </Field>
              <Field label="Kind">
                <select name="kind">
                  <option value="registration">Registration</option>
                  <option value="insurance">Insurance</option>
                  <option value="inspection-certificate">
                    Inspection certificate
                  </option>
                  <option value="permit">Permit</option>
                  <option value="emissions">Emissions</option>
                  <option value="lease">Lease</option>
                  <option value="other">Other</option>
                </select>
              </Field>
              <Field label="Vehicle" hint="Leave organization-wide if blank">
                <select name="vehicleId" defaultValue="">
                  <option value="">Organization-wide</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicleDisplayName(vehicle)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Status">
                <select name="status" defaultValue="valid">
                  <option value="valid">Valid</option>
                  <option value="due-soon">Due soon</option>
                  <option value="expired">Expired</option>
                  <option value="missing">Missing</option>
                </select>
              </Field>
              <Field label="Document number" hint="Optional">
                <input name="documentNumber" />
              </Field>
              <Field label="Issuer" hint="Optional">
                <input name="issuer" />
              </Field>
              <Field label="Issued" hint="Optional">
                <input name="issuedAt" type="date" />
              </Field>
              <Field label="Expires" hint="Optional">
                <input name="expiresAt" type="date" />
              </Field>
              <Field
                label="Reminder days"
                hint="Comma-separated days before expiration"
              >
                <input name="reminderDays" defaultValue="90, 30, 7" />
              </Field>
              <Field label="File name" hint="Metadata only">
                <input name="fileName" />
              </Field>
            </div>
            <Field label="Notes" hint="Optional">
              <textarea name="note" rows={3} />
            </Field>
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setShowDocument(false)}
              >
                Cancel
              </button>
              <button className="button primary">Add document</button>
            </footer>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function IntegrationsWorkspace({
  endpoints,
  runs,
  onEndpoint,
  onEndpointStatus,
  onRun,
}: {
  endpoints: IntegrationEndpoint[];
  runs: IntegrationRun[];
  onEndpoint: (endpoint: IntegrationEndpoint) => void;
  onEndpointStatus: (id: Id, status: IntegrationEndpoint["status"]) => void;
  onRun: (run: IntegrationRun) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedEndpointId, setSelectedEndpointId] = useState(
    endpoints[0]?.id ?? "",
  );
  const [selectedRunId, setSelectedRunId] = useState(runs[0]?.id ?? "");
  const [showEndpoint, setShowEndpoint] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const selectedEndpoint = endpoints.find(
    (endpoint) => endpoint.id === selectedEndpointId,
  );
  const selectedRun = runs.find((run) => run.id === selectedRunId);
  const visible = endpoints.filter((endpoint) => {
    const matchesQuery = normalize(
      `${endpoint.name} ${endpoint.kind} ${endpoint.direction}`,
    ).includes(normalize(query));
    return matchesQuery && (status === "all" || endpoint.status === status);
  });
  const recentRuns = [...runs].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt),
  );
  const failedRuns = runs.filter((run) => run.status === "failed");
  const activeRuns = runs.filter((run) => run.status === "running");
  const processed = runs.reduce((sum, run) => sum + run.readCount, 0);
  const rejected = runs.reduce((sum, run) => sum + run.rejectedCount, 0);

  useEffect(() => {
    if (!selectedEndpointId && endpoints[0]) {
      setSelectedEndpointId(endpoints[0].id);
    }
    if (!selectedRunId && runs[0]) setSelectedRunId(runs[0].id);
  }, [endpoints, runs, selectedEndpointId, selectedRunId]);

  const saveEndpoint = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const url = String(data.get("url") ?? "").trim();
    const schedule = String(data.get("schedule") ?? "").trim();
    const nextErrors = [
      ...(!name ? ["Endpoint name is required."] : []),
      ...(endpoints.some(
        (endpoint) => normalize(endpoint.name) === normalize(name),
      )
        ? ["Endpoint name must be unique."]
        : []),
      ...(!url ? ["Connection location is required."] : []),
      ...(url && !/^(https?:\/\/|sftp:\/\/|\/)/i.test(url)
        ? ["Connection location must be an HTTP, SFTP, or absolute path."]
        : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    const endpoint: IntegrationEndpoint = {
      id: crypto.randomUUID(),
      name,
      kind: data.get("kind") as IntegrationEndpoint["kind"],
      direction: data.get("direction") as IntegrationEndpoint["direction"],
      status: "active",
      schedule: schedule || undefined,
      configuration: {
        location: url,
        timeoutSeconds: amount(data.get("timeoutSeconds")),
        verifyTls: data.get("verifyTls") === "on",
      },
    };
    onEndpoint(endpoint);
    setSelectedEndpointId(endpoint.id);
    setShowEndpoint(false);
  };

  const startRun = () => {
    if (!selectedEndpoint || selectedEndpoint.status !== "active") return;
    const run: IntegrationRun = {
      id: crypto.randomUUID(),
      endpointId: selectedEndpoint.id,
      startedAt: now(),
      status: "running",
      readCount: 0,
      createdCount: 0,
      updatedCount: 0,
      rejectedCount: 0,
    };
    onRun(run);
    setSelectedRunId(run.id);
    setErrors([]);
  };

  const finishRun = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRun) return;
    const data = new FormData(event.currentTarget);
    const counts = {
      readCount: amount(data.get("readCount")),
      createdCount: amount(data.get("createdCount")),
      updatedCount: amount(data.get("updatedCount")),
      rejectedCount: amount(data.get("rejectedCount")),
    };
    const error = String(data.get("error") ?? "").trim() || undefined;
    try {
      const finished = finishIntegrationRun(selectedRun, counts, error);
      onRun(finished);
      setErrors([]);
    } catch (reason) {
      setErrors([
        reason instanceof Error ? reason.message : "Run could not finish.",
      ]);
    }
  };

  return (
    <>
      <div className="metrics-grid">
        <SummaryCard
          icon={<Link2 />}
          label="Endpoints"
          value={endpoints.length}
          note={`${endpoints.filter((endpoint) => endpoint.status === "active").length} active connections`}
        />
        <SummaryCard
          icon={<LoaderCircle />}
          label="Running"
          value={activeRuns.length}
          note="Runs waiting for completion counts"
          tone="green"
        />
        <SummaryCard
          icon={<AlertCircle />}
          label="Failed runs"
          value={failedRuns.length}
          note="Historical failures retained for review"
          tone="red"
        />
        <SummaryCard
          icon={<BarChart3 />}
          label="Rows processed"
          value={processed.toLocaleString()}
          note={`${rejected.toLocaleString()} rejected across all runs`}
          tone="amber"
        />
      </div>
      <div className="toolbar">
        <SearchBox
          label="Search endpoints"
          value={query}
          onChange={setQuery}
          placeholder="Endpoint, type, or direction…"
        />
        <select
          aria-label="Filter endpoint status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="error">Error</option>
        </select>
        <button
          type="button"
          className="button primary"
          onClick={() => {
            setErrors([]);
            setShowEndpoint(true);
          }}
        >
          <Plus size={16} />
          New endpoint
        </button>
      </div>
      <div className="advanced-two-column">
        <Panel
          title="Integration endpoints"
          note={`${visible.length} matching connections`}
        >
          {visible.length ? (
            <div className="asset-list">
              {visible.map((endpoint) => (
                <button
                  type="button"
                  key={endpoint.id}
                  className={
                    selectedEndpoint?.id === endpoint.id ? "selected" : ""
                  }
                  onClick={() => setSelectedEndpointId(endpoint.id)}
                >
                  <span className="status-icon">
                    <Link2 size={17} />
                  </span>
                  <div>
                    <strong>{endpoint.name}</strong>
                    <small>
                      {labelize(endpoint.kind)} · {labelize(endpoint.direction)}
                    </small>
                  </div>
                  <Pill value={endpoint.status} />
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Link2 />}
              title={
                endpoints.length ? "No endpoints match" : "No integrations"
              }
              detail={
                endpoints.length
                  ? "Adjust the search or status filter."
                  : "Register the first inbound or outbound connection."
              }
            />
          )}
        </Panel>
        <Panel
          title={selectedEndpoint?.name ?? "Endpoint detail"}
          note={
            selectedEndpoint
              ? `${labelize(selectedEndpoint.kind)} · ${labelize(selectedEndpoint.direction)}`
              : "Select an endpoint"
          }
        >
          {selectedEndpoint ? (
            <div className="workflow-form">
              <div className="cost-summary">
                <div>
                  <span>Status</span>
                  <Pill value={selectedEndpoint.status} />
                </div>
                <div>
                  <span>Schedule</span>
                  <strong>{selectedEndpoint.schedule ?? "Manual only"}</strong>
                </div>
                <div>
                  <span>Last success</span>
                  <strong>
                    {selectedEndpoint.lastSuccessAt
                      ? new Date(
                          selectedEndpoint.lastSuccessAt,
                        ).toLocaleString()
                      : "Never"}
                  </strong>
                </div>
                <div>
                  <span>Last error</span>
                  <strong>
                    {selectedEndpoint.lastError ?? "No recorded error"}
                  </strong>
                </div>
              </div>
              <div className="persistent-actions">
                <button
                  type="button"
                  className="button primary"
                  disabled={selectedEndpoint.status !== "active"}
                  onClick={startRun}
                >
                  <Play size={16} />
                  Start run
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() =>
                    onEndpointStatus(
                      selectedEndpoint.id,
                      selectedEndpoint.status === "paused"
                        ? "active"
                        : "paused",
                    )
                  }
                >
                  {selectedEndpoint.status === "paused"
                    ? "Resume endpoint"
                    : "Pause endpoint"}
                </button>
              </div>
              <pre>
                {JSON.stringify(selectedEndpoint.configuration, null, 2)}
              </pre>
            </div>
          ) : (
            <EmptyState
              icon={<Link2 />}
              title="Select an endpoint"
              detail="Configuration, schedule, health, and run controls appear here."
            />
          )}
        </Panel>
      </div>
      <div className="advanced-two-column">
        <Panel title="Run history" note={`${recentRuns.length} retained runs`}>
          {recentRuns.length ? (
            <div className="asset-list">
              {recentRuns.map((run) => {
                const endpoint = endpoints.find(
                  (item) => item.id === run.endpointId,
                );
                return (
                  <button
                    type="button"
                    key={run.id}
                    className={selectedRun?.id === run.id ? "selected" : ""}
                    onClick={() => {
                      setSelectedRunId(run.id);
                      setErrors([]);
                    }}
                  >
                    <span className="status-icon">
                      {run.status === "running" ? (
                        <LoaderCircle size={17} />
                      ) : (
                        <BarChart3 size={17} />
                      )}
                    </span>
                    <div>
                      <strong>{endpoint?.name ?? "Unknown endpoint"}</strong>
                      <small>
                        {new Date(run.startedAt).toLocaleString()} ·{" "}
                        {run.readCount.toLocaleString()} rows
                      </small>
                    </div>
                    <Pill value={run.status} />
                    <ChevronRight size={16} />
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<BarChart3 />}
              title="No integration runs"
              detail="Select an active endpoint and start a run."
            />
          )}
        </Panel>
        <Panel
          title={selectedRun ? "Run detail" : "Run monitoring"}
          note={
            selectedRun
              ? `Started ${new Date(selectedRun.startedAt).toLocaleString()}`
              : "Select a run"
          }
        >
          {selectedRun ? (
            <div className="workflow-form">
              <div className="cost-summary">
                <div>
                  <span>Status</span>
                  <Pill value={selectedRun.status} />
                </div>
                <div>
                  <span>Read / rejected</span>
                  <strong>
                    {selectedRun.readCount.toLocaleString()} /{" "}
                    {selectedRun.rejectedCount.toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span>Created / updated</span>
                  <strong>
                    {selectedRun.createdCount.toLocaleString()} /{" "}
                    {selectedRun.updatedCount.toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span>Finished</span>
                  <strong>
                    {selectedRun.finishedAt
                      ? new Date(selectedRun.finishedAt).toLocaleString()
                      : "In progress"}
                  </strong>
                </div>
              </div>
              {selectedRun.error ? (
                <div className="banner warning" role="alert">
                  <AlertCircle size={16} />
                  {selectedRun.error}
                </div>
              ) : null}
              {selectedRun.status === "running" ? (
                <form onSubmit={finishRun}>
                  <ErrorSummary errors={errors} />
                  <div className="workflow-form-grid">
                    <Field label="Rows read">
                      <input
                        name="readCount"
                        type="number"
                        min="0"
                        step="1"
                        defaultValue="0"
                      />
                    </Field>
                    <Field label="Rows created">
                      <input
                        name="createdCount"
                        type="number"
                        min="0"
                        step="1"
                        defaultValue="0"
                      />
                    </Field>
                    <Field label="Rows updated">
                      <input
                        name="updatedCount"
                        type="number"
                        min="0"
                        step="1"
                        defaultValue="0"
                      />
                    </Field>
                    <Field label="Rows rejected">
                      <input
                        name="rejectedCount"
                        type="number"
                        min="0"
                        step="1"
                        defaultValue="0"
                      />
                    </Field>
                  </div>
                  <Field
                    label="Fatal error"
                    hint="Leave blank for success or partial success"
                  >
                    <textarea name="error" rows={3} />
                  </Field>
                  <button className="button primary">
                    <Check size={16} />
                    Finish run
                  </button>
                </form>
              ) : null}
            </div>
          ) : (
            <EmptyState
              icon={<LoaderCircle />}
              title="Select a run"
              detail="Processing counts, completion status, and errors appear here."
            />
          )}
        </Panel>
      </div>
      {showEndpoint ? (
        <Modal
          title="Register integration endpoint"
          detail="Store operational connection metadata without retaining credentials."
          onClose={() => setShowEndpoint(false)}
        >
          <form className="workflow-form" onSubmit={saveEndpoint}>
            <ErrorSummary errors={errors} />
            <div className="workflow-form-grid">
              <Field label="Endpoint name">
                <input
                  name="name"
                  autoFocus
                  placeholder="Fuel card nightly import"
                />
              </Field>
              <Field label="Kind">
                <select name="kind">
                  <option value="webhook">Webhook</option>
                  <option value="csv-drop">CSV drop</option>
                  <option value="telematics">Telematics</option>
                  <option value="fuel-card">Fuel card</option>
                  <option value="accounting">Accounting</option>
                </select>
              </Field>
              <Field label="Direction">
                <select name="direction">
                  <option value="inbound">Inbound</option>
                  <option value="outbound">Outbound</option>
                  <option value="bidirectional">Bidirectional</option>
                </select>
              </Field>
              <Field
                label="Connection location"
                hint="HTTPS, SFTP, or absolute drop path"
              >
                <input name="url" placeholder="https://api.example.com/feed" />
              </Field>
              <Field label="Schedule" hint="Human-readable or cron expression">
                <input name="schedule" placeholder="0 2 * * *" />
              </Field>
              <Field label="Timeout seconds">
                <input
                  name="timeoutSeconds"
                  type="number"
                  min="1"
                  step="1"
                  defaultValue="30"
                />
              </Field>
            </div>
            <fieldset>
              <legend>Transport security</legend>
              <label>
                <input type="checkbox" name="verifyTls" defaultChecked />
                Verify TLS certificates
              </label>
            </fieldset>
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setShowEndpoint(false)}
              >
                Cancel
              </button>
              <button className="button primary">Register endpoint</button>
            </footer>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

export function EnterpriseOperationsPage() {
  const { state: fleet } = useFleet();
  const { state: operations, upsert } = useOperations();
  const drivers = operations.drivers.length
    ? operations.drivers
    : DEMO_DRIVER_PROFILES;
  const [workspace, setWorkspace] = useState<Workspace>("dispatch");
  const [pageState, setPageState] = useState<PageState>(loadPageState);
  const [notice, setNotice] = useState<Notice>();
  const [storageError, setStorageError] = useState<string>();

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pageState));
      setStorageError(undefined);
    } catch {
      setStorageError(
        "Enterprise workspace changes could not be saved in this browser.",
      );
    }
  }, [pageState]);

  const summary = useMemo(
    () => ({
      unassigned: pageState.jobs.filter((job) => job.status === "unassigned")
        .length,
      openClaims: pageState.claims.filter(
        (claim) => !["closed", "denied"].includes(claim.status),
      ).length,
      attentionDocuments: operations.documents.filter((document) =>
        ["due-soon", "expired", "missing"].includes(document.status),
      ).length,
      integrationErrors:
        pageState.endpoints.filter((endpoint) => endpoint.status === "error")
          .length +
        pageState.runs.filter((run) => run.status === "failed").length,
    }),
    [
      operations.documents,
      pageState.claims,
      pageState.endpoints,
      pageState.jobs,
      pageState.runs,
    ],
  );

  const saveJob = (job: DispatchJob) => {
    setPageState((current) => ({
      ...current,
      jobs: [job, ...current.jobs],
    }));
    setNotice({ tone: "success", text: `Dispatch ${job.reference} created.` });
  };

  const assignJob = (
    jobId: Id,
    vehicleId: Id,
    driverId: Id,
    capacityKg?: number,
  ) => {
    const job = pageState.jobs.find((item) => item.id === jobId);
    const vehicle = fleet.vehicles.find((item) => item.id === vehicleId);
    const driver = drivers.find((item) => item.id === driverId);
    if (!job || !vehicle || !driver)
      return "Assignment references are invalid.";
    const conflicts = validateDispatchAssignment(
      job,
      vehicle,
      driver,
      pageState.jobs,
      capacityKg,
    );
    if (conflicts.length) {
      return conflicts.map((conflict) => conflict.message).join(" ");
    }
    try {
      const assigned = assignDispatch(
        job,
        vehicle,
        driver,
        pageState.jobs,
        capacityKg,
      );
      setPageState((current) => ({
        ...current,
        jobs: current.jobs.map((item) =>
          item.id === assigned.id ? assigned : item,
        ),
      }));
      setNotice({
        tone: "success",
        text: `${job.reference} assigned to ${vehicle.unitNumber} and ${driver.displayName}.`,
      });
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : "Assignment failed.";
    }
  };

  const applyPlan = (
    proposals: Array<{ jobId: Id; vehicleId: Id; driverId: Id }>,
    policy: DispatchPlanningPolicy,
  ) => {
    try {
      const updatedJobs = applyDispatchPlan(
        pageState.jobs,
        fleet.vehicles,
        drivers,
        proposals,
        policy,
      );
      setPageState((current) => ({ ...current, jobs: updatedJobs }));
      setNotice({
        tone: "success",
        text: `${proposals.length} dispatch ${proposals.length === 1 ? "assignment" : "assignments"} applied.`,
      });
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : "Could not apply dispatch plan.";
    }
  };

  const updateJobStatus = (jobId: Id, status: DispatchJob["status"]) => {
    setPageState((current) => ({
      ...current,
      jobs: current.jobs.map((job) =>
        job.id === jobId ? { ...job, status } : job,
      ),
    }));
    setNotice({
      tone: "success",
      text: `Dispatch status changed to ${labelize(status)}.`,
    });
  };

  const transitionInsuranceClaim = (
    id: Id,
    status: InsuranceClaim["status"],
    patch?: Partial<InsuranceClaim>,
  ) => {
    const claim = pageState.claims.find((item) => item.id === id);
    if (!claim) return "Claim was not found.";
    try {
      const next = transitionClaim(claim, status, patch);
      setPageState((current) => ({
        ...current,
        claims: current.claims.map((item) => (item.id === id ? next : item)),
      }));
      setNotice({
        tone: "success",
        text: `Claim moved to ${labelize(status)}.`,
      });
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : "Claim update failed.";
    }
  };

  const saveAllocations = (items: AllocatedCost[]) => {
    if (!items.length) return;
    const sourceId = items[0].sourceEntryId;
    setPageState((current) => ({
      ...current,
      allocations: [
        ...items,
        ...current.allocations.filter(
          (item) => item.sourceEntryId !== sourceId,
        ),
      ],
    }));
    setNotice({
      tone: "success",
      text: `Cost allocated across ${items.length} cost centers.`,
    });
  };

  const saveRenewalTasks = (tasks: RenewalTask[]) => {
    if (!tasks.length) return;
    setPageState((current) => ({
      ...current,
      renewals: [...tasks, ...current.renewals],
    }));
    setNotice({
      tone: "success",
      text: `${tasks.length} renewal ${tasks.length === 1 ? "task" : "tasks"} planned.`,
    });
  };

  const saveRenewalTask = (task: RenewalTask) => {
    setPageState((current) => ({
      ...current,
      renewals: current.renewals.map((item) =>
        item.id === task.id ? task : item,
      ),
    }));
    setNotice({
      tone: "success",
      text: `Renewal moved to ${labelize(task.status)}.`,
    });
  };

  const saveEndpointStatus = (
    id: Id,
    status: IntegrationEndpoint["status"],
  ) => {
    setPageState((current) => ({
      ...current,
      endpoints: current.endpoints.map((endpoint) =>
        endpoint.id === id ? { ...endpoint, status } : endpoint,
      ),
    }));
  };

  const saveRun = (run: IntegrationRun) => {
    setPageState((current) => {
      const exists = current.runs.some((item) => item.id === run.id);
      const endpoints = current.endpoints.map((endpoint) => {
        if (endpoint.id !== run.endpointId) return endpoint;
        if (run.status === "succeeded") {
          return {
            ...endpoint,
            status: "active" as const,
            lastSuccessAt: run.finishedAt,
            lastError: undefined,
          };
        }
        if (run.status === "failed") {
          return {
            ...endpoint,
            status: "error" as const,
            lastErrorAt: run.finishedAt,
            lastError: run.error,
          };
        }
        if (run.status === "partially-succeeded") {
          return {
            ...endpoint,
            lastSuccessAt: run.finishedAt,
          };
        }
        return endpoint;
      });
      return {
        ...current,
        endpoints,
        runs: exists
          ? current.runs.map((item) => (item.id === run.id ? run : item))
          : [run, ...current.runs],
      };
    });
    setNotice({
      tone: "success",
      text:
        run.status === "running"
          ? "Integration run started."
          : `Integration run finished as ${labelize(run.status)}.`,
    });
  };

  const tabs: Array<{
    id: Workspace;
    label: string;
    count: number;
  }> = [
    {
      id: "dispatch",
      label: "Dispatch & assignment",
      count: summary.unassigned,
    },
    {
      id: "insurance",
      label: "Insurance & claims",
      count: summary.openClaims,
    },
    {
      id: "costs",
      label: "Costs & budgets",
      count: pageState.allocations.length,
    },
    {
      id: "compliance",
      label: "Compliance renewals",
      count: summary.attentionDocuments,
    },
    {
      id: "integrations",
      label: "Integration runs",
      count: summary.integrationErrors,
    },
  ];

  return (
    <Page
      actions={
        <span className="workflow-status success">
          <Check size={13} />
          Browser-persisted workspace
        </span>
      }
    >
      {storageError ? (
        <div className="banner warning" role="alert">
          <AlertCircle size={16} />
          {storageError}
        </div>
      ) : null}
      <NoticeBanner notice={notice} onDismiss={() => setNotice(undefined)} />
      <nav className="advanced-tabs" aria-label="Enterprise operations">
        {tabs.map((tab) => (
          <button
            type="button"
            key={tab.id}
            aria-current={workspace === tab.id ? "page" : undefined}
            className={workspace === tab.id ? "active" : ""}
            onClick={() => {
              setWorkspace(tab.id);
              setNotice(undefined);
            }}
          >
            {tab.label}
            {tab.count ? <span className="nav-count">{tab.count}</span> : null}
          </button>
        ))}
      </nav>
      {workspace === "dispatch" ? (
        <>
          <DispatchWorkspace
            jobs={pageState.jobs}
            vehicles={fleet.vehicles}
            drivers={drivers}
            planningPolicy={pageState.dispatchPlanning}
            onPlanningPolicy={(dispatchPlanning) =>
              setPageState((current) => ({ ...current, dispatchPlanning }))
            }
            onSave={saveJob}
            onAssign={assignJob}
            onStatus={updateJobStatus}
            onApplyPlan={applyPlan}
            onCloseout={(jobId, input) => {
              const job = pageState.jobs.find((item) => item.id === jobId);
              if (!job)
                return {
                  errors: ["Dispatch was not found."],
                  warnings: [],
                  completed: false,
                };
              const validation = validateDispatchCompletion(job, input);
              if (validation.errors.length) {
                return {
                  ...validation,
                  completed: false,
                };
              }
              try {
                const completed = closeOutDispatch(job, input, now());
                setPageState((current) => ({
                  ...current,
                  jobs: current.jobs.map((item) =>
                    item.id === jobId ? completed : item,
                  ),
                }));
                setNotice({
                  tone: validation.warnings.length ? "warning" : "success",
                  text: `Dispatch ${job.reference} closed with a ${labelize(input.outcome).toLowerCase()} outcome.`,
                });
                return { ...validation, completed: true };
              } catch (reason) {
                return {
                  errors: [
                    reason instanceof Error
                      ? reason.message
                      : "Could not close the dispatch.",
                  ],
                  warnings: [],
                  completed: false,
                };
              }
            }}
          />
          <DispatchPerformancePanel
            jobs={pageState.jobs}
            drivers={drivers}
            vehicles={fleet.vehicles}
          />
        </>
      ) : null}
      {workspace === "insurance" ? (
        <InsuranceWorkspace
          policies={pageState.policies}
          claims={pageState.claims}
          vehicles={fleet.vehicles}
          onPolicy={(policy) => {
            setPageState((current) => ({
              ...current,
              policies: [policy, ...current.policies],
            }));
            setNotice({
              tone: "success",
              text: `Policy ${policy.number} added.`,
            });
          }}
          onClaim={(claim) => {
            setPageState((current) => ({
              ...current,
              claims: [claim, ...current.claims],
            }));
            setNotice({ tone: "success", text: "Draft claim created." });
          }}
          onTransition={transitionInsuranceClaim}
        />
      ) : null}
      {workspace === "costs" ? (
        <CostWorkspace
          rules={pageState.rules}
          allocations={pageState.allocations}
          ledger={operations.ledger}
          centers={operations.costCenters}
          budgets={operations.budgets}
          vehicles={fleet.vehicles}
          onRule={(rule) => {
            setPageState((current) => ({
              ...current,
              rules: [rule, ...current.rules],
            }));
            setNotice({
              tone: "success",
              text: `Allocation rule “${rule.name}” created.`,
            });
          }}
          onAllocate={saveAllocations}
        />
      ) : null}
      {workspace === "compliance" ? (
        <ComplianceWorkspace
          documents={operations.documents}
          renewals={pageState.renewals}
          vehicles={fleet.vehicles}
          onPlan={saveRenewalTasks}
          onTask={saveRenewalTask}
          onDocument={(document) => {
            upsert("documents", document);
            setNotice({
              tone: "success",
              text: `Document “${document.name}” saved.`,
            });
          }}
        />
      ) : null}
      {workspace === "integrations" ? (
        <IntegrationsWorkspace
          endpoints={pageState.endpoints}
          runs={pageState.runs}
          onEndpoint={(endpoint) => {
            setPageState((current) => ({
              ...current,
              endpoints: [endpoint, ...current.endpoints],
            }));
            setNotice({
              tone: "success",
              text: `Endpoint “${endpoint.name}” registered.`,
            });
          }}
          onEndpointStatus={saveEndpointStatus}
          onRun={saveRun}
        />
      ) : null}
    </Page>
  );
}
