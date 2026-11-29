import { useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  Battery,
  CalendarCheck,
  Check,
  ChevronRight,
  CircleGauge,
  ClipboardCheck,
  Clock3,
  FileClock,
  FileInput,
  Filter,
  History,
  Import,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  SlidersHorizontal,
  TimerReset,
  UploadCloud,
  UserCog,
  Wrench,
} from "lucide-react";
import { useFleet } from "../data/FleetContext";
import { money, shortDate, workOrderTotal } from "../domain/rules";

function Page({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="advanced-page">
      {actions && <div className="advanced-actions">{actions}</div>}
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
    <section className="advanced-panel">
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
  );
}

function Tabs<T extends string>({
  value,
  values,
  onChange,
}: {
  value: T;
  values: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="advanced-tabs" role="tablist">
      {values.map(([id, label]) => (
        <button
          key={id}
          role="tab"
          aria-selected={value === id}
          className={value === id ? "active" : ""}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Pill({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`advanced-pill ${tone}`}>{children}</span>;
}

function SearchBox({
  value,
  onChange,
  placeholder = "Search…",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="advanced-search">
      <Search size={15} />
      <span className="sr-only">Search</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}

const tires = [
  {
    id: "tire-101-fl",
    serial: "TIR-A10422",
    brand: "RoadCore",
    model: "Transit Pro",
    size: "235/65R16",
    vehicle: "VAN-101",
    position: "Front left",
    tread: 6.8,
    pressure: 338,
    mountedKm: 32100,
    currentKm: 48240,
    status: "mounted",
  },
  {
    id: "tire-101-fr",
    serial: "TIR-A10423",
    brand: "RoadCore",
    model: "Transit Pro",
    size: "235/65R16",
    vehicle: "VAN-101",
    position: "Front right",
    tread: 6.5,
    pressure: 335,
    mountedKm: 32100,
    currentKm: 48240,
    status: "mounted",
  },
  {
    id: "tire-202-rli",
    serial: "TIR-C20811",
    brand: "HaulMaster",
    model: "Drive D2",
    size: "11R22.5",
    vehicle: "TRK-202",
    position: "Rear left inner",
    tread: 3.2,
    pressure: 710,
    mountedKm: 116000,
    currentKm: 141920,
    status: "inspect",
  },
  {
    id: "tire-stock-1",
    serial: "TIR-S30114",
    brand: "RoadCore",
    model: "Transit Pro",
    size: "235/65R16",
    vehicle: "—",
    position: "Main stock",
    tread: 9.5,
    pressure: 0,
    mountedKm: 0,
    currentKm: 0,
    status: "in stock",
  },
];

const batteries = [
  {
    id: "bat-101",
    serial: "BAT-AGM-2218",
    vehicle: "VAN-101",
    chemistry: "AGM",
    installed: "2025-03-14",
    health: 88,
    voltage: 12.62,
    result: "good",
    warranty: "2028-03-14",
  },
  {
    id: "bat-201",
    serial: "BAT-HDV-1109",
    vehicle: "TRK-201",
    chemistry: "Lead-acid",
    installed: "2024-11-02",
    health: 71,
    voltage: 12.31,
    result: "recharge",
    warranty: "2026-11-02",
  },
  {
    id: "bat-202",
    serial: "BAT-HDV-1110",
    vehicle: "TRK-202",
    chemistry: "Lead-acid",
    installed: "2024-11-02",
    health: 58,
    voltage: 11.94,
    result: "replace",
    warranty: "2026-11-02",
  },
];

export function TiresPage() {
  const [tab, setTab] = useState<
    "tires" | "positions" | "rotations" | "batteries"
  >("tires");
  const [query, setQuery] = useState("");
  const visible = tires.filter((tire) =>
    `${tire.serial} ${tire.brand} ${tire.model} ${tire.vehicle}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const lowTread = tires.filter((tire) => tire.tread < 4);
  return (
    <Page
      actions={
        <>
          <button className="button">
            <ClipboardCheck size={16} /> Record reading
          </button>
          <button className="button primary">
            <Plus size={16} /> Add component
          </button>
        </>
      }
    >
      <div className="advanced-summary">
        <article>
          <CircleGauge />
          <span>
            Mounted tires
            <strong>
              {
                tires.filter(
                  (tire) =>
                    tire.status === "mounted" || tire.status === "inspect",
                ).length
              }
            </strong>
            <small>Across active fleet</small>
          </span>
        </article>
        <article className="warning">
          <AlertCircle />
          <span>
            Low tread alerts<strong>{lowTread.length}</strong>
            <small>Below 4.0 mm policy</small>
          </span>
        </article>
        <article>
          <RotateCcw />
          <span>
            Rotations due<strong>2</strong>
            <small>Within 1,500 km</small>
          </span>
        </article>
        <article>
          <Battery />
          <span>
            Battery attention
            <strong>
              {batteries.filter((battery) => battery.result !== "good").length}
            </strong>
            <small>Recharge or replace</small>
          </span>
        </article>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        values={[
          ["tires", "Tire register"],
          ["positions", "Vehicle positions"],
          ["rotations", "Rotations & readings"],
          ["batteries", "Batteries"],
        ]}
      />
      {tab === "tires" && (
        <Panel
          title="Serialized tire register"
          note="Purchase-to-retirement history follows each casing"
        >
          <div className="advanced-toolbar">
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder="Serial, brand or vehicle…"
            />
            <select aria-label="Tire status">
              <option>All statuses</option>
              <option>Mounted</option>
              <option>In stock</option>
              <option>Inspect</option>
            </select>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tire</th>
                  <th>Size</th>
                  <th>Vehicle / position</th>
                  <th>Tread</th>
                  <th>Pressure</th>
                  <th>Distance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((tire) => (
                  <tr key={tire.id}>
                    <td>
                      <strong>
                        {tire.brand} {tire.model}
                      </strong>
                      <span>{tire.serial}</span>
                    </td>
                    <td>{tire.size}</td>
                    <td>
                      <strong>{tire.vehicle}</strong>
                      <span>{tire.position}</span>
                    </td>
                    <td>{tire.tread.toFixed(1)} mm</td>
                    <td>{tire.pressure ? `${tire.pressure} kPa` : "—"}</td>
                    <td>
                      {tire.currentKm
                        ? `${(tire.currentKm - tire.mountedKm).toLocaleString()} km`
                        : "New stock"}
                    </td>
                    <td>
                      <Pill
                        tone={tire.status === "inspect" ? "danger" : "success"}
                      >
                        {tire.status}
                      </Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "positions" && (
        <Panel
          title="Vehicle tire map"
          note="Axle position, tread depth and pressure at a glance"
        >
          <div className="vehicle-tire-map">
            <aside>
              <strong>VAN-101</strong>
              <span>Ford Transit 250</span>
              <small>Last measured Nov 28</small>
            </aside>
            <div className="vehicle-outline">
              <i />
              <div className="axle">
                <button>
                  <b>FL</b>
                  <span>6.8 mm</span>
                  <small>338 kPa</small>
                </button>
                <hr />
                <button>
                  <b>FR</b>
                  <span>6.5 mm</span>
                  <small>335 kPa</small>
                </button>
              </div>
              <div className="axle rear">
                <button>
                  <b>RL</b>
                  <span>7.1 mm</span>
                  <small>340 kPa</small>
                </button>
                <hr />
                <button>
                  <b>RR</b>
                  <span>6.9 mm</span>
                  <small>342 kPa</small>
                </button>
              </div>
            </div>
          </div>
        </Panel>
      )}
      {tab === "rotations" && (
        <Panel
          title="Rotation planner"
          note="Recommendations preserve tire identity and distance history"
        >
          <div className="advanced-list">
            <div>
              <RotateCcw />
              <span>
                <strong>VAN-102 · Front-to-rear rotation</strong>
                <small>Due in 820 km · last rotated at 51,600 km</small>
              </span>
              <Pill tone="warning">Due soon</Pill>
              <button className="button">Schedule</button>
            </div>
            <div>
              <RotateCcw />
              <span>
                <strong>TRK-201 · Drive axle cross</strong>
                <small>1,320 km overdue · tread variance 1.8 mm</small>
              </span>
              <Pill tone="danger">Overdue</Pill>
              <button className="button">Schedule</button>
            </div>
          </div>
        </Panel>
      )}
      {tab === "batteries" && (
        <Panel
          title="Battery health register"
          note="Installation, diagnostic tests and warranty exposure"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Battery</th>
                  <th>Vehicle</th>
                  <th>Installed</th>
                  <th>Voltage</th>
                  <th>Health</th>
                  <th>Warranty</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {batteries.map((battery) => (
                  <tr key={battery.id}>
                    <td>
                      <strong>{battery.serial}</strong>
                      <span>{battery.chemistry}</span>
                    </td>
                    <td>{battery.vehicle}</td>
                    <td>{shortDate(battery.installed)}</td>
                    <td>{battery.voltage.toFixed(2)} V</td>
                    <td>
                      <div className="health-meter">
                        <i style={{ width: `${battery.health}%` }} />
                        <span>{battery.health}%</span>
                      </div>
                    </td>
                    <td>{shortDate(battery.warranty)}</td>
                    <td>
                      <Pill
                        tone={
                          battery.result === "replace"
                            ? "danger"
                            : battery.result === "recharge"
                              ? "warning"
                              : "success"
                        }
                      >
                        {battery.result}
                      </Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </Page>
  );
}

export function MaintenanceControlPage() {
  const { state } = useFleet();
  const [tab, setTab] = useState<
    "board" | "approvals" | "technicians" | "estimates"
  >("board");
  const [priority, setPriority] = useState("all");
  const visibleOrders = state.workOrders.filter(
    (order) => priority === "all" || order.priority === priority,
  );
  const columns = [
    "draft",
    "scheduled",
    "in-progress",
    "waiting-parts",
    "completed",
  ] as const;
  const approvalItems = visibleOrders.filter(
    (order) => workOrderTotal(order) >= 500,
  );
  return (
    <Page
      actions={
        <>
          <button className="button">
            <Filter size={16} /> Saved view: Open work
          </button>
          <button className="button primary">
            <Plus size={16} /> New work order
          </button>
        </>
      }
    >
      <div className="advanced-summary">
        <article>
          <Wrench />
          <span>
            Open work
            <strong>
              {
                state.workOrders.filter(
                  (order) => !["completed", "cancelled"].includes(order.status),
                ).length
              }
            </strong>
            <small>Across {state.vehicles.length} vehicles</small>
          </span>
        </article>
        <article className="warning">
          <Clock3 />
          <span>
            Waiting for parts
            <strong>
              {
                state.workOrders.filter(
                  (order) => order.status === "waiting-parts",
                ).length
              }
            </strong>
            <small>Purchasing follow-up</small>
          </span>
        </article>
        <article>
          <Shield />
          <span>
            Approvals pending<strong>{approvalItems.length}</strong>
            <small>Estimates above policy</small>
          </span>
        </article>
        <article>
          <CalendarCheck />
          <span>
            Technician capacity<strong>68%</strong>
            <small>Next 7 days booked</small>
          </span>
        </article>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        values={[
          ["board", "Work board"],
          ["approvals", "Approval queue"],
          ["technicians", "Technician schedule"],
          ["estimates", "Estimate variance"],
        ]}
      />
      {tab === "board" && (
        <Panel
          title="Maintenance workflow"
          note="Status transitions retain audit history"
          action={
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="all">All priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          }
        >
          <div className="work-board">
            {columns.map((column) => (
              <section key={column}>
                <header>
                  <span>{column.replace("-", " ")}</span>
                  <b>
                    {
                      visibleOrders.filter((order) => order.status === column)
                        .length
                    }
                  </b>
                </header>
                {visibleOrders
                  .filter((order) => order.status === column)
                  .map((order) => (
                    <article key={order.id}>
                      <div>
                        <strong>{order.number}</strong>
                        <Pill
                          tone={
                            order.priority === "critical"
                              ? "danger"
                              : order.priority === "high"
                                ? "warning"
                                : "default"
                          }
                        >
                          {order.priority}
                        </Pill>
                      </div>
                      <h3>{order.title}</h3>
                      <p>
                        {
                          state.vehicles.find(
                            (vehicle) => vehicle.id === order.vehicleId,
                          )?.unitNumber
                        }{" "}
                        · {money(workOrderTotal(order))}
                      </p>
                      <footer>
                        <span>{order.parts.length} parts</span>
                        <span>
                          {order.labor
                            .reduce((sum, line) => sum + line.hours, 0)
                            .toFixed(1)}{" "}
                          h
                        </span>
                      </footer>
                    </article>
                  ))}
              </section>
            ))}
          </div>
        </Panel>
      )}
      {tab === "approvals" && (
        <Panel
          title="Estimate approval queue"
          note="Threshold and role checks are cumulative"
        >
          <div className="advanced-list">
            {approvalItems.map((order) => (
              <div key={order.id}>
                <Shield />
                <span>
                  <strong>
                    {order.number} · {order.title}
                  </strong>
                  <small>
                    {
                      state.vehicles.find(
                        (vehicle) => vehicle.id === order.vehicleId,
                      )?.unitNumber
                    }{" "}
                    · requested by Fleet Manager
                  </small>
                </span>
                <strong>{money(workOrderTotal(order))}</strong>
                <button className="button">Review</button>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {tab === "technicians" && (
        <Panel
          title="Technician schedule"
          note="Skills, certification, shifts and conflicts are validated"
        >
          <div className="technician-calendar">
            <header>
              <span>Technician</span>
              {["Mon 30", "Tue 1", "Wed 2", "Thu 3", "Fri 4"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </header>
            {[
              ["Technician A", "Brake repair", "", "Annual inspection", "", ""],
              [
                "Technician B",
                "",
                "Engine service",
                "Engine service",
                "",
                "Tire rotation",
              ],
              [
                "Technician C",
                "Diagnostics",
                "",
                "",
                "Recall work",
                "Recall work",
              ],
            ].map(([name, ...days]) => (
              <div key={name}>
                <strong>{name}</strong>
                {days.map((task, index) => (
                  <span
                    key={`${name}-${index}`}
                    className={task ? "scheduled-task" : ""}
                  >
                    {task || "Available"}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </Panel>
      )}
      {tab === "estimates" && (
        <Panel
          title="Estimate-to-actual variance"
          note="Parts and labor variance inform planning"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Work order</th>
                  <th>Vehicle</th>
                  <th>Estimate</th>
                  <th>Actual</th>
                  <th>Variance</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {state.workOrders.map((order, index) => {
                  const actual = workOrderTotal(order);
                  const estimate = actual * (index === 0 ? 0.82 : 1.08);
                  const variance = actual - estimate;
                  return (
                    <tr key={order.id}>
                      <td>
                        <strong>{order.number}</strong>
                        <span>{order.title}</span>
                      </td>
                      <td>
                        {
                          state.vehicles.find(
                            (vehicle) => vehicle.id === order.vehicleId,
                          )?.unitNumber
                        }
                      </td>
                      <td>{money(estimate)}</td>
                      <td>{money(actual)}</td>
                      <td
                        className={
                          variance > 0 ? "negative-value" : "positive-value"
                        }
                      >
                        {variance > 0 ? "+" : ""}
                        {money(variance)}
                      </td>
                      <td>
                        <Pill
                          tone={
                            Math.abs(variance / estimate) > 0.1
                              ? "warning"
                              : "success"
                          }
                        >
                          {Math.abs(variance / estimate) > 0.1
                            ? "Review"
                            : "On plan"}
                        </Pill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </Page>
  );
}

const importJobs = [
  {
    id: "import-001",
    file: "meters-2026-11-28.csv",
    kind: "Odometer & hours",
    at: "2026-11-28T18:20:00Z",
    actor: "Fleet Manager",
    rows: 42,
    accepted: 39,
    rejected: 2,
    duplicates: 1,
    state: "committed",
  },
  {
    id: "import-002",
    file: "fuel-card-week-48.csv",
    kind: "Fuel transactions",
    at: "2026-11-28T09:10:00Z",
    actor: "Fleet Manager",
    rows: 118,
    accepted: 115,
    rejected: 0,
    duplicates: 3,
    state: "committed",
  },
  {
    id: "import-003",
    file: "parts-catalog.csv",
    kind: "Parts",
    at: "2026-11-27T16:42:00Z",
    actor: "Parts Clerk",
    rows: 64,
    accepted: 61,
    rejected: 3,
    duplicates: 0,
    state: "validated",
  },
];

export function DataCenterPage() {
  const { state, exportData, importData } = useFleet();
  const [tab, setTab] = useState<"imports" | "reports" | "audit" | "backup">(
    "imports",
  );
  const [message, setMessage] = useState("");
  const [auditQuery, setAuditQuery] = useState("");
  const audit = state.audit.filter((event) =>
    `${event.summary} ${event.actor} ${event.entityType}`
      .toLowerCase()
      .includes(auditQuery.toLowerCase()),
  );
  return (
    <Page
      actions={
        <>
          <button className="button">
            <Save size={16} /> Saved views
          </button>
          <button className="button primary">
            <Import size={16} /> New import
          </button>
        </>
      }
    >
      <div className="advanced-summary">
        <article>
          <FileInput />
          <span>
            Imported rows
            <strong>
              {importJobs.reduce((sum, job) => sum + job.accepted, 0)}
            </strong>
            <small>Across recent batches</small>
          </span>
        </article>
        <article className="warning">
          <AlertCircle />
          <span>
            Rejected rows
            <strong>
              {importJobs.reduce((sum, job) => sum + job.rejected, 0)}
            </strong>
            <small>Awaiting correction</small>
          </span>
        </article>
        <article>
          <FileClock />
          <span>
            Audit events<strong>{state.audit.length}</strong>
            <small>Browser-local history</small>
          </span>
        </article>
        <article>
          <UploadCloud />
          <span>
            Last backup<strong>Today</strong>
            <small>JSON export verified</small>
          </span>
        </article>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        values={[
          ["imports", "Import center"],
          ["reports", "Report builder"],
          ["audit", "Audit & undo"],
          ["backup", "Backup & restore"],
        ]}
      />
      {tab === "imports" && (
        <Panel
          title="Import batches"
          note="Preview, validate, quarantine errors, then commit"
        >
          <div className="import-drop">
            <UploadCloud />
            <div>
              <strong>Drop a CSV file to begin</strong>
              <p>Supported: meters, fuel, assets, parts and vendors</p>
            </div>
            <button className="button">Choose file</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Type</th>
                  <th>Imported</th>
                  <th>Rows</th>
                  <th>Accepted</th>
                  <th>Rejected</th>
                  <th>Duplicate</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {importJobs.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <strong>{job.file}</strong>
                      <span>{job.actor}</span>
                    </td>
                    <td>{job.kind}</td>
                    <td>{shortDate(job.at)}</td>
                    <td>{job.rows}</td>
                    <td>{job.accepted}</td>
                    <td>{job.rejected}</td>
                    <td>{job.duplicates}</td>
                    <td>
                      <Pill
                        tone={job.state === "committed" ? "success" : "warning"}
                      >
                        {job.state}
                      </Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "reports" && (
        <Panel
          title="Custom report builder"
          note="Choose dimensions, measures, filters and export format"
        >
          <div className="report-builder">
            <aside>
              <h3>Data source</h3>
              <label>
                Dataset
                <select>
                  <option>Work-order costs</option>
                  <option>Vehicle TCO</option>
                  <option>Fuel efficiency</option>
                  <option>Downtime</option>
                </select>
              </label>
              <h3>Group by</h3>
              <label>
                <input type="checkbox" defaultChecked /> Vehicle
              </label>
              <label>
                <input type="checkbox" /> Department
              </label>
              <label>
                <input type="checkbox" defaultChecked /> Month
              </label>
              <h3>Measures</h3>
              <label>
                <input type="checkbox" defaultChecked /> Total cost
              </label>
              <label>
                <input type="checkbox" defaultChecked /> Labor hours
              </label>
              <label>
                <input type="checkbox" /> Cost per kilometer
              </label>
            </aside>
            <main>
              <header>
                <div>
                  <strong>Monthly maintenance by vehicle</strong>
                  <span>5 vehicles · Jan–Nov 2026</span>
                </div>
                <button className="button">
                  <ArrowDownToLine size={15} /> Export CSV
                </button>
              </header>
              <div className="report-preview">
                <SlidersHorizontal />
                <p>
                  Report preview uses current filters and recalculates from
                  source records.
                </p>
                <div>
                  {state.vehicles.map((vehicle) => (
                    <span key={vehicle.id}>
                      <b>{vehicle.unitNumber}</b>
                      <i
                        style={{ width: `${30 + (vehicle.odometerKm % 65)}%` }}
                      />
                    </span>
                  ))}
                </div>
              </div>
            </main>
          </div>
        </Panel>
      )}
      {tab === "audit" && (
        <Panel
          title="Activity history"
          note="Entity changes retain actor, timestamp and summary"
          action={
            <SearchBox
              value={auditQuery}
              onChange={setAuditQuery}
              placeholder="Search history…"
            />
          }
        >
          <div className="history-timeline">
            {audit.map((event) => (
              <article key={event.id}>
                <i />
                <div>
                  <header>
                    <strong>{event.summary}</strong>
                    <Pill>{event.action}</Pill>
                  </header>
                  <p>
                    {event.actor} · {shortDate(event.occurredAt)} ·{" "}
                    {event.entityType}
                  </p>
                </div>
                <button className="icon-button" title="Review change">
                  <ChevronRight size={17} />
                </button>
              </article>
            ))}
          </div>
          {!audit.length && (
            <div className="advanced-empty">
              <History />
              <strong>No matching history</strong>
              <span>Change your search to see activity.</span>
            </div>
          )}
        </Panel>
      )}
      {tab === "backup" && (
        <div className="advanced-two-column">
          <Panel
            title="Export backup"
            note="Download all local operational records"
          >
            <div className="backup-card">
              <UploadCloud />
              <h3>Create a portable backup</h3>
              <p>
                The JSON file includes schema version and can be restored in
                FleetWise.
              </p>
              <button className="button primary" onClick={exportData}>
                Export now
              </button>
            </div>
          </Panel>
          <Panel
            title="Restore backup"
            note="Restore validates schema before replacement"
          >
            <div className="backup-card">
              <TimerReset />
              <h3>Restore from a FleetWise file</h3>
              <p>
                Current browser data is replaced only after validation succeeds.
              </p>
              <label className="button">
                Choose backup
                <input
                  hidden
                  type="file"
                  accept=".json"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    try {
                      await importData(file);
                      setMessage("Backup restored successfully.");
                    } catch (error) {
                      setMessage(
                        error instanceof Error
                          ? error.message
                          : "Restore failed.",
                      );
                    }
                  }}
                />
              </label>
              {message && <p role="status">{message}</p>}
            </div>
          </Panel>
        </div>
      )}
    </Page>
  );
}

export function AccessPage() {
  const [role, setRole] = useState("fleet-manager");
  const permissions = [
    "View assets",
    "Edit assets",
    "Import meters",
    "Perform inspections",
    "Resolve defects",
    "Edit work orders",
    "Approve estimates",
    "Issue inventory",
    "Approve purchasing",
    "View reports",
    "Manage settings",
  ];
  const matrix: Record<string, number> = {
    viewer: 2,
    driver: 2,
    technician: 5,
    "fleet-manager": 10,
    administrator: 11,
  };
  return (
    <Page
      actions={
        <button className="button primary">
          <Plus size={16} /> Add local profile
        </button>
      }
    >
      <div className="advanced-two-column access-layout">
        <Panel
          title="Local profiles"
          note="Interface permissions for this browser"
        >
          <div className="profile-list">
            {[
              ["Fleet Manager", "fleet-manager", "FM"],
              ["Workshop Technician", "technician", "WT"],
              ["Read-only Reviewer", "viewer", "RR"],
            ].map(([name, id, initials]) => (
              <button
                key={id}
                className={role === id ? "selected" : ""}
                onClick={() => setRole(id)}
              >
                <span>{initials}</span>
                <div>
                  <strong>{name}</strong>
                  <small>{id.replace("-", " ")}</small>
                </div>
                <ChevronRight />
              </button>
            ))}
          </div>
        </Panel>
        <Panel
          title="Role permissions"
          note="Production authorization must be server-enforced"
        >
          <div className="role-editor">
            <label>
              Selected role
              <select
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="viewer">Viewer</option>
                <option value="driver">Driver</option>
                <option value="technician">Technician</option>
                <option value="fleet-manager">Fleet manager</option>
                <option value="administrator">Administrator</option>
              </select>
            </label>
            <div>
              {permissions.map((permission, index) => (
                <label key={permission}>
                  <span>{permission}</span>
                  <input
                    type="checkbox"
                    checked={index < matrix[role]}
                    readOnly
                  />
                  <i>{index < matrix[role] ? <Check /> : null}</i>
                </label>
              ))}
            </div>
            <button className="button primary">
              <Save size={15} /> Save role
            </button>
          </div>
        </Panel>
      </div>
      <Panel
        title="Security model"
        note="Local roles improve workflow clarity but do not protect local storage"
      >
        <div className="security-notice">
          <UserCog />
          <div>
            <strong>Single-browser deployment</strong>
            <p>
              Anyone with access to this browser profile may read locally stored
              records. Use operating-system accounts, managed device encryption
              and browser policies. A shared production deployment requires
              authenticated server-side authorization and immutable audit
              events.
            </p>
          </div>
        </div>
      </Panel>
    </Page>
  );
}
