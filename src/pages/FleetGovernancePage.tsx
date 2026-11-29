/* oxlint-disable react/purity -- operator timestamps and local workflow identifiers are intentional */
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Archive,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  PackageCheck,
  Plus,
  RefreshCcw,
  Scale,
  ShieldAlert,
  ShoppingCart,
  Star,
  Truck,
  UserCheck,
  Warehouse,
  X,
} from "lucide-react";
import { useFleet } from "../data/FleetContext";
import { money, shortDate } from "../domain/rules";
import type { Id, Vehicle } from "../domain/types";
import {
  applyReceiptToStock,
  completeTraining,
  dispositionQueue,
  evaluateDriverEligibility,
  evaluateReplacementScenario,
  managementMetrics,
  postStockCount,
  purchaseOrderTotal,
  rankVendors,
  receivePurchaseOrder,
  recommendedOrders,
  recoveryExposure,
  scoreVendor,
  transitionRecovery,
  validateExportRequest,
  type AnalyticsObservation,
  type ExportControl,
  type ExportRequest,
  type LegalHold,
  type PartCatalogItem,
  type PartReceipt,
  type PurchaseOrder,
  type RecoveryCase,
  type ReplacementScenario,
  type RetainedDocument,
  type RetentionPolicy,
  type StockBalance,
  type StockCount,
  type TrainingCourse,
  type TrainingEnrollment,
  type TrainingRequirement,
  type VendorEvaluation,
  type VendorScoreWeights,
} from "../services/fleetGovernance";

type Workspace =
  | "recovery"
  | "purchasing"
  | "stock"
  | "training"
  | "replacement"
  | "vendors"
  | "retention"
  | "analytics"
  | "exports";

interface GovernanceState {
  version: 1;
  recoveries: RecoveryCase[];
  catalog: PartCatalogItem[];
  orders: PurchaseOrder[];
  receipts: PartReceipt[];
  balances: StockBalance[];
  counts: StockCount[];
  courses: TrainingCourse[];
  requirements: TrainingRequirement[];
  enrollments: TrainingEnrollment[];
  scenarios: ReplacementScenario[];
  evaluations: VendorEvaluation[];
  policies: RetentionPolicy[];
  documents: RetainedDocument[];
  holds: LegalHold[];
  observations: AnalyticsObservation[];
  exportControls: ExportControl[];
  exportRequests: ExportRequest[];
}

type Notice = { tone: "success" | "warning" | "danger"; text: string };

const STORAGE_KEY = "fleetwise.governance.v1";
const today = () => new Date().toISOString().slice(0, 10);
const identifier = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const number = (data: FormData, key: string) => Number(data.get(key) ?? 0);

function emptyState(): GovernanceState {
  return {
    version: 1,
    recoveries: [],
    catalog: [],
    orders: [],
    receipts: [],
    balances: [],
    counts: [],
    courses: [],
    requirements: [],
    enrollments: [],
    scenarios: [],
    evaluations: [],
    policies: [],
    documents: [],
    holds: [],
    observations: [],
    exportControls: [],
    exportRequests: [],
  };
}

function loadState(): GovernanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as GovernanceState;
    if (parsed.version !== 1) return emptyState();
    const required: (keyof GovernanceState)[] = [
      "recoveries",
      "catalog",
      "orders",
      "receipts",
      "balances",
      "counts",
      "courses",
      "requirements",
      "enrollments",
      "scenarios",
      "evaluations",
      "policies",
      "documents",
      "holds",
      "observations",
      "exportControls",
      "exportRequests",
    ];
    if (required.some((key) => !Array.isArray(parsed[key]))) return emptyState();
    return parsed;
  } catch {
    return emptyState();
  }
}

const workspaceOptions: { key: Workspace; label: string; icon: typeof Truck }[] = [
  { key: "recovery", label: "Accident recovery", icon: ShieldAlert },
  { key: "purchasing", label: "Parts purchasing", icon: ShoppingCart },
  { key: "stock", label: "Stock control", icon: Boxes },
  { key: "training", label: "Driver training", icon: GraduationCap },
  { key: "replacement", label: "Replacement", icon: RefreshCcw },
  { key: "vendors", label: "Vendor scorecards", icon: Star },
  { key: "retention", label: "Retention", icon: Archive },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "exports", label: "Export controls", icon: Scale },
];

function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

function Panel({
  title,
  note,
  actions,
  children,
}: {
  title: string;
  note?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel governance-panel">
      <header className="panel-header">
        <div>
          <h2>{title}</h2>
          {note ? <p className="muted">{note}</p> : null}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty">
      <ClipboardList />
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal governance-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog">
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function FormActions({ onCancel, label = "Save" }: { onCancel: () => void; label?: string }) {
  return (
    <div className="form-actions">
      <button className="button" type="button" onClick={onCancel}>Cancel</button>
      <button className="button primary" type="submit">{label}</button>
    </div>
  );
}

export function FleetGovernancePage() {
  const { state: fleet } = useFleet();
  const [workspace, setWorkspace] = useState<Workspace>("recovery");
  const [state, setState] = useState(loadState);
  const [dialog, setDialog] = useState<string>();
  const [notice, setNotice] = useState<Notice>();

  const save = (update: (current: GovernanceState) => GovernanceState, message: string) => {
    setState((current) => {
      const next = update(current);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    setNotice({ tone: "success", text: message });
    setDialog(undefined);
  };

  const fail = (error: unknown) => {
    setNotice({
      tone: "danger",
      text: error instanceof Error ? error.message : "The workflow could not be completed.",
    });
  };

  return (
    <div className="page-stack">
      {notice ? (
        <div className={`banner ${notice.tone}`}>
          <CheckCircle2 />
          <span>{notice.text}</span>
          <button className="icon-button" onClick={() => setNotice(undefined)} aria-label="Dismiss message">
            <X />
          </button>
        </div>
      ) : null}
      <div className="governance-tabs" role="tablist" aria-label="Fleet governance workspaces">
        {workspaceOptions.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            role="tab"
            aria-selected={workspace === key}
            className={workspace === key ? "active" : ""}
            onClick={() => setWorkspace(key)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </div>
      {workspace === "recovery" ? (
        <RecoveryWorkspace
          recoveries={state.recoveries}
          vehicles={fleet.vehicles}
          onCreate={() => setDialog("recovery")}
          onTransition={(id, status) => {
            try {
              save(
                (current) => ({
                  ...current,
                  recoveries: current.recoveries.map((item) =>
                    item.id === id ? transitionRecovery(item, status, today()) : item,
                  ),
                }),
                `Recovery moved to ${status}.`,
              );
            } catch (error) {
              fail(error);
            }
          }}
        />
      ) : null}
      {workspace === "purchasing" ? (
        <PurchasingWorkspace
          state={state}
          onNewPart={() => setDialog("part")}
          onNewOrder={() => setDialog("order")}
          onReceive={() => setDialog("receipt")}
        />
      ) : null}
      {workspace === "stock" ? (
        <StockWorkspace
          state={state}
          onNewCount={() => setDialog("count")}
          onPost={(id) => {
            try {
              const count = state.counts.find((item) => item.id === id);
              if (!count) throw new Error("Stock count was not found.");
              const result = postStockCount(count, state.balances, today());
              save(
                (current) => ({
                  ...current,
                  balances: result.balances,
                  counts: current.counts.map((item) => item.id === id ? result.count : item),
                }),
                `${result.adjustments.length} stock adjustments posted.`,
              );
            } catch (error) {
              fail(error);
            }
          }}
        />
      ) : null}
      {workspace === "training" ? (
        <TrainingWorkspace
          state={state}
          vehicles={fleet.vehicles}
          onNewCourse={() => setDialog("course")}
          onEnroll={() => setDialog("enrollment")}
          onComplete={(id) => setDialog(`complete:${id}`)}
        />
      ) : null}
      {workspace === "replacement" ? (
        <ReplacementWorkspace
          scenarios={state.scenarios}
          vehicles={fleet.vehicles}
          onCreate={() => setDialog("scenario")}
        />
      ) : null}
      {workspace === "vendors" ? (
        <VendorWorkspace
          evaluations={state.evaluations}
          vendorNames={Object.fromEntries(fleet.vendors.map((vendor) => [vendor.id, vendor.name]))}
          onCreate={() => setDialog("evaluation")}
        />
      ) : null}
      {workspace === "retention" ? (
        <RetentionWorkspace
          state={state}
          onPolicy={() => setDialog("policy")}
          onDocument={() => setDialog("document")}
          onHold={() => setDialog("hold")}
        />
      ) : null}
      {workspace === "analytics" ? (
        <AnalyticsWorkspace state={state} onCreate={() => setDialog("observation")} />
      ) : null}
      {workspace === "exports" ? (
        <ExportsWorkspace
          state={state}
          onControl={() => setDialog("export-control")}
          onRequest={() => setDialog("export-request")}
        />
      ) : null}
      {dialog === "recovery" ? (
        <RecoveryForm
          vehicles={fleet.vehicles}
          onClose={() => setDialog(undefined)}
          onSave={(recovery) => save((current) => ({ ...current, recoveries: [recovery, ...current.recoveries] }), "Recovery case opened.")}
        />
      ) : null}
      {dialog === "part" ? (
        <PartForm
          onClose={() => setDialog(undefined)}
          onSave={(part) => save((current) => ({ ...current, catalog: [...current.catalog, part] }), "Part added to catalog.")}
        />
      ) : null}
      {dialog === "order" ? (
        <OrderForm
          parts={state.catalog}
          vendors={fleet.vendors.map((item) => ({ id: item.id, name: item.name }))}
          onClose={() => setDialog(undefined)}
          onSave={(order) => save((current) => ({ ...current, orders: [order, ...current.orders] }), "Purchase order created.")}
        />
      ) : null}
      {dialog === "receipt" ? (
        <ReceiptForm
          orders={state.orders}
          onClose={() => setDialog(undefined)}
          onSave={(receipt) => {
            try {
              const order = state.orders.find((item) => item.id === receipt.purchaseOrderId);
              if (!order) throw new Error("Purchase order was not found.");
              const updated = receivePurchaseOrder(order, receipt);
              save(
                (current) => ({
                  ...current,
                  receipts: [receipt, ...current.receipts],
                  orders: current.orders.map((item) => item.id === order.id ? updated : item),
                  balances: applyReceiptToStock(current.balances, receipt),
                }),
                "Receipt posted and inventory updated.",
              );
            } catch (error) {
              fail(error);
            }
          }}
        />
      ) : null}
      {dialog === "count" ? (
        <CountForm
          balances={state.balances}
          onClose={() => setDialog(undefined)}
          onSave={(count) => save((current) => ({ ...current, counts: [count, ...current.counts] }), "Stock count prepared for review.")}
        />
      ) : null}
      {dialog === "course" ? (
        <CourseForm
          onClose={() => setDialog(undefined)}
          onSave={(course, requirement) => save(
            (current) => ({
              ...current,
              courses: [...current.courses, course],
              requirements: requirement ? [...current.requirements, requirement] : current.requirements,
            }),
            "Training course saved.",
          )}
        />
      ) : null}
      {dialog === "enrollment" ? (
        <EnrollmentForm
          courses={state.courses}
          onClose={() => setDialog(undefined)}
          onSave={(enrollment) => save((current) => ({ ...current, enrollments: [enrollment, ...current.enrollments] }), "Driver enrolled.")}
        />
      ) : null}
      {dialog?.startsWith("complete:") ? (
        <CompletionForm
          enrollment={state.enrollments.find((item) => item.id === dialog.split(":")[1])}
          course={state.courses.find((item) => item.id === state.enrollments.find((entry) => entry.id === dialog.split(":")[1])?.courseId)}
          onClose={() => setDialog(undefined)}
          onSave={(enrollment) => save(
            (current) => ({ ...current, enrollments: current.enrollments.map((item) => item.id === enrollment.id ? enrollment : item) }),
            "Training result recorded.",
          )}
        />
      ) : null}
      {dialog === "scenario" ? (
        <ScenarioForm
          vehicles={fleet.vehicles}
          onClose={() => setDialog(undefined)}
          onSave={(scenario) => save((current) => ({ ...current, scenarios: [scenario, ...current.scenarios] }), "Replacement scenario saved.")}
        />
      ) : null}
      {dialog === "evaluation" ? (
        <EvaluationForm
          vendors={fleet.vendors.map((item) => ({ id: item.id, name: item.name }))}
          onClose={() => setDialog(undefined)}
          onSave={(evaluation) => save((current) => ({ ...current, evaluations: [evaluation, ...current.evaluations] }), "Vendor evaluation saved.")}
        />
      ) : null}
      {dialog === "policy" ? (
        <RetentionPolicyForm
          onClose={() => setDialog(undefined)}
          onSave={(policy) => save((current) => ({ ...current, policies: [...current.policies, policy] }), "Retention policy saved.")}
        />
      ) : null}
      {dialog === "document" ? (
        <DocumentForm
          onClose={() => setDialog(undefined)}
          onSave={(document) => save((current) => ({ ...current, documents: [document, ...current.documents] }), "Document registered.")}
        />
      ) : null}
      {dialog === "hold" ? (
        <HoldForm
          onClose={() => setDialog(undefined)}
          onSave={(hold) => save((current) => ({ ...current, holds: [hold, ...current.holds] }), "Legal hold issued.")}
        />
      ) : null}
      {dialog === "observation" ? (
        <ObservationForm
          onClose={() => setDialog(undefined)}
          onSave={(observation) => save((current) => ({ ...current, observations: [observation, ...current.observations] }), "Analytics observation recorded.")}
        />
      ) : null}
      {dialog === "export-control" ? (
        <ExportControlForm
          onClose={() => setDialog(undefined)}
          onSave={(control) => save((current) => ({ ...current, exportControls: [...current.exportControls, control] }), "Export control saved.")}
        />
      ) : null}
      {dialog === "export-request" ? (
        <ExportRequestForm
          controls={state.exportControls}
          onClose={() => setDialog(undefined)}
          onSave={(request) => {
            const control = state.exportControls.find((item) => item.id === request.controlId);
            if (!control) return fail(new Error("Export control was not found."));
            const errors = validateExportRequest(request, control);
            if (errors.length) return fail(new Error(errors.join(" ")));
            save((current) => ({ ...current, exportRequests: [request, ...current.exportRequests] }), "Export request validated and saved.");
          }}
        />
      ) : null}
    </div>
  );
}

function RecoveryWorkspace({
  recoveries,
  vehicles,
  onCreate,
  onTransition,
}: {
  recoveries: RecoveryCase[];
  vehicles: Vehicle[];
  onCreate: () => void;
  onTransition: (id: Id, status: RecoveryCase["status"]) => void;
}) {
  const open = recoveries.filter((item) => item.status !== "closed");
  const exposure = open.reduce((sum, item) => sum + recoveryExposure(item).repairPath, 0);
  return (
    <div className="page-stack">
      <div className="metrics-grid three">
        <article className="metric-card"><span className="metric-label">Open recoveries</span><strong className="metric-value">{open.length}</strong><span className="metric-note">Active coordination</span></article>
        <article className="metric-card"><span className="metric-label">Repair exposure</span><strong className="metric-value">{money(exposure)}</strong><span className="metric-note">Tow, storage and estimate</span></article>
        <article className="metric-card"><span className="metric-label">Total-loss review</span><strong className="metric-value">{open.filter((item) => recoveryExposure(item).recommendedPath === "total-loss").length}</strong><span className="metric-note">Economically preferred path</span></article>
      </div>
      <Panel title="Accident recovery board" note="Coordinate towing, secure storage, assessment, repair, and return." actions={<button className="button primary" onClick={onCreate}><Plus /> Open case</button>}>
        {recoveries.length ? (
          <div className="governance-card-grid">
            {recoveries.map((item) => {
              const vehicle = vehicles.find((entry) => entry.id === item.vehicleId);
              const economics = recoveryExposure(item);
              return (
                <article className="governance-card" key={item.id}>
                  <header><div><strong>{vehicle?.unitNumber ?? item.vehicleId}</strong><span>{item.incidentLocation}</span></div><Badge tone={item.status}>{item.status}</Badge></header>
                  <dl>
                    <div><dt>Coordinator</dt><dd>{item.coordinator}</dd></div>
                    <div><dt>Opened</dt><dd>{shortDate(item.openedAt)}</dd></div>
                    <div><dt>Repair path</dt><dd>{money(economics.repairPath)}</dd></div>
                    <div><dt>Recommendation</dt><dd>{economics.recommendedPath}</dd></div>
                  </dl>
                  <footer>
                    {item.status === "reported" ? <button className="button" onClick={() => onTransition(item.id, "tow-requested")}>Request tow</button> : null}
                    {item.status === "tow-requested" ? <button className="button" onClick={() => onTransition(item.id, "secured")}>Mark secured</button> : null}
                    {item.status === "secured" ? <button className="button" onClick={() => onTransition(item.id, "assessing")}>Begin assessment</button> : null}
                    {item.status === "assessing" ? <button className="button" onClick={() => onTransition(item.id, economics.recommendedPath === "repair" ? "repairing" : "total-loss")}>Authorize path</button> : null}
                  </footer>
                </article>
              );
            })}
          </div>
        ) : <EmptyState title="No recovery cases" detail="Open a case after an accident claim to coordinate the vehicle's recovery." />}
      </Panel>
    </div>
  );
}

function PurchasingWorkspace({ state, onNewPart, onNewOrder, onReceive }: { state: GovernanceState; onNewPart: () => void; onNewOrder: () => void; onReceive: () => void }) {
  const total = state.orders.reduce((sum, order) => sum + purchaseOrderTotal(order).total, 0);
  return (
    <div className="page-stack">
      <div className="toolbar">
        <button className="button" onClick={onNewPart}><Plus /> Catalog part</button>
        <button className="button primary" onClick={onNewOrder}><ShoppingCart /> Purchase order</button>
        <button className="button" onClick={onReceive} disabled={!state.orders.some((item) => !["received", "cancelled"].includes(item.status))}><PackageCheck /> Receive parts</button>
      </div>
      <div className="metrics-grid three">
        <article className="metric-card"><span className="metric-label">Catalog items</span><strong className="metric-value">{state.catalog.length}</strong><span className="metric-note">{state.catalog.filter((item) => item.critical).length} critical</span></article>
        <article className="metric-card"><span className="metric-label">Open orders</span><strong className="metric-value">{state.orders.filter((item) => !["received", "cancelled"].includes(item.status)).length}</strong><span className="metric-note">{money(total)} ordered</span></article>
        <article className="metric-card"><span className="metric-label">Receipts</span><strong className="metric-value">{state.receipts.length}</strong><span className="metric-note">Posted to stock</span></article>
      </div>
      <Panel title="Purchase orders" note="Track order commitments and receiving progress.">
        {state.orders.length ? (
          <div className="table-wrap">
            <table><thead><tr><th>Order</th><th>Vendor</th><th>Expected</th><th>Lines</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>{state.orders.map((order) => <tr key={order.id}><td><strong>{order.number}</strong><span>{order.buyer}</span></td><td>{order.vendorId}</td><td>{shortDate(order.expectedAt)}</td><td>{order.lines.length}</td><td>{money(purchaseOrderTotal(order).total)}</td><td><Badge tone={order.status}>{order.status}</Badge></td></tr>)}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No purchase orders" detail="Create a catalog item and issue the first parts purchase order." />}
      </Panel>
    </div>
  );
}

function StockWorkspace({ state, onNewCount, onPost }: { state: GovernanceState; onNewCount: () => void; onPost: (id: Id) => void }) {
  const recommendations = useMemo(() => recommendedOrders(state.catalog, state.balances, "main"), [state.catalog, state.balances]);
  return (
    <div className="page-stack">
      <Panel title="Stock balances" note="Available quantity reflects reservations." actions={<button className="button primary" onClick={onNewCount} disabled={!state.balances.length}><Warehouse /> Start count</button>}>
        {state.balances.length ? <div className="table-wrap"><table><thead><tr><th>Part</th><th>Location</th><th>On hand</th><th>Reserved</th><th>Available</th><th>Average cost</th></tr></thead><tbody>{state.balances.map((balance) => <tr key={`${balance.partId}:${balance.locationId}`}><td>{state.catalog.find((item) => item.id === balance.partId)?.description ?? balance.partId}</td><td>{balance.locationId}</td><td>{balance.onHand}</td><td>{balance.reserved}</td><td><strong>{balance.available}</strong></td><td>{money(balance.averageCost)}</td></tr>)}</tbody></table></div> : <EmptyState title="No stock balances" detail="Receiving a purchase order creates its first inventory balance." />}
      </Panel>
      <div className="dashboard-grid">
        <Panel title="Reorder recommendations" note="Generated from available stock and catalog thresholds.">
          {recommendations.length ? <div className="list">{recommendations.map((item) => <div className="list-row" key={item.part.id}><div className="grow"><strong>{item.part.description}</strong><span>{item.available} available · reorder point {item.part.reorderPoint}</span></div><Badge tone={item.part.critical ? "critical" : "neutral"}>{item.suggestedQuantity} units</Badge><strong>{money(item.estimatedCost)}</strong></div>)}</div> : <EmptyState title="Stock within thresholds" detail="No replenishment recommendations are currently generated." />}
        </Panel>
        <Panel title="Cycle counts" note="Variance reasons are mandatory before posting.">
          {state.counts.length ? <div className="list">{state.counts.map((count) => <div className="list-row" key={count.id}><div className="grow"><strong>{count.number}</strong><span>{count.locationId} · {count.lines.length} parts</span></div><Badge tone={count.status}>{count.status}</Badge>{count.status === "review" ? <button className="button" onClick={() => onPost(count.id)}>Post</button> : null}</div>)}</div> : <EmptyState title="No cycle counts" detail="Create a count from current stock balances." />}
        </Panel>
      </div>
    </div>
  );
}

function TrainingWorkspace({ state, vehicles, onNewCourse, onEnroll, onComplete }: { state: GovernanceState; vehicles: Vehicle[]; onNewCourse: () => void; onEnroll: () => void; onComplete: (id: Id) => void }) {
  const sampleVehicle = vehicles[0];
  const findings = sampleVehicle ? evaluateDriverEligibility({
    driverId: "driver-a",
    status: "active",
    department: "Operations",
    licenseClass: "C",
    licenseExpiresAt: "2027-12-31",
    endorsements: ["Air brakes"],
    vehicleType: sampleVehicle.type,
    requiredEndorsements: [],
    asOf: today(),
  }, state.requirements, state.courses, state.enrollments) : [];
  return (
    <div className="page-stack">
      <div className="toolbar"><button className="button" onClick={onNewCourse}><Plus /> Course</button><button className="button primary" onClick={onEnroll} disabled={!state.courses.length}><UserCheck /> Enroll driver</button></div>
      <div className="dashboard-grid">
        <Panel title="Training catalog" note="Courses can create eligibility requirements.">
          {state.courses.length ? <div className="list">{state.courses.map((course) => <div className="list-row" key={course.id}><GraduationCap /><div className="grow"><strong>{course.code} · {course.title}</strong><span>{course.provider} · {course.validityMonths ? `${course.validityMonths} month validity` : "No expiry"}</span></div><Badge tone={course.active ? "active" : "neutral"}>{course.active ? "active" : "inactive"}</Badge></div>)}</div> : <EmptyState title="No training courses" detail="Add courses and map them to driver or vehicle requirements." />}
        </Panel>
        <Panel title="Eligibility preview" note="Current findings for the representative active driver.">
          {findings.length ? <div className="list">{findings.map((finding, index) => <div className="list-row" key={`${finding.code}:${index}`}><ShieldAlert /><div className="grow"><strong>{finding.code.replaceAll("-", " ")}</strong><span>{finding.message}</span></div><Badge tone={finding.blocking ? "critical" : "warning"}>{finding.blocking ? "blocking" : "advisory"}</Badge></div>)}</div> : <EmptyState title="Driver is eligible" detail="No license, endorsement, or training blockers were found." />}
        </Panel>
      </div>
      <Panel title="Enrollments" note="Record completions, scores, and calculated certificate expiry.">
        {state.enrollments.length ? <div className="table-wrap"><table><thead><tr><th>Driver</th><th>Course</th><th>Enrolled</th><th>Scheduled</th><th>Result</th><th>Action</th></tr></thead><tbody>{state.enrollments.map((entry) => <tr key={entry.id}><td>{entry.driverId}</td><td>{state.courses.find((item) => item.id === entry.courseId)?.title}</td><td>{shortDate(entry.enrolledAt)}</td><td>{entry.scheduledAt ? shortDate(entry.scheduledAt) : "Not scheduled"}</td><td><Badge tone={entry.result}>{entry.result}</Badge></td><td>{["enrolled", "scheduled"].includes(entry.result) ? <button className="button" onClick={() => onComplete(entry.id)}>Complete</button> : entry.expiresAt ? shortDate(entry.expiresAt) : "—"}</td></tr>)}</tbody></table></div> : <EmptyState title="No enrollments" detail="Enroll a driver after creating the training catalog." />}
      </Panel>
    </div>
  );
}

function ReplacementWorkspace({ scenarios, vehicles, onCreate }: { scenarios: ReplacementScenario[]; vehicles: Vehicle[]; onCreate: () => void }) {
  return (
    <Panel title="Replacement scenarios" note="Compare discounted retain and replace lifecycle costs." actions={<button className="button primary" onClick={onCreate}><Plus /> Scenario</button>}>
      {scenarios.length ? <div className="governance-card-grid">{scenarios.map((scenario) => {
        const result = evaluateReplacementScenario(scenario);
        const vehicle = vehicles.find((item) => item.id === scenario.vehicleId);
        return <article className="governance-card" key={scenario.id}><header><div><strong>{scenario.name}</strong><span>{vehicle?.unitNumber ?? scenario.vehicleId} · {scenario.horizonYears} years</span></div><Badge tone={result.recommendation === "replace" ? "warning" : "active"}>{result.recommendation}</Badge></header><dl><div><dt>Keep NPC</dt><dd>{money(result.keepNetPresentCost)}</dd></div><div><dt>Replace NPC</dt><dd>{money(result.replaceNetPresentCost)}</dd></div><div><dt>Savings</dt><dd>{money(Math.abs(result.savings))}</dd></div><div><dt>Break-even</dt><dd>{result.breakEvenYear ? `Year ${result.breakEvenYear}` : "Beyond horizon"}</dd></div></dl></article>;
      })}</div> : <EmptyState title="No replacement scenarios" detail="Model current operating costs against a candidate replacement." />}
    </Panel>
  );
}

const defaultWeights: VendorScoreWeights = { delivery: 25, quality: 30, responsiveness: 15, commercial: 15, safety: 15 };

function VendorWorkspace({ evaluations, vendorNames, onCreate }: { evaluations: VendorEvaluation[]; vendorNames: Record<string, string>; onCreate: () => void }) {
  const ranked = rankVendors(evaluations, defaultWeights);
  return (
    <Panel title="Vendor scorecards" note="Weighted delivery, quality, responsiveness, commercial, and safety results." actions={<button className="button primary" onClick={onCreate}><Plus /> Evaluation</button>}>
      {ranked.length ? <div className="table-wrap"><table><thead><tr><th>Rank</th><th>Vendor</th><th>Delivery</th><th>Quality</th><th>Response</th><th>Safety</th><th>Overall</th><th>Grade</th></tr></thead><tbody>{ranked.map(({ evaluation, score }, index) => <tr key={evaluation.id}><td>{index + 1}</td><td><strong>{vendorNames[evaluation.vendorId] ?? evaluation.vendorId}</strong><span>{score.flags.join(" · ") || "No performance flags"}</span></td><td>{score.delivery.toFixed(1)}%</td><td>{score.quality.toFixed(1)}%</td><td>{score.responsiveness.toFixed(1)}%</td><td>{score.safety.toFixed(1)}%</td><td><strong>{score.overall.toFixed(1)}</strong></td><td><Badge tone={score.grade === "A" ? "active" : score.grade === "D" ? "critical" : "warning"}>{score.grade}</Badge></td></tr>)}</tbody></table></div> : <EmptyState title="No scorecards" detail="Evaluate a vendor to establish a performance baseline." />}
    </Panel>
  );
}

function RetentionWorkspace({ state, onPolicy, onDocument, onHold }: { state: GovernanceState; onPolicy: () => void; onDocument: () => void; onHold: () => void }) {
  const queue = dispositionQueue(state.documents, state.policies, state.holds, today());
  return (
    <div className="page-stack">
      <div className="toolbar"><button className="button" onClick={onPolicy}><Plus /> Retention policy</button><button className="button primary" onClick={onDocument}><Archive /> Register document</button><button className="button" onClick={onHold}><Scale /> Legal hold</button></div>
      <div className="metrics-grid three">
        <article className="metric-card"><span className="metric-label">Retained documents</span><strong className="metric-value">{state.documents.length}</strong><span className="metric-note">{state.policies.length} policies</span></article>
        <article className="metric-card"><span className="metric-label">Disposition review</span><strong className="metric-value">{queue.length}</strong><span className="metric-note">Retention elapsed</span></article>
        <article className="metric-card"><span className="metric-label">Active legal holds</span><strong className="metric-value">{state.holds.filter((item) => item.active).length}</strong><span className="metric-note">Disposition suspended</span></article>
      </div>
      <Panel title="Disposition queue" note="Only records outside legal hold with elapsed retention appear.">
        {queue.length ? <div className="table-wrap"><table><thead><tr><th>Document</th><th>Type</th><th>Policy</th><th>Disposition date</th><th>Reason</th></tr></thead><tbody>{queue.map((item) => <tr key={item.document.id}><td><strong>{item.document.title}</strong></td><td>{item.document.documentType}</td><td>{item.policy?.name}</td><td>{item.dispositionAt ? shortDate(item.dispositionAt) : "—"}</td><td>{item.reason}</td></tr>)}</tbody></table></div> : <EmptyState title="No disposition candidates" detail="Documents remain retained, held, or have not reached their policy date." />}
      </Panel>
    </div>
  );
}

function AnalyticsWorkspace({ state, onCreate }: { state: GovernanceState; onCreate: () => void }) {
  const midpoint = new Date();
  midpoint.setDate(midpoint.getDate() - 30);
  const boundary = midpoint.toISOString().slice(0, 10);
  const current = state.observations.filter((item) => item.occurredAt >= boundary);
  const previous = state.observations.filter((item) => item.occurredAt < boundary);
  const metrics = managementMetrics(current, previous);
  return (
    <div className="page-stack">
      <Panel title="Management analytics" note="Current 30-day observations compared with prior recorded history." actions={<button className="button primary" onClick={onCreate}><Plus /> Observation</button>}>
        <div className="analytics-grid">{metrics.map((metric) => <article className="analytics-card" key={metric.key}><span>{metric.label}</span><strong>{metric.key.includes("cost") || metric.key === "purchasing" ? money(metric.value) : metric.value.toFixed(1)}</strong><Badge tone={metric.favorable ? "active" : "warning"}>{metric.variancePercent >= 0 ? "+" : ""}{metric.variancePercent.toFixed(1)}%</Badge><small>Previous: {metric.previousValue.toFixed(1)}</small></article>)}</div>
      </Panel>
      <Panel title="Observation ledger" note="The same normalized event model powers management comparisons.">
        {state.observations.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Category</th><th>Department</th><th>Amount</th><th>Quantity</th><th>Duration</th><th>Completed</th></tr></thead><tbody>{state.observations.map((item) => <tr key={item.id}><td>{shortDate(item.occurredAt)}</td><td>{item.category}</td><td>{item.department ?? "Unassigned"}</td><td>{money(item.amount)}</td><td>{item.quantity}</td><td>{item.durationHours} h</td><td>{item.completed ? "Yes" : "No"}</td></tr>)}</tbody></table></div> : <EmptyState title="No analytics observations" detail="Record normalized cost, downtime, safety, and completion observations." />}
      </Panel>
    </div>
  );
}

function ExportsWorkspace({ state, onControl, onRequest }: { state: GovernanceState; onControl: () => void; onRequest: () => void }) {
  return (
    <div className="page-stack">
      <div className="toolbar"><button className="button" onClick={onControl}><Plus /> Export control</button><button className="button primary" onClick={onRequest} disabled={!state.exportControls.length}><Scale /> Request export</button></div>
      <div className="dashboard-grid">
        <Panel title="Export controls" note="Role, field classification, transformation, approval, and volume rules.">
          {state.exportControls.length ? <div className="list">{state.exportControls.map((control) => <div className="list-row" key={control.id}><Scale /><div className="grow"><strong>{control.name}</strong><span>{control.entity} · {control.format.toUpperCase()} · max {control.maximumRecords.toLocaleString()}</span></div><Badge tone={control.active ? "active" : "neutral"}>{control.requireApproval ? "approval" : "self-service"}</Badge></div>)}</div> : <EmptyState title="No export controls" detail="Define who can export each entity and how sensitive fields are transformed." />}
        </Panel>
        <Panel title="Validated requests" note="Only requests satisfying their assigned control are persisted.">
          {state.exportRequests.length ? <div className="list">{state.exportRequests.map((request) => <div className="list-row" key={request.id}><CheckCircle2 /><div className="grow"><strong>{request.purpose}</strong><span>{request.requestedBy} · {request.recordCount.toLocaleString()} records</span></div><Badge tone={request.approval}>{request.approval}</Badge></div>)}</div> : <EmptyState title="No export requests" detail="Validated export requests will appear here with purpose and approval evidence." />}
        </Panel>
      </div>
    </div>
  );
}

function RecoveryForm({ vehicles, onClose, onSave }: { vehicles: Vehicle[]; onClose: () => void; onSave: (value: RecoveryCase) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      id: identifier("recovery"),
      claimId: text(data, "claimId"),
      vehicleId: text(data, "vehicleId"),
      openedAt: text(data, "openedAt"),
      incidentLocation: text(data, "location"),
      coordinator: text(data, "coordinator"),
      towVendorId: text(data, "towVendor") || undefined,
      storageLocation: text(data, "storage") || undefined,
      towCost: number(data, "towCost"),
      storageCost: number(data, "storageCost"),
      repairEstimate: number(data, "repairEstimate"),
      salvageEstimate: number(data, "salvageEstimate"),
      status: "reported",
      milestones: [],
    });
  };
  return <Modal title="Open accident recovery" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Claim reference<input name="claimId" required /></label><label>Vehicle<select name="vehicleId" required>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.unitNumber}</option>)}</select></label></div><div className="form-row"><label>Opened date<input name="openedAt" type="date" defaultValue={today()} required /></label><label>Coordinator<input name="coordinator" required /></label></div><label>Incident location<input name="location" required /></label><div className="form-row"><label>Tow vendor<input name="towVendor" /></label><label>Storage location<input name="storage" /></label></div><div className="form-row"><label>Tow cost<input name="towCost" type="number" min="0" step="0.01" defaultValue="0" /></label><label>Storage cost<input name="storageCost" type="number" min="0" step="0.01" defaultValue="0" /></label></div><div className="form-row"><label>Repair estimate<input name="repairEstimate" type="number" min="0" step="0.01" defaultValue="0" /></label><label>Salvage estimate<input name="salvageEstimate" type="number" min="0" step="0.01" defaultValue="0" /></label></div><FormActions onCancel={onClose} label="Open case" /></form></Modal>;
}

function PartForm({ onClose, onSave }: { onClose: () => void; onSave: (value: PartCatalogItem) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({ id: identifier("part"), sku: text(data, "sku"), description: text(data, "description"), category: text(data, "category"), unitOfMeasure: text(data, "unit"), standardCost: number(data, "cost"), reorderPoint: number(data, "reorderPoint"), reorderQuantity: number(data, "reorderQuantity"), maximumQuantity: number(data, "maximum"), leadTimeDays: number(data, "leadTime"), critical: data.get("critical") === "on", active: true });
  };
  return <Modal title="Catalog part" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>SKU<input name="sku" required /></label><label>Category<input name="category" required /></label></div><label>Description<input name="description" required /></label><div className="form-row"><label>Unit of measure<input name="unit" defaultValue="each" required /></label><label>Standard cost<input name="cost" type="number" min="0" step="0.01" required /></label></div><div className="form-row"><label>Reorder point<input name="reorderPoint" type="number" min="0" required /></label><label>Reorder quantity<input name="reorderQuantity" type="number" min="1" required /></label></div><div className="form-row"><label>Maximum quantity<input name="maximum" type="number" min="1" required /></label><label>Lead time days<input name="leadTime" type="number" min="0" required /></label></div><label className="check-label"><input name="critical" type="checkbox" /> Safety-critical part</label><FormActions onCancel={onClose} /></form></Modal>;
}

function OrderForm({ parts, vendors, onClose, onSave }: { parts: PartCatalogItem[]; vendors: { id: Id; name: string }[]; onClose: () => void; onSave: (value: PurchaseOrder) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const part = parts.find((item) => item.id === text(data, "partId"));
    onSave({ id: identifier("po"), number: text(data, "number"), vendorId: text(data, "vendorId"), orderedAt: text(data, "orderedAt"), expectedAt: text(data, "expectedAt"), buyer: text(data, "buyer"), currency: "USD", freight: number(data, "freight"), tax: number(data, "tax"), status: "sent", lines: [{ id: identifier("po-line"), partId: text(data, "partId"), orderedQuantity: number(data, "quantity"), receivedQuantity: 0, rejectedQuantity: 0, unitCost: number(data, "unitCost") || part?.standardCost || 0 }] });
  };
  return <Modal title="Create purchase order" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Order number<input name="number" required /></label><label>Buyer<input name="buyer" required /></label></div><label>Vendor<select name="vendorId" required>{vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select></label><div className="form-row"><label>Ordered date<input name="orderedAt" type="date" defaultValue={today()} required /></label><label>Expected date<input name="expectedAt" type="date" required /></label></div><label>Part<select name="partId" required>{parts.map((part) => <option key={part.id} value={part.id}>{part.sku} · {part.description}</option>)}</select></label><div className="form-row"><label>Quantity<input name="quantity" type="number" min="1" required /></label><label>Unit cost<input name="unitCost" type="number" min="0" step="0.01" required /></label></div><div className="form-row"><label>Freight<input name="freight" type="number" min="0" step="0.01" defaultValue="0" /></label><label>Tax<input name="tax" type="number" min="0" step="0.01" defaultValue="0" /></label></div><FormActions onCancel={onClose} label="Issue order" /></form></Modal>;
}

function ReceiptForm({ orders, onClose, onSave }: { orders: PurchaseOrder[]; onClose: () => void; onSave: (value: PartReceipt) => void }) {
  const order = orders.find((item) => !["received", "cancelled"].includes(item.status));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order) return;
    const data = new FormData(event.currentTarget);
    const line = order.lines[0];
    onSave({ id: identifier("receipt"), purchaseOrderId: order.id, receiptNumber: text(data, "number"), receivedAt: text(data, "receivedAt"), receivedBy: text(data, "receivedBy"), packingSlip: text(data, "packingSlip"), locationId: text(data, "location"), lines: [{ id: identifier("receipt-line"), purchaseOrderLineId: line.id, partId: line.partId, quantity: number(data, "quantity"), rejectedQuantity: number(data, "rejected"), rejectionReason: text(data, "reason") || undefined, lotNumber: text(data, "lot") || undefined, unitCost: line.unitCost }] });
  };
  return <Modal title="Receive purchase order" onClose={onClose}><form className="modal-form" onSubmit={submit}><p className="muted">{order ? `${order.number} · ${order.lines.length} line(s)` : "No receivable order."}</p><div className="form-row"><label>Receipt number<input name="number" required /></label><label>Packing slip<input name="packingSlip" required /></label></div><div className="form-row"><label>Received date<input name="receivedAt" type="date" defaultValue={today()} required /></label><label>Received by<input name="receivedBy" required /></label></div><div className="form-row"><label>Location<input name="location" defaultValue="main" required /></label><label>Lot number<input name="lot" /></label></div><div className="form-row"><label>Received quantity<input name="quantity" type="number" min="1" required /></label><label>Rejected quantity<input name="rejected" type="number" min="0" defaultValue="0" /></label></div><label>Rejection reason<input name="reason" /></label><FormActions onCancel={onClose} label="Post receipt" /></form></Modal>;
}

function CountForm({ balances, onClose, onSave }: { balances: StockBalance[]; onClose: () => void; onSave: (value: StockCount) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const locationId = text(data, "location");
    onSave({ id: identifier("count"), number: text(data, "number"), locationId, scheduledAt: text(data, "scheduledAt"), startedAt: today(), assignedTo: text(data, "assignedTo"), status: "review", lines: balances.filter((item) => item.locationId === locationId).map((balance) => ({ id: identifier("count-line"), partId: balance.partId, expectedQuantity: balance.onHand, countedQuantity: balance.onHand, reasonCode: "other", note: "Initial system-assisted count" })) });
  };
  const locations = [...new Set(balances.map((item) => item.locationId))];
  return <Modal title="Prepare cycle count" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Count number<input name="number" required /></label><label>Location<select name="location">{locations.map((location) => <option key={location}>{location}</option>)}</select></label></div><div className="form-row"><label>Scheduled date<input name="scheduledAt" type="date" defaultValue={today()} required /></label><label>Assigned to<input name="assignedTo" required /></label></div><p className="muted">All current balances at the location will be copied into a review count.</p><FormActions onCancel={onClose} label="Prepare count" /></form></Modal>;
}

function CourseForm({ onClose, onSave }: { onClose: () => void; onSave: (course: TrainingCourse, requirement?: TrainingRequirement) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const course: TrainingCourse = { id: identifier("course"), code: text(data, "code"), title: text(data, "title"), provider: text(data, "provider"), validityMonths: number(data, "validity") || undefined, requiredLicenseClasses: text(data, "license") ? [text(data, "license")] : [], requiredVehicleTypes: text(data, "vehicleType") ? [text(data, "vehicleType") as Vehicle["type"]] : [], active: true };
    const requirement = data.get("mandatory") === "on" ? { id: identifier("requirement"), courseId: course.id, licenseClass: text(data, "license") || undefined, vehicleType: text(data, "vehicleType") as Vehicle["type"] || undefined, graceDays: number(data, "grace"), mandatory: true } : undefined;
    onSave(course, requirement);
  };
  return <Modal title="Add training course" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Course code<input name="code" required /></label><label>Provider<input name="provider" required /></label></div><label>Title<input name="title" required /></label><div className="form-row"><label>Validity months<input name="validity" type="number" min="0" /></label><label>Grace days<input name="grace" type="number" min="0" defaultValue="0" /></label></div><div className="form-row"><label>License class<input name="license" /></label><label>Vehicle type<select name="vehicleType"><option value="">Any</option><option value="car">Car</option><option value="van">Van</option><option value="truck">Truck</option><option value="suv">SUV</option><option value="equipment">Equipment</option></select></label></div><label className="check-label"><input name="mandatory" type="checkbox" /> Mandatory eligibility requirement</label><FormActions onCancel={onClose} /></form></Modal>;
}

function EnrollmentForm({ courses, onClose, onSave }: { courses: TrainingCourse[]; onClose: () => void; onSave: (value: TrainingEnrollment) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({ id: identifier("enrollment"), driverId: text(data, "driverId"), courseId: text(data, "courseId"), enrolledAt: today(), scheduledAt: text(data, "scheduledAt") || undefined, result: text(data, "scheduledAt") ? "scheduled" : "enrolled" });
  };
  return <Modal title="Enroll driver" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Driver ID<input name="driverId" required /></label><label>Course<select name="courseId">{courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}</select></label><label>Scheduled date<input name="scheduledAt" type="date" /></label><FormActions onCancel={onClose} label="Enroll" /></form></Modal>;
}

function CompletionForm({ enrollment, course, onClose, onSave }: { enrollment?: TrainingEnrollment; course?: TrainingCourse; onClose: () => void; onSave: (value: TrainingEnrollment) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!enrollment || !course) return;
    const data = new FormData(event.currentTarget);
    onSave(completeTraining(enrollment, course, text(data, "completedAt"), number(data, "score"), data.get("passed") === "on"));
  };
  return <Modal title="Complete training" onClose={onClose}><form className="modal-form" onSubmit={submit}><p>{course?.title}</p><div className="form-row"><label>Completed date<input name="completedAt" type="date" defaultValue={today()} required /></label><label>Score<input name="score" type="number" min="0" max="100" required /></label></div><label className="check-label"><input name="passed" type="checkbox" /> Driver passed the course</label><FormActions onCancel={onClose} label="Record result" /></form></Modal>;
}

function ScenarioForm({ vehicles, onClose, onSave }: { vehicles: Vehicle[]; onClose: () => void; onSave: (value: ReplacementScenario) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({ id: identifier("scenario"), name: text(data, "name"), vehicleId: text(data, "vehicleId"), horizonYears: number(data, "horizon"), annualDiscountRate: number(data, "discount") / 100, annualInflationRate: number(data, "inflation") / 100, currentMarketValue: number(data, "marketValue"), currentAnnualMaintenance: number(data, "currentMaintenance"), currentAnnualFuel: number(data, "currentFuel"), currentAnnualDowntimeHours: number(data, "currentDowntime"), downtimeHourlyCost: number(data, "downtimeCost"), expectedMaintenanceGrowth: number(data, "growth") / 100, replacementPurchasePrice: number(data, "purchasePrice"), replacementAnnualMaintenance: number(data, "replacementMaintenance"), replacementAnnualFuel: number(data, "replacementFuel"), replacementAnnualDowntimeHours: number(data, "replacementDowntime"), replacementResidualValue: number(data, "residual"), incentives: number(data, "incentives"), disposalCost: number(data, "disposal") });
  };
  return <Modal title="Model replacement scenario" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Scenario name<input name="name" required /></label><label>Vehicle<select name="vehicleId">{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.unitNumber}</option>)}</select></label></div><div className="form-row"><label>Horizon years<input name="horizon" type="number" min="1" max="20" defaultValue="5" required /></label><label>Discount rate %<input name="discount" type="number" min="0" step="0.1" defaultValue="7" /></label></div><div className="form-row"><label>Inflation rate %<input name="inflation" type="number" min="0" step="0.1" defaultValue="2.5" /></label><label>Maintenance growth %<input name="growth" type="number" min="0" step="0.1" defaultValue="8" /></label></div><fieldset><legend>Current vehicle</legend><div className="form-row"><label>Market value<input name="marketValue" type="number" min="0" required /></label><label>Annual maintenance<input name="currentMaintenance" type="number" min="0" required /></label></div><div className="form-row"><label>Annual fuel<input name="currentFuel" type="number" min="0" required /></label><label>Downtime hours<input name="currentDowntime" type="number" min="0" required /></label></div></fieldset><fieldset><legend>Replacement</legend><div className="form-row"><label>Purchase price<input name="purchasePrice" type="number" min="0" required /></label><label>Annual maintenance<input name="replacementMaintenance" type="number" min="0" required /></label></div><div className="form-row"><label>Annual fuel<input name="replacementFuel" type="number" min="0" required /></label><label>Downtime hours<input name="replacementDowntime" type="number" min="0" required /></label></div><div className="form-row"><label>Residual value<input name="residual" type="number" min="0" defaultValue="0" /></label><label>Incentives<input name="incentives" type="number" min="0" defaultValue="0" /></label></div></fieldset><div className="form-row"><label>Downtime hourly cost<input name="downtimeCost" type="number" min="0" defaultValue="75" /></label><label>Disposal cost<input name="disposal" type="number" min="0" defaultValue="0" /></label></div><FormActions onCancel={onClose} label="Evaluate" /></form></Modal>;
}

function EvaluationForm({ vendors, onClose, onSave }: { vendors: { id: Id; name: string }[]; onClose: () => void; onSave: (value: VendorEvaluation) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const evaluation: VendorEvaluation = { id: identifier("evaluation"), vendorId: text(data, "vendorId"), periodStart: text(data, "periodStart"), periodEnd: text(data, "periodEnd"), evaluator: text(data, "evaluator"), onTimeDeliveries: number(data, "onTime"), totalDeliveries: number(data, "deliveries"), acceptedItems: number(data, "accepted"), totalItems: number(data, "items"), quotedJobs: number(data, "quoted"), wonJobs: number(data, "won"), invoiceDisputes: number(data, "disputes"), safetyIncidents: number(data, "incidents"), averageResponseHours: number(data, "response"), averageCompletionHours: number(data, "completion"), spend: number(data, "spend") };
    scoreVendor(evaluation, defaultWeights);
    onSave(evaluation);
  };
  return <Modal title="Evaluate vendor" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Vendor<select name="vendorId">{vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select></label><label>Evaluator<input name="evaluator" required /></label></div><div className="form-row"><label>Period start<input name="periodStart" type="date" required /></label><label>Period end<input name="periodEnd" type="date" defaultValue={today()} required /></label></div><div className="form-row"><label>On-time deliveries<input name="onTime" type="number" min="0" required /></label><label>Total deliveries<input name="deliveries" type="number" min="0" required /></label></div><div className="form-row"><label>Accepted items<input name="accepted" type="number" min="0" required /></label><label>Total items<input name="items" type="number" min="0" required /></label></div><div className="form-row"><label>Quoted jobs<input name="quoted" type="number" min="0" defaultValue="0" /></label><label>Won jobs<input name="won" type="number" min="0" defaultValue="0" /></label></div><div className="form-row"><label>Invoice disputes<input name="disputes" type="number" min="0" defaultValue="0" /></label><label>Safety incidents<input name="incidents" type="number" min="0" defaultValue="0" /></label></div><div className="form-row"><label>Average response hours<input name="response" type="number" min="0" step="0.1" required /></label><label>Average completion hours<input name="completion" type="number" min="0" step="0.1" required /></label></div><label>Period spend<input name="spend" type="number" min="0" step="0.01" required /></label><FormActions onCancel={onClose} /></form></Modal>;
}

function RetentionPolicyForm({ onClose, onSave }: { onClose: () => void; onSave: (value: RetentionPolicy) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ id: identifier("retention"), name: text(data, "name"), documentType: text(data, "type"), jurisdiction: text(data, "jurisdiction"), retainYears: number(data, "years"), trigger: text(data, "trigger") as RetentionPolicy["trigger"], legalHoldOverrides: true, active: true }); };
  return <Modal title="Create retention policy" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Policy name<input name="name" required /></label><div className="form-row"><label>Document type<input name="type" required /></label><label>Jurisdiction<input name="jurisdiction" required /></label></div><div className="form-row"><label>Retention years<input name="years" type="number" min="1" max="100" required /></label><label>Trigger<select name="trigger"><option value="created">Created</option><option value="expired">Expired</option><option value="vehicle-disposed">Vehicle disposed</option><option value="driver-separated">Driver separated</option><option value="claim-closed">Claim closed</option></select></label></div><FormActions onCancel={onClose} /></form></Modal>;
}

function DocumentForm({ onClose, onSave }: { onClose: () => void; onSave: (value: RetainedDocument) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ id: identifier("document"), title: text(data, "title"), documentType: text(data, "type"), createdAt: text(data, "createdAt"), triggerAt: text(data, "triggerAt") || undefined, vehicleId: text(data, "vehicleId") || undefined, driverId: text(data, "driverId") || undefined, claimId: text(data, "claimId") || undefined, dispositionStatus: "retained" }); };
  return <Modal title="Register retained document" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Title<input name="title" required /></label><div className="form-row"><label>Document type<input name="type" required /></label><label>Created date<input name="createdAt" type="date" defaultValue={today()} required /></label></div><label>Retention trigger date<input name="triggerAt" type="date" /></label><div className="form-row"><label>Vehicle ID<input name="vehicleId" /></label><label>Driver ID<input name="driverId" /></label></div><label>Claim ID<input name="claimId" /></label><FormActions onCancel={onClose} /></form></Modal>;
}

function HoldForm({ onClose, onSave }: { onClose: () => void; onSave: (value: LegalHold) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ id: identifier("hold"), name: text(data, "name"), matterReference: text(data, "reference"), issuedAt: text(data, "issuedAt"), custodian: text(data, "custodian"), documentTypes: text(data, "types").split(",").map((item) => item.trim()).filter(Boolean), vehicleIds: text(data, "vehicles").split(",").map((item) => item.trim()).filter(Boolean), driverIds: text(data, "drivers").split(",").map((item) => item.trim()).filter(Boolean), active: true }); };
  return <Modal title="Issue legal hold" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Hold name<input name="name" required /></label><label>Matter reference<input name="reference" required /></label></div><div className="form-row"><label>Issued date<input name="issuedAt" type="date" defaultValue={today()} required /></label><label>Custodian<input name="custodian" required /></label></div><label>Document types (comma separated)<input name="types" /></label><label>Vehicle IDs (comma separated)<input name="vehicles" /></label><label>Driver IDs (comma separated)<input name="drivers" /></label><FormActions onCancel={onClose} label="Issue hold" /></form></Modal>;
}

function ObservationForm({ onClose, onSave }: { onClose: () => void; onSave: (value: AnalyticsObservation) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ id: identifier("observation"), occurredAt: text(data, "occurredAt"), category: text(data, "category") as AnalyticsObservation["category"], vehicleId: text(data, "vehicleId") || undefined, department: text(data, "department") || undefined, vendorId: text(data, "vendorId") || undefined, amount: number(data, "amount"), quantity: number(data, "quantity"), durationHours: number(data, "duration"), completed: data.get("completed") === "on" }); };
  return <Modal title="Record analytics observation" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Date<input name="occurredAt" type="date" defaultValue={today()} required /></label><label>Category<select name="category"><option>fuel</option><option>maintenance</option><option>downtime</option><option>incident</option><option>dispatch</option><option>purchase</option><option>training</option><option>compliance</option></select></label></div><div className="form-row"><label>Department<input name="department" /></label><label>Vehicle ID<input name="vehicleId" /></label></div><label>Vendor ID<input name="vendorId" /></label><div className="form-row"><label>Amount<input name="amount" type="number" step="0.01" defaultValue="0" /></label><label>Quantity<input name="quantity" type="number" step="0.01" defaultValue="0" /></label></div><label>Duration hours<input name="duration" type="number" step="0.1" defaultValue="0" /></label><label className="check-label"><input name="completed" type="checkbox" /> Completed successfully</label><FormActions onCancel={onClose} /></form></Modal>;
}

function ExportControlForm({ onClose, onSave }: { onClose: () => void; onSave: (value: ExportControl) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ id: identifier("export-control"), name: text(data, "name"), entity: text(data, "entity"), format: text(data, "format") as "csv" | "json", allowedRoles: text(data, "roles").split(",").map((item) => item.trim()).filter(Boolean), fields: text(data, "fields").split(",").map((item) => item.trim()).filter(Boolean).map((source) => ({ source, label: source, classification: "internal", transformation: source.toLowerCase().includes("license") ? "mask" : "none" })), requireApproval: data.get("approval") === "on", maximumRecords: number(data, "maximum"), includeHeader: true, active: true }); };
  return <Modal title="Define export control" onClose={onClose}><form className="modal-form" onSubmit={submit}><div className="form-row"><label>Name<input name="name" required /></label><label>Entity<input name="entity" required /></label></div><div className="form-row"><label>Format<select name="format"><option value="csv">CSV</option><option value="json">JSON</option></select></label><label>Maximum records<input name="maximum" type="number" min="1" defaultValue="1000" required /></label></div><label>Allowed roles (comma separated)<input name="roles" required /></label><label>Fields (comma separated)<input name="fields" required /></label><label className="check-label"><input name="approval" type="checkbox" /> Approval required</label><FormActions onCancel={onClose} /></form></Modal>;
}

function ExportRequestForm({ controls, onClose, onSave }: { controls: ExportControl[]; onClose: () => void; onSave: (value: ExportRequest) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave({ id: identifier("export-request"), controlId: text(data, "controlId"), requestedAt: today(), requestedBy: text(data, "requestedBy"), requestedRole: text(data, "role"), recordCount: number(data, "records"), purpose: text(data, "purpose"), approval: data.get("approved") === "on" ? "approved" : "not-required" }); };
  return <Modal title="Validate export request" onClose={onClose}><form className="modal-form" onSubmit={submit}><label>Control<select name="controlId">{controls.map((control) => <option key={control.id} value={control.id}>{control.name}</option>)}</select></label><div className="form-row"><label>Requested by<input name="requestedBy" required /></label><label>Role<input name="role" required /></label></div><label>Business purpose<textarea name="purpose" required /></label><label>Record count<input name="records" type="number" min="1" required /></label><label className="check-label"><input name="approved" type="checkbox" /> Approval evidence attached</label><FormActions onCancel={onClose} label="Validate request" /></form></Modal>;
}
