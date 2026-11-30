import { useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  CalendarClock,
  Car,
  Check,
  ChevronRight,
  ClipboardCheck,
  Download,
  Fuel,
  Gauge,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Upload,
  Wrench,
  X,
  Users,
  Warehouse,
  FileCheck2,
  ChartNoAxesCombined,
  CircleHelp,
  Zap,
  Disc3,
  Database,
  UserCog,
  CalendarRange,
  FileUp,
  History,
} from "lucide-react";
import {
  BrowserRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useFleet } from "./data/FleetContext";
import {
  allForecasts,
  dashboardMetrics,
  fuelEfficiencyForVehicle,
  money,
  preciseMoney,
  priorityRank,
  relativeDue,
  shortDate,
  vehicleDisplayName,
  workOrderTotal,
} from "./domain/rules";
import type { ServiceForecast, WorkOrderStatus } from "./domain/types";
import {
  CompliancePage,
  DriversPage,
  EnergyPage,
  HelpPage,
  InventoryPage,
  ReportsPage,
} from "./features/OperationsPages";
import {
  AccessPage,
  DataCenterPage,
  MaintenanceControlPage,
  TiresPage,
} from "./features/AdvancedPages";
import {
  AssetLifecyclePage,
  NotificationsPage,
  ReservationsPage,
  TelematicsImportPage,
} from "./features/PersistentWorkflows";
import { MaintenancePlansPage } from "./features/MaintenancePlansPage";
import { EnterpriseOperationsPage } from "./pages/EnterpriseOperationsPage";
import "./App.css";

const titles: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Fleet overview",
    subtitle: "Maintenance health and daily priorities",
  },
  "/vehicles": {
    title: "Vehicles",
    subtitle: "Assets, assignment and availability",
  },
  "/schedules": {
    title: "Service schedules",
    subtitle: "Forecasted preventive and regulatory work",
  },
  "/inspections": {
    title: "Inspections & defects",
    subtitle: "Safety checks and corrective actions",
  },
  "/work-orders": {
    title: "Work orders",
    subtitle: "Parts, labor and repair progress",
  },
  "/fuel": {
    title: "Fuel & efficiency",
    subtitle: "Consumption, spend and anomaly review",
  },
  "/vendors": {
    title: "Vendors & costs",
    subtitle: "Service partners and maintenance spend",
  },
  "/inventory": {
    title: "Parts & purchasing",
    subtitle: "Stock, reservations, movements and purchase orders",
  },
  "/drivers": {
    title: "Drivers & assignments",
    subtitle: "Credentials, training, incidents and vehicle pools",
  },
  "/compliance": {
    title: "Compliance",
    subtitle: "Documents, insurance, permits, campaigns and recalls",
  },
  "/energy": {
    title: "Fuel & energy controls",
    subtitle: "Cards, charging, battery health and bulk tanks",
  },
  "/reports": {
    title: "Reports & budgets",
    subtitle: "Cost allocation, TCO, downtime and replacement",
  },
  "/help": {
    title: "Help & onboarding",
    subtitle: "Workflow guidance and accessibility support",
  },
  "/components": {
    title: "Tires & batteries",
    subtitle: "Serialized components, positions, readings and lifecycle",
  },
  "/maintenance-control": {
    title: "Maintenance control",
    subtitle: "Work board, approvals, estimates and technicians",
  },
  "/maintenance-plans": {
    title: "Maintenance plans",
    subtitle: "Preventive policies, forecasts and bundled work",
  },
  "/data-center": {
    title: "Data center",
    subtitle: "Imports, reports, audit history and recovery",
  },
  "/access": {
    title: "Roles & permissions",
    subtitle: "Local profiles and workflow access",
  },
  "/asset-lifecycle": {
    title: "Asset lifecycle",
    subtitle: "Acquisition, depreciation, transitions and disposal",
  },
  "/reservations": {
    title: "Pools & reservations",
    subtitle: "Eligibility, availability, check-out and return",
  },
  "/meter-import": {
    title: "Meter import",
    subtitle: "Map, validate, correct and commit telematics readings",
  },
  "/notifications": {
    title: "Notifications",
    subtitle: "Operational inbox, rules, audiences and delivery",
  },
  "/enterprise-operations": {
    title: "Enterprise operations",
    subtitle: "Dispatch, claims, budgets, renewals and integrations",
  },
  "/reminders": {
    title: "Reminders",
    subtitle: "Upcoming administrative and fleet tasks",
  },
  "/settings": {
    title: "Settings & audit",
    subtitle: "Preferences, data controls and activity",
  },
};

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/vehicles", label: "Vehicles", icon: Truck },
  { to: "/asset-lifecycle", label: "Asset lifecycle", icon: History },
  { to: "/reservations", label: "Pools & reservations", icon: CalendarRange },
  { to: "/schedules", label: "Schedules", icon: CalendarClock },
  { to: "/inspections", label: "Inspections", icon: ClipboardCheck },
  { to: "/work-orders", label: "Work orders", icon: Wrench },
  { to: "/fuel", label: "Fuel", icon: Fuel },
  { to: "/vendors", label: "Vendors & costs", icon: Building2 },
  { to: "/inventory", label: "Parts & purchasing", icon: Warehouse },
  { to: "/components", label: "Tires & batteries", icon: Disc3 },
  { to: "/maintenance-control", label: "Maintenance control", icon: Wrench },
  {
    to: "/maintenance-plans",
    label: "Preventive plans",
    icon: ClipboardCheck,
  },
  { to: "/drivers", label: "Drivers", icon: Users },
  { to: "/compliance", label: "Compliance", icon: FileCheck2 },
  { to: "/energy", label: "Energy controls", icon: Zap },
  { to: "/reports", label: "Reports", icon: ChartNoAxesCombined },
  { to: "/data-center", label: "Data center", icon: Database },
  { to: "/meter-import", label: "Meter import", icon: FileUp },
  { to: "/notifications", label: "Notifications", icon: Bell },
  {
    to: "/enterprise-operations",
    label: "Enterprise operations",
    icon: ShieldCheck,
  },
  { to: "/access", label: "Roles & access", icon: UserCog },
  { to: "/reminders", label: "Reminders", icon: Bell },
  { to: "/settings", label: "Settings & audit", icon: Settings },
  { to: "/help", label: "Help", icon: CircleHelp },
];

function Shell({ children }: { children: ReactNode }) {
  const { state, storageError } = useFleet();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const heading = titles[location.pathname] ?? titles["/"];
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside
        className={menuOpen ? "sidebar open" : "sidebar"}
        aria-label="Primary navigation"
      >
        <div className="brand">
          <div className="brand-mark">
            <Activity size={21} />
          </div>
          <div>
            <strong>FleetWise</strong>
            <span>Maintenance command</span>
          </div>
          <button
            className="icon-button mobile-only"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          >
            <X />
          </button>
        </div>
        <nav>
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {label === "Reminders" && (
                <b className="nav-count">
                  {state.reminders.filter((r) => !r.completed).length}
                </b>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="health-dot" />
          <div>
            <strong>Local data</strong>
            <span>Saved in this browser</span>
          </div>
        </div>
      </aside>
      <div className="content">
        <header className="topbar">
          <button
            className="icon-button menu-button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </button>
          <div className="page-title">
            <h1>{heading.title}</h1>
            <p>{heading.subtitle}</p>
          </div>
          <div className="top-actions">
            <div className="search">
              <Search size={17} />
              <input aria-label="Quick search" placeholder="Search fleet…" />
            </div>
            <div className="avatar" title="Fleet Manager">
              FM
            </div>
          </div>
        </header>
        {storageError && (
          <div className="banner warning">
            <AlertTriangle size={18} />
            {storageError}
          </div>
        )}
        <main id="main">{children}</main>
      </div>
      {menuOpen && (
        <button
          className="scrim"
          onClick={() => setMenuOpen(false)}
          aria-label="Close navigation"
        />
      )}
    </div>
  );
}

function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

function Empty({
  icon: Icon = Package,
  title,
  detail,
}: {
  icon?: typeof Package;
  title: string;
  detail: string;
}) {
  return (
    <div className="empty">
      <Icon />
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}

function Metric({
  label,
  value,
  note,
  icon: Icon,
  tone = "blue",
}: {
  label: string;
  value: string | number;
  note: string;
  icon: typeof Car;
  tone?: string;
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}>
        <Icon size={20} />
      </div>
      <div className="metric-label">{label}</div>
      <strong className="metric-value">{value}</strong>
      <span className="metric-note">{note}</span>
    </article>
  );
}

function Section({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel-header">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function Dashboard() {
  const { state } = useFleet();
  const metrics = dashboardMetrics(state);
  const forecasts = allForecasts(state).slice(0, 5);
  const defects = [...state.defects]
    .filter((d) => d.status !== "resolved")
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority));
  const navigate = useNavigate();
  return (
    <div className="page-stack">
      <div className="metrics-grid">
        <Metric
          label="Active vehicles"
          value={metrics.activeVehicles}
          note={`${metrics.unavailableVehicles} unavailable`}
          icon={Truck}
        />
        <Metric
          label="Service overdue"
          value={metrics.overdueServices}
          note="Needs scheduling"
          icon={CalendarClock}
          tone="amber"
        />
        <Metric
          label="Open defects"
          value={metrics.openDefects}
          note={`${metrics.criticalDefects} critical`}
          icon={AlertTriangle}
          tone="red"
        />
        <Metric
          label="30-day operating cost"
          value={money(
            metrics.maintenanceSpend30Days + metrics.fuelSpend30Days,
          )}
          note="Maintenance + fuel"
          icon={Gauge}
          tone="green"
        />
      </div>
      <div className="dashboard-grid">
        <Section
          title="Service attention"
          action={
            <button
              className="link-button"
              onClick={() => navigate("/schedules")}
            >
              View all <ChevronRight size={15} />
            </button>
          }
        >
          <ForecastList forecasts={forecasts} />
        </Section>
        <Section
          title="Open defects"
          action={
            <button
              className="link-button"
              onClick={() => navigate("/inspections")}
            >
              Manage <ChevronRight size={15} />
            </button>
          }
        >
          <div className="list">
            {defects.slice(0, 4).map((defect) => {
              const vehicle = state.vehicles.find(
                (v) => v.id === defect.vehicleId,
              );
              return (
                <div className="list-row" key={defect.id}>
                  <div className={`status-icon ${defect.priority}`}>
                    <AlertTriangle size={17} />
                  </div>
                  <div className="grow">
                    <strong>{defect.title}</strong>
                    <span>
                      {vehicle?.unitNumber} · reported{" "}
                      {shortDate(defect.reportedAt)}
                    </span>
                  </div>
                  <Badge tone={defect.priority}>{defect.priority}</Badge>
                </div>
              );
            })}
          </div>
        </Section>
      </div>
      <div className="dashboard-grid lower">
        <Section title="Work in progress">
          <div className="list">
            {state.workOrders
              .filter((w) => !["completed", "cancelled"].includes(w.status))
              .slice(0, 4)
              .map((order) => {
                const vehicle = state.vehicles.find(
                  (v) => v.id === order.vehicleId,
                );
                return (
                  <div className="list-row" key={order.id}>
                    <div className="work-number">
                      {order.number.replace("WO-", "")}
                    </div>
                    <div className="grow">
                      <strong>{order.title}</strong>
                      <span>
                        {vehicle?.unitNumber} · {money(workOrderTotal(order))}
                      </span>
                    </div>
                    <Badge tone={order.status}>{order.status}</Badge>
                  </div>
                );
              })}
          </div>
        </Section>
        <Section title="Cost snapshot">
          <div className="cost-summary">
            <div>
              <span>Fuel, last 30 days</span>
              <strong>{money(metrics.fuelSpend30Days)}</strong>
            </div>
            <div>
              <span>Maintenance, last 30 days</span>
              <strong>{money(metrics.maintenanceSpend30Days)}</strong>
        </div>
        <div>
              <span>Open work order estimate</span>
              <strong>
                {money(
                  state.workOrders
                    .filter(
                      (o) => !["completed", "cancelled"].includes(o.status),
                    )
                    .reduce((sum, o) => sum + workOrderTotal(o), 0),
                )}
              </strong>
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}

function ForecastList({ forecasts }: { forecasts: ServiceForecast[] }) {
  if (!forecasts.length)
    return (
      <Empty
        icon={ShieldCheck}
        title="All caught up"
        detail="No active service schedules require attention."
      />
    );
  return (
    <div className="list">
      {forecasts.map((forecast) => (
        <div className="list-row" key={forecast.schedule.id}>
          <div className={`status-icon ${forecast.status}`}>
            <Wrench size={17} />
          </div>
          <div className="grow">
            <strong>{forecast.schedule.name}</strong>
            <span>
              {forecast.vehicle.unitNumber} ·{" "}
              {forecast.dueDate
                ? shortDate(forecast.dueDate)
                : `${forecast.dueOdometerKm?.toLocaleString()} km`}
            </span>
          </div>
          <Badge tone={forecast.status}>
            {forecast.status === "overdue"
              ? relativeDue(
                  Math.min(
                    forecast.daysRemaining ?? 9999,
                    forecast.kmRemaining !== undefined &&
                      forecast.kmRemaining < 0
                      ? -1
                      : 9999,
                  ),
                )
              : forecast.status.replace("-", " ")}
          </Badge>
        </div>
      ))}
    </div>
  );
}

function Vehicles() {
  const { state } = useFleet();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const filtered = state.vehicles.filter(
    (vehicle) =>
      (status === "all" || vehicle.status === status) &&
      `${vehicle.unitNumber} ${vehicle.make} ${vehicle.model} ${vehicle.licensePlate}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="page-stack">
      <div className="toolbar">
        <div className="field-search">
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search unit, make or plate"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="in-service">In service</option>
          <option value="out-of-service">Out of service</option>
          <option value="retired">Retired</option>
        </select>
        <button
          className="button primary"
          disabled
          title="Vehicle creation is represented in the architecture but disabled in this demo"
        >
          <Plus size={17} /> Add vehicle
        </button>
      </div>
      <div className="vehicle-grid">
        {filtered.map((vehicle) => {
          const openDefects = state.defects.filter(
            (d) => d.vehicleId === vehicle.id && d.status !== "resolved",
          ).length;
          return (
            <article className="vehicle-card" key={vehicle.id}>
              <div className="vehicle-card-head">
                <div className="vehicle-art">
                  <Truck />
                </div>
                <Badge tone={vehicle.status}>
                  {vehicle.status.replace("-", " ")}
                </Badge>
              </div>
              <h2>{vehicle.unitNumber}</h2>
              <p>
                {vehicle.year} {vehicle.make} {vehicle.model}
              </p>
              <dl>
                <div>
                  <dt>Odometer</dt>
                  <dd>{vehicle.odometerKm.toLocaleString()} km</dd>
                </div>
                <div>
                  <dt>Plate</dt>
                  <dd>{vehicle.licensePlate}</dd>
                </div>
                <div>
                  <dt>Driver</dt>
                  <dd>{vehicle.assignedDriver ?? "Unassigned"}</dd>
                </div>
                <div>
                  <dt>Open defects</dt>
                  <dd className={openDefects ? "danger-text" : ""}>
                    {openDefects}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
      {!filtered.length && (
        <Empty
          icon={Truck}
          title="No vehicles found"
          detail="Try clearing the search or changing the status filter."
        />
      )}
    </div>
  );
}

function Schedules() {
  const { state } = useFleet();
  const [filter, setFilter] = useState("all");
  const forecasts = allForecasts(state).filter(
    (forecast) => filter === "all" || forecast.status === filter,
  );
  return (
    <div className="page-stack">
      <div className="filter-tabs" role="group" aria-label="Schedule status">
        {["all", "overdue", "due-soon", "current"].map((value) => (
          <button
            key={value}
            className={filter === value ? "active" : ""}
            onClick={() => setFilter(value)}
          >
            {value.replace("-", " ")}
          </button>
        ))}
      </div>
      <Section
        title={`${forecasts.length} service items`}
        action={
          <span className="muted">
            Forecast uses date and odometer thresholds
          </span>
        }
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Vehicle</th>
                <th>Due</th>
                <th>Remaining</th>
                <th>Estimate</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {forecasts.map((forecast) => (
                <tr key={forecast.schedule.id}>
                  <td>
                    <strong>{forecast.schedule.name}</strong>
                    <span>{forecast.schedule.category}</span>
                  </td>
                  <td>{forecast.vehicle.unitNumber}</td>
                  <td>
                    {forecast.dueDate
                      ? shortDate(forecast.dueDate)
                      : "By odometer"}
                    {forecast.dueOdometerKm && (
                      <span>{forecast.dueOdometerKm.toLocaleString()} km</span>
                    )}
                  </td>
                  <td>
                    {forecast.daysRemaining !== undefined &&
                      `${forecast.daysRemaining} days`}
                    {forecast.kmRemaining !== undefined && (
                      <span>{forecast.kmRemaining.toLocaleString()} km</span>
                    )}
                  </td>
                  <td>{money(forecast.schedule.estimatedCost)}</td>
                  <td>
                    <Badge tone={forecast.status}>
                      {forecast.status.replace("-", " ")}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function Inspections() {
  const { state } = useFleet();
  const [tab, setTab] = useState<"defects" | "inspections">("defects");
  return (
    <div className="page-stack">
      <div className="filter-tabs">
        <button
          className={tab === "defects" ? "active" : ""}
          onClick={() => setTab("defects")}
        >
          Defects
        </button>
        <button
          className={tab === "inspections" ? "active" : ""}
          onClick={() => setTab("inspections")}
        >
          Inspection history
        </button>
      </div>
      {tab === "defects" ? (
        <Section title="Defect register">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Defect</th>
                  <th>Vehicle</th>
                  <th>Reported</th>
                  <th>Safety</th>
                  <th>Priority</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {[...state.defects]
                  .sort(
                    (a, b) =>
                      priorityRank(a.priority) - priorityRank(b.priority),
                  )
                  .map((defect) => (
                    <tr key={defect.id}>
                      <td>
                        <strong>{defect.title}</strong>
                        <span>{defect.description}</span>
                      </td>
                      <td>
                        {
                          state.vehicles.find((v) => v.id === defect.vehicleId)
                            ?.unitNumber
                        }
                      </td>
                      <td>
                        {shortDate(defect.reportedAt)}
                        <span>{defect.reportedBy}</span>
                      </td>
                      <td>
                        {defect.safetyRelated ? (
                          <span className="safety">
                            <ShieldCheck size={15} /> Safety-related
                          </span>
                        ) : (
                          "No"
                        )}
                      </td>
                      <td>
                        <Badge tone={defect.priority}>{defect.priority}</Badge>
                      </td>
                      <td>
                        <Badge tone={defect.status}>{defect.status}</Badge>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : (
        <div className="inspection-grid">
          {state.inspections.map((inspection) => {
            const failed = inspection.items.filter(
              (item) => item.result === "fail",
            ).length;
            return (
              <article className="inspection-card" key={inspection.id}>
                <header>
                  <div>
                    <strong>
                      {inspection.type.replace("-", " ")} inspection
                    </strong>
                    <span>
                      {vehicleDisplayName(
                        state.vehicles.find(
                          (v) => v.id === inspection.vehicleId,
                        ),
                      )}
                    </span>
                  </div>
                  <Badge tone={inspection.result}>
                    {inspection.result.replaceAll("-", " ")}
                  </Badge>
                </header>
                <dl>
                  <div>
                    <dt>Date</dt>
                    <dd>{shortDate(inspection.performedAt)}</dd>
                  </div>
                  <div>
                    <dt>Inspector</dt>
                    <dd>{inspection.inspector}</dd>
                  </div>
                  <div>
                    <dt>Odometer</dt>
                    <dd>{inspection.odometerKm.toLocaleString()} km</dd>
                  </div>
                  <div>
                    <dt>Failed items</dt>
                    <dd>{failed}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WorkOrders() {
  const { state, dispatch } = useFleet();
  const [filter, setFilter] = useState("open");
  const orders = state.workOrders.filter(
    (order) =>
      filter === "all" ||
      (filter === "open"
        ? !["completed", "cancelled"].includes(order.status)
        : order.status === filter),
  );
  return (
    <div className="page-stack">
      <div className="toolbar">
        <div className="filter-tabs compact">
          {["open", "all", "completed"].map((value) => (
            <button
              key={value}
              className={filter === value ? "active" : ""}
              onClick={() => setFilter(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <button className="button primary" disabled>
          <Plus size={17} /> New work order
        </button>
      </div>
      <div className="order-list">
        {orders.map((order) => {
          const vehicle = state.vehicles.find((v) => v.id === order.vehicleId);
          return (
            <article className="order-card" key={order.id}>
              <div className="order-main">
                <div className="order-id">{order.number}</div>
                <div>
                  <h2>{order.title}</h2>
                  <p>{vehicleDisplayName(vehicle)}</p>
                </div>
              </div>
              <div className="order-details">
                <div>
                  <span>Priority</span>
                  <Badge tone={order.priority}>{order.priority}</Badge>
                </div>
                <div>
                  <span>Parts</span>
                  <strong>
                    {money(
                      order.parts.reduce(
                        (sum, p) => sum + p.quantity * p.unitCost,
                        0,
                      ),
                    )}
                  </strong>
                </div>
                <div>
                  <span>Labor</span>
                  <strong>
                    {money(
                      order.labor.reduce(
                        (sum, l) => sum + l.hours * l.hourlyRate,
                        0,
                      ),
                    )}
                  </strong>
                </div>
                <div>
                  <span>Total</span>
                  <strong>{money(workOrderTotal(order))}</strong>
                </div>
              </div>
              <div className="order-status">
                <select
                  value={order.status}
                  onChange={(event) =>
                    dispatch({
                      type: "set-work-order-status",
                      id: order.id,
                      status: event.target.value as WorkOrderStatus,
                    })
                  }
                  aria-label={`Status for ${order.number}`}
                >
                  {[
                    "draft",
                    "scheduled",
                    "in-progress",
                    "waiting-parts",
                    "completed",
                    "cancelled",
                  ].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </div>
            </article>
          );
        })}
      </div>
      {!orders.length && (
        <Empty
          icon={Wrench}
          title="No matching work orders"
          detail="There are no work orders in this status."
        />
      )}
    </div>
  );
}

function FuelPage() {
  const { state } = useFleet();
  const [vehicleId, setVehicleId] = useState(state.vehicles[0]?.id ?? "");
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  const entries = vehicle
    ? fuelEfficiencyForVehicle(
        vehicle,
        state.fuelLogs,
        state.settings.anomalyThresholdPercent,
      )
    : [];
  const usable = entries.filter((entry) => entry.litersPer100Km);
  const average = usable.length
    ? usable.reduce((sum, entry) => sum + (entry.litersPer100Km ?? 0), 0) /
      usable.length
    : 0;
  const spend = state.fuelLogs
    .filter((log) => log.vehicleId === vehicleId)
    .reduce((sum, log) => sum + log.totalCost, 0);
  return (
    <div className="page-stack">
      <div className="toolbar">
        <select
          value={vehicleId}
          onChange={(event) => setVehicleId(event.target.value)}
          aria-label="Choose vehicle"
        >
          {state.vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.unitNumber} · {v.make} {v.model}
            </option>
          ))}
        </select>
        <span className="muted">
          Anomalies: more than {state.settings.anomalyThresholdPercent}% from
          vehicle average
        </span>
      </div>
      <div className="metrics-grid three">
        <Metric
          label="Average efficiency"
          value={average ? `${average.toFixed(1)} L/100 km` : "—"}
          note="Full-to-full fills"
          icon={Gauge}
          tone="green"
        />
        <Metric
          label="Recorded fuel spend"
          value={money(spend)}
          note={`${entries.length} fuel logs`}
          icon={Fuel}
        />
        <Metric
          label="Flagged fills"
          value={entries.filter((e) => e.isAnomaly).length}
          note="Needs review"
          icon={AlertTriangle}
          tone="amber"
        />
      </div>
      <Section title="Fuel log">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Odometer</th>
                <th>Volume</th>
                <th>Cost</th>
                <th>Efficiency</th>
                <th>Check</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.log.id}>
                  <td>
                    {shortDate(entry.log.fueledAt)}
                    <span>{entry.log.station}</span>
                  </td>
                  <td>{entry.log.odometerKm.toLocaleString()} km</td>
                  <td>{entry.log.liters.toFixed(1)} L</td>
                  <td>{preciseMoney(entry.log.totalCost)}</td>
                  <td>
                    {entry.litersPer100Km
                      ? `${entry.litersPer100Km.toFixed(1)} L/100 km`
                      : "Baseline"}
                  </td>
                  <td>
                    {entry.isAnomaly ? (
                      <span className="anomaly">
                        <AlertTriangle size={15} />
                        {entry.anomalyReason}
                      </span>
                    ) : (
                      <span className="ok">
                        <Check size={15} /> Expected
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function Vendors() {
  const { state } = useFleet();
  const totals = useMemo(
    () =>
      state.vendors.map((vendor) => ({
        vendor,
        orders: state.workOrders.filter(
          (order) => order.vendorId === vendor.id,
        ),
      })),
    [state],
  );
  return (
    <div className="page-stack">
      <div className="vendor-grid">
        {totals.map(({ vendor, orders }) => (
          <article className="vendor-card" key={vendor.id}>
            <header>
              <div className="vendor-logo">
                {vendor.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <h2>{vendor.name}</h2>
                <span>
                  ★ {vendor.rating.toFixed(1)} · {vendor.paymentTerms}
                </span>
              </div>
            </header>
            <div className="tag-row">
              {vendor.serviceTypes.map((type) => (
                <Badge key={type}>{type}</Badge>
              ))}
            </div>
            <dl>
              <div>
                <dt>Work orders</dt>
                <dd>{orders.length}</dd>
              </div>
              <div>
                <dt>Total awarded</dt>
                <dd>
                  {money(
                    orders.reduce(
                      (sum, order) => sum + workOrderTotal(order),
                      0,
                    ),
                  )}
                </dd>
              </div>
            </dl>
            <footer>
              <span>{vendor.email}</span>
              <span>{vendor.phone}</span>
            </footer>
          </article>
        ))}
      </div>
      <Section title="Maintenance cost by vehicle">
        <div className="cost-bars">
          {state.vehicles.map((vehicle) => {
            const total = state.workOrders
              .filter((order) => order.vehicleId === vehicle.id)
              .reduce((sum, order) => sum + workOrderTotal(order), 0);
            const max = Math.max(
              ...state.vehicles.map((v) =>
                state.workOrders
                  .filter((o) => o.vehicleId === v.id)
                  .reduce((sum, o) => sum + workOrderTotal(o), 0),
              ),
              1,
            );
            return (
              <div className="bar-row" key={vehicle.id}>
                <strong>{vehicle.unitNumber}</strong>
                <div className="bar-track">
                  <div
                    style={{ width: `${Math.max(2, (total / max) * 100)}%` }}
                  />
                </div>
                <span>{money(total)}</span>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function Reminders() {
  const { state, dispatch } = useFleet();
  const [showDone, setShowDone] = useState(false);
  const [today] = useState(() => Date.now());
  const reminders = state.reminders
    .filter((r) => showDone || !r.completed)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return (
    <div className="page-stack">
      <div className="toolbar">
        <label className="check-label">
          <input
            type="checkbox"
            checked={showDone}
            onChange={(e) => setShowDone(e.target.checked)}
          />{" "}
          Show completed
        </label>
        <button className="button primary" disabled>
          <Plus size={17} /> New reminder
        </button>
      </div>
      <Section title={`${reminders.length} reminders`}>
        <div className="reminder-list">
          {reminders.map((reminder) => {
            const vehicle = state.vehicles.find(
              (v) => v.id === reminder.vehicleId,
            );
            const days = Math.ceil(
              (new Date(reminder.dueDate).getTime() - today) / 86400000,
            );
            return (
              <div
                className={reminder.completed ? "reminder done" : "reminder"}
                key={reminder.id}
              >
                <button
                  className="check-button"
                  onClick={() =>
                    dispatch({ type: "toggle-reminder", id: reminder.id })
                  }
                  aria-label={`${reminder.completed ? "Reopen" : "Complete"} ${reminder.title}`}
                >
                  {reminder.completed && <Check size={16} />}
                </button>
                <div className="grow">
                  <strong>{reminder.title}</strong>
                  <span>
                    {vehicle?.unitNumber ?? "Fleet-wide"} · {reminder.kind}
                  </span>
                </div>
                <div
                  className={
                    days < 0 && !reminder.completed ? "due overdue" : "due"
                  }
                >
                  <strong>{shortDate(reminder.dueDate)}</strong>
                  <span>{relativeDue(days)}</span>
                </div>
                <Badge tone={reminder.priority}>{reminder.priority}</Badge>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function SettingsPage() {
  const { state, dispatch, exportData, importData } = useFleet();
  const [message, setMessage] = useState("");
  return (
    <div className="settings-grid">
      <Section title="Fleet preferences">
        <form className="settings-form" onSubmit={(e) => e.preventDefault()}>
          <label>
            Organization name
            <input
              value={state.settings.organizationName}
              onChange={(e) =>
                dispatch({
                  type: "update-settings",
                  settings: { organizationName: e.target.value },
                })
              }
            />
          </label>
          <div className="form-row">
            <label>
              Currency
              <select
                value={state.settings.currency}
                onChange={(e) =>
                  dispatch({
                    type: "update-settings",
                    settings: { currency: e.target.value as "USD" },
                  })
                }
              >
                <option>USD</option>
                <option>CAD</option>
                <option>EUR</option>
                <option>GBP</option>
              </select>
            </label>
            <label>
              Distance unit
              <select
                value={state.settings.distanceUnit}
                onChange={(e) =>
                  dispatch({
                    type: "update-settings",
                    settings: { distanceUnit: e.target.value as "km" },
                  })
                }
              >
                <option value="km">Kilometres</option>
                <option value="mi">Miles</option>
              </select>
            </label>
          </div>
          <div className="form-row">
            <label>
              Due-soon days
              <input
                type="number"
                min="1"
                max="180"
                value={state.settings.dueSoonDays}
                onChange={(e) =>
                  dispatch({
                    type: "update-settings",
                    settings: { dueSoonDays: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              Due-soon distance
              <input
                type="number"
                min="100"
                step="100"
                value={state.settings.dueSoonKm}
                onChange={(e) =>
                  dispatch({
                    type: "update-settings",
                    settings: { dueSoonKm: Number(e.target.value) },
                  })
                }
              />
            </label>
          </div>
          <label>
            Fuel anomaly threshold (%)
            <input
              type="number"
              min="5"
              max="100"
              value={state.settings.anomalyThresholdPercent}
              onChange={(e) =>
                dispatch({
                  type: "update-settings",
                  settings: { anomalyThresholdPercent: Number(e.target.value) },
                })
              }
            />
          </label>
        </form>
      </Section>
      <Section title="Data management">
        <div className="data-actions">
          <p>
            FleetWise stores data locally in this browser. Export a JSON backup
            before clearing site data.
          </p>
          <button className="button" onClick={exportData}>
            <Download size={17} /> Export backup
          </button>
          <label className="button">
            <Upload size={17} /> Import backup
            <input
              hidden
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  await importData(file);
                  setMessage("Backup imported successfully.");
                } catch (error) {
                  setMessage(
                    error instanceof Error ? error.message : "Import failed.",
                  );
                }
              }}
            />
          </label>
          <button
            className="button danger"
            onClick={() => {
              if (
                window.confirm(
                  "Reset all local data to the original demo dataset?",
                )
              )
                dispatch({ type: "reset-demo" });
            }}
          >
            Reset demo data
          </button>
          {message && <div className="inline-message">{message}</div>}
        </div>
      </Section>
      <Section title="Audit trail" className="audit-panel">
        <div className="audit-list">
          {state.audit.slice(0, 30).map((event) => (
            <div className="audit-row" key={event.id}>
              <div className="audit-mark" />
              <div className="grow">
                <strong>{event.summary}</strong>
                <span>
                  {event.actor} · {shortDate(event.occurredAt)} · {event.action}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function NotFound() {
  return (
    <div className="not-found">
      <SlidersHorizontal />
      <h2>Page not found</h2>
      <p>The fleet page you requested does not exist.</p>
      <NavLink className="button primary" to="/">
        Return to dashboard
      </NavLink>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/vehicles" element={<Vehicles />} />
          <Route path="/schedules" element={<Schedules />} />
          <Route path="/inspections" element={<Inspections />} />
          <Route path="/work-orders" element={<WorkOrders />} />
          <Route path="/fuel" element={<FuelPage />} />
          <Route path="/vendors" element={<Vendors />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/drivers" element={<DriversPage />} />
          <Route path="/compliance" element={<CompliancePage />} />
          <Route path="/energy" element={<EnergyPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/components" element={<TiresPage />} />
          <Route
            path="/maintenance-control"
            element={<MaintenanceControlPage />}
          />
          <Route
            path="/maintenance-plans"
            element={<MaintenancePlansPage />}
          />
          <Route path="/data-center" element={<DataCenterPage />} />
          <Route path="/access" element={<AccessPage />} />
          <Route path="/asset-lifecycle" element={<AssetLifecyclePage />} />
          <Route path="/reservations" element={<ReservationsPage />} />
          <Route path="/meter-import" element={<TelematicsImportPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route
            path="/enterprise-operations"
            element={<EnterpriseOperationsPage />}
          />
          <Route path="/dashboard" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Shell>
    </BrowserRouter>
  );
}
