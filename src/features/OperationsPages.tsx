import { useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Archive,
  BatteryCharging,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FileCheck2,
  Gauge,
  GraduationCap,
  History,
  PackageCheck,
  Plus,
  RotateCw,
  Search,
  ShieldCheck,
  Truck,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";
import { useFleet } from "../data/FleetContext";
import { money, shortDate, workOrderTotal } from "../domain/rules";
import type { Part, PurchaseOrder, StockBalance } from "../domain/operations";
import {
  calculateAvailability,
  purchaseOrderTotal,
} from "../services/inventoryService";
import { assessDefectEscalations } from "../services/complianceService";
import {
  calculateVehicleTco,
  scoreReplacement,
} from "../services/lifecycleService";

function Page({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="ops-page">
      {actions && <div className="ops-actions">{actions}</div>}
      {children}
    </div>
  );
}

function Panel({
  title,
  note,
  children,
  actions,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="ops-panel">
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        {actions}
      </header>
      <div className="ops-panel-body">{children}</div>
    </section>
  );
}

function Stat({
  label,
  value,
  detail,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  detail: string;
  tone?: string;
}) {
  return (
    <article className={`ops-stat ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function Status({ value }: { value: string }) {
  const label = value
    .replaceAll("-", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
  return (
    <span className={`ops-status ${value.replaceAll(" ", "-").toLowerCase()}`}>
      {label}
    </span>
  );
}

function Tabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="ops-tabs" role="tablist">
      {options.map((option) => (
        <button
          role="tab"
          aria-selected={value === option.value}
          className={value === option.value ? "active" : ""}
          key={option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Toolbar({
  query,
  onQuery,
  children,
}: {
  query: string;
  onQuery: (value: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="ops-toolbar">
      <label className="ops-search">
        <Search size={16} />
        <span className="sr-only">Search</span>
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search records…"
        />
      </label>
      {children}
    </div>
  );
}

const sampleParts: Part[] = [
  {
    id: "part-filter",
    sku: "FLT-5W20",
    name: "Engine oil filter",
    description: "Spin-on synthetic media filter",
    category: "Filters",
    unitOfMeasure: "each",
    averageUnitCost: 18.4,
    taxable: true,
    active: true,
    compatibleVehicleIds: [],
    reorderPoint: 8,
    reorderQuantity: 18,
    preferredVendorId: "vendor-702",
  },
  {
    id: "part-brake",
    sku: "BRK-M2-R",
    name: "Rear brake hardware kit",
    description: "Commercial rear axle hardware kit",
    category: "Brakes",
    unitOfMeasure: "kit",
    averageUnitCost: 286,
    taxable: true,
    active: true,
    compatibleVehicleIds: ["veh-202"],
    reorderPoint: 2,
    reorderQuantity: 4,
    preferredVendorId: "vendor-701",
  },
  {
    id: "part-lamp",
    sku: "LED-MARK-A",
    name: "Amber marker lamp",
    description: "Sealed LED marker lamp",
    category: "Electrical",
    unitOfMeasure: "each",
    averageUnitCost: 24.5,
    taxable: true,
    active: true,
    compatibleVehicleIds: [],
    reorderPoint: 5,
    reorderQuantity: 10,
    preferredVendorId: "vendor-702",
  },
  {
    id: "part-fluid",
    sku: "DOT4-1L",
    name: "DOT 4 brake fluid",
    description: "One liter sealed container",
    category: "Fluids",
    unitOfMeasure: "liter",
    averageUnitCost: 17.8,
    taxable: true,
    active: true,
    compatibleVehicleIds: [],
    reorderPoint: 6,
    reorderQuantity: 12,
    preferredVendorId: "vendor-701",
  },
];

const sampleBalances: StockBalance[] = [
  {
    partId: "part-filter",
    locationId: "main",
    onHand: 6,
    reserved: 2,
    onOrder: 18,
  },
  {
    partId: "part-brake",
    locationId: "main",
    onHand: 1,
    reserved: 1,
    onOrder: 0,
  },
  {
    partId: "part-lamp",
    locationId: "main",
    onHand: 4,
    reserved: 1,
    onOrder: 0,
  },
  {
    partId: "part-fluid",
    locationId: "main",
    onHand: 10,
    reserved: 2,
    onOrder: 0,
  },
];

const sampleOrders: PurchaseOrder[] = [
  {
    id: "po-2408",
    number: "PO-2408",
    vendorId: "vendor-701",
    locationId: "main",
    state: "partially-received",
    orderedAt: "2026-11-18",
    expectedAt: "2026-11-30",
    submittedBy: "Fleet Manager",
    approvedBy: "Operations Director",
    currency: "USD",
    freight: 45,
    taxRate: 0.08,
    lines: [
      {
        id: "pol-1",
        partId: "part-brake",
        description: "Rear brake hardware kit",
        quantityOrdered: 4,
        quantityReceived: 2,
        unitCost: 278,
      },
      {
        id: "pol-2",
        partId: "part-fluid",
        description: "DOT 4 brake fluid",
        quantityOrdered: 12,
        quantityReceived: 12,
        unitCost: 16.9,
      },
    ],
  },
  {
    id: "po-2409",
    number: "PO-2409",
    vendorId: "vendor-702",
    locationId: "main",
    state: "submitted",
    orderedAt: "2026-11-25",
    expectedAt: "2026-12-03",
    submittedBy: "Parts Clerk",
    approvedBy: "Fleet Manager",
    currency: "USD",
    freight: 25,
    taxRate: 0.08,
    lines: [
      {
        id: "pol-3",
        partId: "part-filter",
        description: "Engine oil filter",
        quantityOrdered: 18,
        quantityReceived: 0,
        unitCost: 16.7,
      },
    ],
  },
];

export function InventoryPage() {
  const { state } = useFleet();
  const [tab, setTab] = useState<"stock" | "orders" | "movements">("stock");
  const [query, setQuery] = useState("");
  const availability = calculateAvailability(sampleParts, sampleBalances);
  const filtered = sampleParts.filter((part) =>
    `${part.sku} ${part.name} ${part.category}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const belowReorder = availability.filter((item) => item.belowReorderPoint);
  const inventoryValue = sampleBalances.reduce(
    (sum, balance) =>
      sum +
      balance.onHand *
        (sampleParts.find((part) => part.id === balance.partId)
          ?.averageUnitCost ?? 0),
    0,
  );
  return (
    <Page
      actions={
        <>
          <button className="button">
            <Archive size={16} /> Cycle count
          </button>
          <button className="button primary">
            <Plus size={16} /> New part
          </button>
        </>
      }
    >
      <div className="ops-stats">
        <Stat
          label="Inventory value"
          value={money(inventoryValue)}
          detail="Average-cost valuation"
        />
        <Stat
          label="Reorder alerts"
          value={belowReorder.length}
          detail="Projected stock at threshold"
          tone="warning"
        />
        <Stat
          label="Open purchase orders"
          value={
            sampleOrders.filter((order) => order.state !== "received").length
          }
          detail={money(
            sampleOrders.reduce(
              (sum, order) => sum + purchaseOrderTotal(order),
              0,
            ),
          )}
        />
        <Stat
          label="Reserved units"
          value={sampleBalances.reduce(
            (sum, balance) => sum + balance.reserved,
            0,
          )}
          detail={`${state.workOrders.filter((order) => !["completed", "cancelled"].includes(order.status)).length} open work orders`}
        />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "stock", label: "Stock" },
          { value: "orders", label: "Purchase orders" },
          { value: "movements", label: "Issue & returns" },
        ]}
      />
      {tab === "stock" && (
        <Panel
          title="Parts inventory"
          note="Availability accounts for work-order reservations"
        >
          <Toolbar query={query} onQuery={setQuery}>
            <select aria-label="Stock location">
              <option>Main workshop</option>
            </select>
            <button className="button">
              <PackageCheck size={15} /> Reorder review
            </button>
          </Toolbar>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Part</th>
                  <th>Category</th>
                  <th>On hand</th>
                  <th>Reserved</th>
                  <th>Available</th>
                  <th>On order</th>
                  <th>Reorder</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((part) => {
                  const stock = availability.find(
                    (item) => item.partId === part.id,
                  )!;
                  return (
                    <tr key={part.id}>
                      <td>
                        <strong>{part.name}</strong>
                        <span>
                          {part.sku} · {money(part.averageUnitCost)} avg.
                        </span>
                      </td>
                      <td>{part.category}</td>
                      <td>{stock.onHand}</td>
                      <td>{stock.reserved}</td>
                      <td>
                        <strong>{stock.available}</strong>
                      </td>
                      <td>{stock.onOrder}</td>
                      <td>
                        {stock.belowReorderPoint ? (
                          <Status
                            value={`Order ${stock.suggestedOrderQuantity}`}
                          />
                        ) : (
                          <Status value="Healthy" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "orders" && (
        <Panel
          title="Purchase orders"
          note="Receipts update stock and average cost"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Vendor</th>
                  <th>Ordered</th>
                  <th>Expected</th>
                  <th>Receipt</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {sampleOrders.map((order) => {
                  const ordered = order.lines.reduce(
                    (sum, line) => sum + line.quantityOrdered,
                    0,
                  );
                  const received = order.lines.reduce(
                    (sum, line) => sum + line.quantityReceived,
                    0,
                  );
                  return (
                    <tr key={order.id}>
                      <td>
                        <strong>{order.number}</strong>
                        <span>{order.lines.length} line items</span>
                      </td>
                      <td>
                        {
                          state.vendors.find(
                            (vendor) => vendor.id === order.vendorId,
                          )?.name
                        }
                      </td>
                      <td>{shortDate(order.orderedAt)}</td>
                      <td>{shortDate(order.expectedAt)}</td>
                      <td>
                        {received} / {ordered} units
                      </td>
                      <td>{money(purchaseOrderTotal(order))}</td>
                      <td>
                        <Status value={order.state} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "movements" && (
        <Panel
          title="Parts issue desk"
          note="Every movement retains work-order and actor references"
        >
          <div className="ops-empty-inline">
            <RotateCw />
            <div>
              <strong>No pending returns</strong>
              <p>
                Reserved parts appear here when technicians issue them to work
                orders.
              </p>
            </div>
            <button className="button">Record movement</button>
          </div>
        </Panel>
      )}
    </Page>
  );
}

const drivers = [
  {
    id: "driver-a",
    employee: "E-100",
    name: "Driver A",
    department: "Metro Delivery",
    licenseClass: "C",
    licenseExpiry: "2027-04-14",
    status: "active",
    training: 3,
    incidents: 0,
    vehicle: "VAN-101",
  },
  {
    id: "driver-b",
    employee: "E-104",
    name: "Driver B",
    department: "Regional Delivery",
    licenseClass: "C",
    licenseExpiry: "2027-01-08",
    status: "active",
    training: 2,
    incidents: 1,
    vehicle: "VAN-102",
  },
  {
    id: "driver-c",
    employee: "E-108",
    name: "Driver C",
    department: "Freight",
    licenseClass: "A",
    licenseExpiry: "2026-12-19",
    status: "active",
    training: 4,
    incidents: 0,
    vehicle: "TRK-201",
  },
  {
    id: "driver-d",
    employee: "E-111",
    name: "Driver D",
    department: "Freight",
    licenseClass: "A",
    licenseExpiry: "2026-12-04",
    status: "leave",
    training: 3,
    incidents: 2,
    vehicle: "TRK-202",
  },
];

export function DriversPage() {
  const [tab, setTab] = useState<"people" | "training" | "incidents" | "pools">(
    "people",
  );
  const [query, setQuery] = useState("");
  const visible = drivers.filter((driver) =>
    `${driver.name} ${driver.employee} ${driver.department}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <Page
      actions={
        <>
          <button className="button">
            <Users size={16} /> Manage pools
          </button>
          <button className="button primary">
            <Plus size={16} /> Add driver
          </button>
        </>
      }
    >
      <div className="ops-stats">
        <Stat
          label="Active drivers"
          value={drivers.filter((driver) => driver.status === "active").length}
          detail="Across 3 departments"
        />
        <Stat
          label="Licenses due"
          value={2}
          detail="Within 60 days"
          tone="warning"
        />
        <Stat
          label="Training gaps"
          value={1}
          detail="Required course missing"
          tone="danger"
        />
        <Stat
          label="Open incidents"
          value={drivers.reduce((sum, driver) => sum + driver.incidents, 0)}
          detail="Awaiting review"
        />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "people", label: "Drivers" },
          { value: "training", label: "Licenses & training" },
          { value: "incidents", label: "Incidents" },
          { value: "pools", label: "Pools & reservations" },
        ]}
      />
      {tab === "people" && (
        <Panel title="Driver directory" note="License and assignment readiness">
          <Toolbar query={query} onQuery={setQuery}>
            <select>
              <option>All departments</option>
              <option>Freight</option>
              <option>Metro Delivery</option>
            </select>
          </Toolbar>
          <div className="ops-card-grid">
            {visible.map((driver) => (
              <article className="person-card" key={driver.id}>
                <div className="person-avatar">
                  <UserRound />
                </div>
                <div className="person-main">
                  <div>
                    <h3>{driver.name}</h3>
                    <Status value={driver.status} />
                  </div>
                  <p>
                    {driver.employee} · {driver.department}
                  </p>
                  <dl>
                    <div>
                      <dt>License</dt>
                      <dd>Class {driver.licenseClass}</dd>
                    </div>
                    <div>
                      <dt>Expires</dt>
                      <dd>{shortDate(driver.licenseExpiry)}</dd>
                    </div>
                    <div>
                      <dt>Assigned</dt>
                      <dd>{driver.vehicle}</dd>
                    </div>
                    <div>
                      <dt>Training</dt>
                      <dd>{driver.training} current</dd>
                    </div>
                  </dl>
                </div>
              </article>
            ))}
          </div>
        </Panel>
      )}
      {tab === "training" && (
        <Panel
          title="Credential watchlist"
          note="Renewals and required learning"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Driver</th>
                  <th>Credential</th>
                  <th>Provider</th>
                  <th>Completed</th>
                  <th>Expires</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Driver D</strong>
                    <span>E-111</span>
                  </td>
                  <td>Commercial license · Class A</td>
                  <td>Jurisdiction authority</td>
                  <td>Dec 4, 2021</td>
                  <td>Dec 4, 2026</td>
                  <td>
                    <Status value="Due soon" />
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Driver B</strong>
                    <span>E-104</span>
                  </td>
                  <td>Defensive driving</td>
                  <td>Fleet Safety Institute</td>
                  <td>Jan 10, 2025</td>
                  <td>Jan 10, 2027</td>
                  <td>
                    <Status value="Current" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "incidents" && (
        <Panel
          title="Incident review queue"
          note="Coaching support, not automated employment decisions"
        >
          <div className="ops-list">
            <div>
              <AlertTriangle />
              <span>
                <strong>Backing damage · Driver D</strong>
                <small>TRK-202 · Moderate · review due Dec 2</small>
              </span>
              <Status value="Open" />
            </div>
            <div>
              <ShieldCheck />
              <span>
                <strong>Roadside citation · Driver B</strong>
                <small>VAN-102 · Minor · documentation requested</small>
              </span>
              <Status value="Reviewing" />
            </div>
          </div>
        </Panel>
      )}
      {tab === "pools" && (
        <Panel
          title="Vehicle reservations"
          note="Eligibility checks license, training, conflicts and availability"
        >
          <div className="calendar-strip">
            {["Mon 30", "Tue 1", "Wed 2", "Thu 3", "Fri 4"].map(
              (day, index) => (
                <div key={day}>
                  <strong>{day}</strong>
                  <span className={index === 2 ? "booking busy" : "booking"}>
                    {index === 2
                      ? "VAN-101 · Site visit"
                      : `${3 - (index % 2)} available`}
                  </span>
                </div>
              ),
            )}
          </div>
        </Panel>
      )}
    </Page>
  );
}

export function CompliancePage() {
  const { state } = useFleet();
  const [tab, setTab] = useState<"documents" | "recalls" | "insurance">(
    "documents",
  );
  const escalations = assessDefectEscalations(
    state.defects,
    undefined,
    new Date("2026-11-29"),
  );
  const records = state.vehicles.flatMap((vehicle, index) => [
    {
      id: `${vehicle.id}-reg`,
      vehicle: vehicle.unitNumber,
      kind: "Registration",
      number: `REG-${vehicle.unitNumber}`,
      issuer: "Jurisdiction authority",
      expires: `2027-0${(index % 5) + 1}-15`,
      status: "valid",
    },
    {
      id: `${vehicle.id}-safety`,
      vehicle: vehicle.unitNumber,
      kind: "Safety certificate",
      number: `SAFE-${vehicle.unitNumber}`,
      issuer: "Certified inspection station",
      expires: index === 3 ? "2026-11-18" : `2027-0${(index % 5) + 2}-01`,
      status: index === 3 ? "expired" : "valid",
    },
  ]);
  return (
    <Page
      actions={
        <>
          <button className="button">
            <FileCheck2 size={16} /> Export register
          </button>
          <button className="button primary">
            <Plus size={16} /> Add document
          </button>
        </>
      }
    >
      <div className="ops-stats">
        <Stat
          label="Valid documents"
          value={records.filter((record) => record.status === "valid").length}
          detail={`${records.length} tracked`}
        />
        <Stat
          label="Expiring soon"
          value={2}
          detail="Within configured windows"
          tone="warning"
        />
        <Stat
          label="Expired / missing"
          value={records.filter((record) => record.status === "expired").length}
          detail="Operation-blocking"
          tone="danger"
        />
        <Stat
          label="Safety holds"
          value={
            escalations.filter((item) => item.shouldRemoveFromService).length
          }
          detail="Defects requiring control"
        />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "documents", label: "Documents" },
          { value: "recalls", label: "Campaigns & recalls" },
          { value: "insurance", label: "Insurance & permits" },
        ]}
      />
      {tab === "documents" && (
        <Panel
          title="Compliance register"
          note="Expired blocking records prevent operational release"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Document</th>
                  <th>Number</th>
                  <th>Issuer</th>
                  <th>Expires</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <strong>{record.vehicle}</strong>
                    </td>
                    <td>{record.kind}</td>
                    <td>{record.number}</td>
                    <td>{record.issuer}</td>
                    <td>{shortDate(record.expires)}</td>
                    <td>
                      <Status value={record.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "recalls" && (
        <Panel
          title="Campaign exposure"
          note="Manufacturer campaigns tracked per affected unit"
        >
          <div className="ops-list">
            <div>
              <AlertTriangle />
              <span>
                <strong>SAFE-26-114 · Steering fastener inspection</strong>
                <small>2 affected · 1 completed · safety campaign</small>
              </span>
              <Status value="Action required" />
            </div>
            <div>
              <CheckCircle2 />
              <span>
                <strong>EM-24-018 · Engine control calibration</strong>
                <small>3 affected · 3 completed</small>
              </span>
              <Status value="Complete" />
            </div>
          </div>
        </Panel>
      )}
      {tab === "insurance" && (
        <Panel
          title="Coverage schedule"
          note="Policy limits and vehicle endorsements"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Policy</th>
                  <th>Provider</th>
                  <th>Coverage</th>
                  <th>Vehicles</th>
                  <th>Renewal</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Commercial Auto</strong>
                    <span>POL-FLT-2026</span>
                  </td>
                  <td>Example Mutual</td>
                  <td>$2M liability</td>
                  <td>{state.vehicles.length}</td>
                  <td>Feb 1, 2027</td>
                  <td>
                    <Status value="Current" />
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Cargo endorsement</strong>
                    <span>END-CARGO-18</span>
                  </td>
                  <td>Example Mutual</td>
                  <td>$250k cargo</td>
                  <td>2 trucks</td>
                  <td>Feb 1, 2027</td>
                  <td>
                    <Status value="Current" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </Page>
  );
}

export function ReportsPage() {
  const { state } = useFleet();
  const [tab, setTab] = useState<"tco" | "downtime" | "budgets">("tco");
  const data = state.vehicles.map((vehicle) => {
    const maintenance = state.workOrders
      .filter((order) => order.vehicleId === vehicle.id)
      .reduce((sum, order) => sum + workOrderTotal(order), 0);
    const fuel = state.fuelLogs
      .filter((log) => log.vehicleId === vehicle.id)
      .reduce((sum, log) => sum + log.totalCost, 0);
    const tco = calculateVehicleTco(
      vehicle.id,
      [
        {
          id: `${vehicle.id}-fuel`,
          vehicleId: vehicle.id,
          occurredAt: "2026-11-01",
          category: "fuel",
          amount: fuel,
          currency: "USD",
          sourceType: "fuel-summary",
          sourceId: vehicle.id,
          description: "Recorded fuel",
        },
        {
          id: `${vehicle.id}-maintenance`,
          vehicleId: vehicle.id,
          occurredAt: "2026-11-01",
          category: "maintenance",
          amount: maintenance,
          currency: "USD",
          sourceType: "work-summary",
          sourceId: vehicle.id,
          description: "Recorded maintenance",
        },
      ],
      vehicle.odometerKm,
      "2026-01-01",
      "2026-12-31",
    );
    return {
      vehicle,
      maintenance,
      fuel,
      tco,
      score: scoreReplacement({
        vehicle,
        asOf: "2026-11-29",
        expectedLifeYears: 8,
        expectedDistanceKm: 280000,
        maintenanceCost12Months: maintenance,
        replacementValue: Math.max(vehicle.acquisitionCost, 1),
        downtimeHours12Months: vehicle.status === "out-of-service" ? 120 : 8,
        safetyDefects12Months: state.defects.filter(
          (defect) => defect.vehicleId === vehicle.id && defect.safetyRelated,
        ).length,
      }),
    };
  });
  return (
    <Page
      actions={
        <>
          <button className="button">
            <CalendarDays size={16} /> Jan–Dec 2026
          </button>
          <button className="button primary">
            <ClipboardList size={16} /> Build report
          </button>
        </>
      }
    >
      <div className="ops-stats">
        <Stat
          label="Tracked operating cost"
          value={money(data.reduce((sum, item) => sum + item.tco.total, 0))}
          detail="Fuel + recorded maintenance"
        />
        <Stat
          label="Maintenance / vehicle"
          value={money(
            data.reduce((sum, item) => sum + item.maintenance, 0) / data.length,
          )}
          detail="Current reporting window"
        />
        <Stat
          label="Unavailable assets"
          value={
            state.vehicles.filter((vehicle) => vehicle.status !== "active")
              .length
          }
          detail="Service or safety hold"
          tone="warning"
        />
        <Stat
          label="Replacement watch"
          value={
            data.filter((item) => item.score.recommendation !== "retain").length
          }
          detail="Weighted lifecycle score"
        />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "tco", label: "TCO & replacement" },
          { value: "downtime", label: "Downtime" },
          { value: "budgets", label: "Budgets & cost centers" },
        ]}
      />
      {tab === "tco" && (
        <Panel
          title="Vehicle cost profile"
          note="Derived records avoid stale report totals"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Distance</th>
                  <th>Fuel</th>
                  <th>Maintenance</th>
                  <th>Tracked total</th>
                  <th>Cost / km</th>
                  <th>Replacement</th>
                </tr>
              </thead>
              <tbody>
                {data.map(({ vehicle, tco, score }) => (
                  <tr key={vehicle.id}>
                    <td>
                      <strong>{vehicle.unitNumber}</strong>
                      <span>
                        {vehicle.year} {vehicle.make} {vehicle.model}
                      </span>
                    </td>
                    <td>{vehicle.odometerKm.toLocaleString()} km</td>
                    <td>{money(tco.fuel)}</td>
                    <td>{money(tco.maintenance)}</td>
                    <td>
                      <strong>{money(tco.total)}</strong>
                    </td>
                    <td>
                      {tco.costPerKm?.toLocaleString(undefined, {
                        style: "currency",
                        currency: "USD",
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td>
                      <Status value={score.recommendation} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "downtime" && (
        <Panel
          title="Downtime causes"
          note="Planned and unplanned events intersect the selected period"
        >
          <div className="report-bars">
            {[
              ["Scheduled maintenance", 42],
              ["Unscheduled repair", 68],
              ["Parts delay", 34],
              ["Compliance hold", 18],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <div>
                  <i style={{ width: `${value}%` }} />
                </div>
                <strong>{value} h</strong>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {tab === "budgets" && (
        <Panel
          title="Cost-center performance"
          note="Committed work and purchase orders count against available budget"
        >
          <div className="budget-grid">
            {[
              ["Metro Delivery", 75000, 48120],
              ["Regional Delivery", 90000, 68740],
              ["Freight", 180000, 142600],
              ["Operations", 30000, 18920],
            ].map(([name, budget, spent]) => (
              <article key={name}>
                <span>{name}</span>
                <strong>
                  {money(Number(spent))}{" "}
                  <small>of {money(Number(budget))}</small>
                </strong>
                <div>
                  <i
                    style={{
                      width: `${(Number(spent) / Number(budget)) * 100}%`,
                    }}
                  />
                </div>
                <p>{money(Number(budget) - Number(spent))} available</p>
              </article>
            ))}
          </div>
        </Panel>
      )}
    </Page>
  );
}

export function EnergyPage() {
  const [tab, setTab] = useState<"cards" | "charging" | "tanks">("cards");
  return (
    <Page
      actions={
        <>
          <button className="button">
            <CreditCard size={16} /> Card settings
          </button>
          <button className="button primary">
            <Plus size={16} /> Import transactions
          </button>
        </>
      }
    >
      <div className="ops-stats">
        <Stat
          label="Unmatched transactions"
          value={3}
          detail="Card feed awaiting logs"
          tone="warning"
        />
        <Stat
          label="Fuel exceptions"
          value={2}
          detail="Policy review queue"
          tone="danger"
        />
        <Stat label="Charging energy" value="428 kWh" detail="Current month" />
        <Stat
          label="Tank variance"
          value="-0.7%"
          detail="Inside 1% tolerance"
        />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "cards", label: "Fuel cards" },
          { value: "charging", label: "EV charging & battery" },
          { value: "tanks", label: "Bulk tanks" },
        ]}
      />
      {tab === "cards" && (
        <Panel
          title="Fuel transaction reconciliation"
          note="Exceptions indicate review, not misuse"
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Card / unit</th>
                  <th>Time</th>
                  <th>Merchant</th>
                  <th>Product</th>
                  <th>Volume</th>
                  <th>Amount</th>
                  <th>Reconciliation</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>•••• 1234</strong>
                    <span>VAN-101</span>
                  </td>
                  <td>Nov 28 · 18:42</td>
                  <td>Central Fleet Stop</td>
                  <td>Gasoline</td>
                  <td>71.4 L</td>
                  <td>$111.38</td>
                  <td>
                    <Status value="Matched" />
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>•••• 8082</strong>
                    <span>TRK-201</span>
                  </td>
                  <td>Nov 28 · 02:14</td>
                  <td>Highway Fuel</td>
                  <td>Diesel</td>
                  <td>182.0 L</td>
                  <td>$313.04</td>
                  <td>
                    <Status value="Time exception" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === "charging" && (
        <div className="dashboard-grid">
          <Panel
            title="Charging sessions"
            note="Energy, cost and implied losses"
          >
            <div className="ops-list">
              <div>
                <BatteryCharging />
                <span>
                  <strong>CAR-301 · Depot charger 2</strong>
                  <small>42.6 kWh · 1h 48m · $8.52</small>
                </span>
                <Status value="Complete" />
              </div>
              <div>
                <BatteryCharging />
                <span>
                  <strong>Pool EV · Depot charger 1</strong>
                  <small>58.2 kWh · 4h 10m · $11.64</small>
                </span>
                <Status value="Complete" />
              </div>
            </div>
          </Panel>
          <Panel title="Battery health" note="Latest diagnostic snapshots">
            <div className="battery-gauge">
              <Gauge />
              <strong>91%</strong>
              <span>Average state of health</span>
              <p>1.8% annualized degradation</p>
            </div>
          </Panel>
        </div>
      )}
      {tab === "tanks" && (
        <Panel
          title="Bulk tank reconciliation"
          note="Opening + deliveries − dispenses = expected closing"
        >
          <div className="reconcile-flow">
            <div>
              <span>Opening</span>
              <strong>8,420 L</strong>
            </div>
            <b>+</b>
            <div>
              <span>Deliveries</span>
              <strong>12,500 L</strong>
            </div>
            <b>−</b>
            <div>
              <span>Dispensed</span>
              <strong>11,880 L</strong>
            </div>
            <b>=</b>
            <div>
              <span>Expected</span>
              <strong>9,040 L</strong>
            </div>
            <div className="variance">
              <span>Actual</span>
              <strong>8,958 L</strong>
              <small>−82 L variance</small>
            </div>
          </div>
        </Panel>
      )}
    </Page>
  );
}

export function HelpPage() {
  const [query, setQuery] = useState("");
  const topics = useMemo(
    () =>
      [
        {
          icon: Truck,
          title: "Assets & lifecycle",
          text: "Acquisition, meters, assignment, restriction, replacement and disposal.",
        },
        {
          icon: Wrench,
          title: "Maintenance operations",
          text: "Schedules, estimates, approvals, work orders, parts and technician time.",
        },
        {
          icon: ShieldCheck,
          title: "Safety & compliance",
          text: "Inspections, defects, recalls, documents, licenses and operational holds.",
        },
        {
          icon: CircleDollarSign,
          title: "Cost & reporting",
          text: "Budgets, downtime, total cost of ownership, saved reports and exports.",
        },
        {
          icon: GraduationCap,
          title: "Drivers & training",
          text: "Credentials, required courses, incidents, assignments and vehicle pools.",
        },
        {
          icon: History,
          title: "Audit & recovery",
          text: "Activity history, backups, restore validation and reversible changes.",
        },
      ].filter((topic) =>
        `${topic.title} ${topic.text}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query],
  );
  return (
    <Page>
      <div className="help-hero">
        <ClipboardList />
        <h2>FleetWise operations guide</h2>
        <p>
          Find a workflow, policy explanation, or keyboard and accessibility
          tip.
        </p>
        <label>
          <Search />
          <span className="sr-only">Search help</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search help topics…"
          />
        </label>
      </div>
      <div className="help-grid">
        {topics.map(({ icon: Icon, title, text }) => (
          <article key={title}>
            <Icon />
            <h3>{title}</h3>
            <p>{text}</p>
            <button>
              Open guide <span aria-hidden>→</span>
            </button>
          </article>
        ))}
      </div>
      <Panel
        title="Accessibility & keyboard"
        note="FleetWise is designed for keyboard, screen reader and zoom use"
      >
        <div className="keyboard-list">
          <p>
            <kbd>Tab</kbd>
            <span>Move through navigation and controls</span>
          </p>
          <p>
            <kbd>Enter</kbd>
            <span>Open the focused action or link</span>
          </p>
          <p>
            <kbd>Esc</kbd>
            <span>Close dialogs and mobile navigation</span>
          </p>
          <p>
            <kbd>Alt</kbd> + <kbd>←</kbd>
            <span>Return to the previous routed view</span>
          </p>
        </div>
      </Panel>
    </Page>
  );
}
