import { useState, type FormEvent, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  Calendar,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Gauge,
  LifeBuoy,
  Plus,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useFleet } from "../data/FleetContext";
import {
  useOperations,
  type NotificationItem,
  type NotificationRule,
} from "../data/OperationsContext";
import type { AssetLifecycleEvent, ImportBatch } from "../domain/operations";
import { money, shortDate, vehicleDisplayName } from "../domain/rules";
import type { Vehicle } from "../domain/types";
import type {
  DriverProfile,
  VehiclePool,
  VehicleReservation,
} from "../services/assignmentService";
import {
  availablePoolVehicles,
  checkoutReservation,
  driverEligibility,
  returnReservation,
  validateReservation,
} from "../services/assignmentService";
import {
  commitMeterImport,
  defaultMeterImportPolicy,
  validateMeterImport,
  type RawMeterRow,
} from "../services/meterImport";
import {
  currentBookValue,
  evaluateDisposal,
  validateLifecycleTransition,
  type DepreciationPolicy,
} from "../services/lifecycleService";

function Page({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="persistent-page">
      {actions && <div className="persistent-actions">{actions}</div>}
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
          {note && <p>{note}</p>}
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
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
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="workflow-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <header>
          <div>
            <h2 id="modal-title">{title}</h2>
            <p>{detail}</p>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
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

function Status({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`workflow-status ${tone}`}>{children}</span>;
}

const today = () => new Date().toISOString();

export function AssetLifecyclePage() {
  const { state: fleet, dispatch: fleetDispatch } = useFleet();
  const { state, upsert } = useOperations();
  const [selectedId, setSelectedId] = useState(fleet.vehicles[0]?.id ?? "");
  const [showAcquisition, setShowAcquisition] = useState(false);
  const [showDisposal, setShowDisposal] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const selected = fleet.vehicles.find((vehicle) => vehicle.id === selectedId);
  const events = state.lifecycleEvents
    .filter((event) => event.vehicleId === selectedId)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  const policy: DepreciationPolicy = {
    method: "straight-line",
    usefulLifeMonths: 84,
    residualValue: selected ? selected.acquisitionCost * 0.15 : 0,
  };
  const bookValue = selected ? currentBookValue(selected, policy, today()) : 0;
  const submitAcquisition = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const unitNumber = String(data.get("unitNumber") ?? "").trim();
    const vin = String(data.get("vin") ?? "")
      .trim()
      .toUpperCase();
    const acquisitionCost = Number(data.get("acquisitionCost"));
    const nextErrors = [
      ...(!unitNumber ? ["Unit number is required."] : []),
      ...(!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)
        ? ["VIN must contain 17 valid characters."]
        : []),
      ...(!Number.isFinite(acquisitionCost) || acquisitionCost <= 0
        ? ["Acquisition cost must be positive."]
        : []),
      ...(fleet.vehicles.some(
        (vehicle) =>
          vehicle.unitNumber.toLowerCase() === unitNumber.toLowerCase(),
      )
        ? ["Unit number already exists."]
        : []),
      ...(fleet.vehicles.some((vehicle) => vehicle.vin === vin)
        ? ["VIN already exists."]
        : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    const id = crypto.randomUUID();
    const acquiredAt = String(data.get("acquisitionDate"));
    const vehicle: Vehicle = {
      id,
      unitNumber,
      vin,
      year: Number(data.get("year")),
      make: String(data.get("make")),
      model: String(data.get("model")),
      type: data.get("type") as Vehicle["type"],
      licensePlate: String(data.get("plate")),
      status: "active",
      odometerKm: Number(data.get("odometer")),
      engineHours: 0,
      acquisitionDate: new Date(acquiredAt).toISOString(),
      acquisitionCost,
      department: String(data.get("department")),
      fuelType: data.get("fuelType") as Vehicle["fuelType"],
      tankCapacityL: Number(data.get("tankCapacity")),
      createdAt: today(),
      updatedAt: today(),
    };
    const lifecycle: AssetLifecycleEvent = {
      id: crypto.randomUUID(),
      vehicleId: id,
      occurredAt: vehicle.acquisitionDate,
      stage: "in-service",
      status: "active",
      reason: "Vehicle acquisition and commissioning",
      odometerKm: vehicle.odometerKm,
      bookValue: acquisitionCost,
      actor: "Fleet Manager",
    };
    fleetDispatch({ type: "save-vehicle", vehicle });
    upsert("lifecycleEvents", lifecycle);
    setSelectedId(id);
    setShowAcquisition(false);
  };
  const submitDisposal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    const saleProceeds = Number(data.get("saleProceeds"));
    const fees = Number(data.get("fees"));
    const reason = String(data.get("reason")).trim();
    const nextErrors = [
      ...(!reason ? ["Disposal reason is required."] : []),
      ...(!Number.isFinite(saleProceeds) || saleProceeds < 0
        ? ["Sale proceeds cannot be negative."]
        : []),
    ];
    setErrors(nextErrors);
    if (nextErrors.length) return;
    const latest = events[0];
    const lifecycle: AssetLifecycleEvent = {
      id: crypto.randomUUID(),
      vehicleId: selected.id,
      occurredAt: today(),
      previousStage: latest?.stage ?? "in-service",
      stage: "disposed",
      status: "retired",
      reason,
      odometerKm: selected.odometerKm,
      bookValue,
      saleProceeds,
      actor: "Fleet Manager",
    };
    const transitionErrors = validateLifecycleTransition(latest, lifecycle);
    if (transitionErrors.length) {
      setErrors(transitionErrors);
      return;
    }
    const disposal = evaluateDisposal({
      vehicleId: selected.id,
      proposedAt: lifecycle.occurredAt,
      saleProceeds,
      fees,
      bookValue,
      taxRate: 0,
    });
    upsert("lifecycleEvents", lifecycle);
    for (const entry of disposal.ledgerEntries) upsert("ledger", entry);
    fleetDispatch({
      type: "save-vehicle",
      vehicle: { ...selected, status: "retired", updatedAt: today() },
    });
    setShowDisposal(false);
  };
  return (
    <Page
      actions={
        <>
          <button
            className="button"
            disabled={!selected || selected.status === "retired"}
            onClick={() => {
              setErrors([]);
              setShowDisposal(true);
            }}
          >
            <CircleDollarSign size={16} /> Propose disposal
          </button>
          <button
            className="button primary"
            onClick={() => {
              setErrors([]);
              setShowAcquisition(true);
            }}
          >
            <Plus size={16} /> Acquire vehicle
          </button>
        </>
      }
    >
      <div className="lifecycle-layout">
        <Panel
          title="Asset portfolio"
          note={`${fleet.vehicles.length} vehicles · acquisition through disposal`}
        >
          <div className="asset-list">
            {fleet.vehicles.map((vehicle) => (
              <button
                key={vehicle.id}
                className={selectedId === vehicle.id ? "selected" : ""}
                onClick={() => setSelectedId(vehicle.id)}
              >
                <span className={`asset-icon ${vehicle.status}`}>
                  <Truck />
                </span>
                <div>
                  <strong>{vehicle.unitNumber}</strong>
                  <small>
                    {vehicle.year} {vehicle.make} {vehicle.model}
                  </small>
                </div>
                <Status
                  tone={
                    vehicle.status === "retired"
                      ? "muted"
                      : vehicle.status === "out-of-service"
                        ? "danger"
                        : "success"
                  }
                >
                  {vehicle.status.replaceAll("-", " ")}
                </Status>
                <ChevronRight />
              </button>
            ))}
          </div>
        </Panel>
        <div className="lifecycle-detail">
          {selected ? (
            <>
              <div className="asset-hero">
                <div>
                  <span>
                    {selected.type} · {selected.department}
                  </span>
                  <h2>{vehicleDisplayName(selected)}</h2>
                  <p>
                    {selected.vin} · {selected.licensePlate}
                  </p>
                </div>
                <Status
                  tone={selected.status === "active" ? "success" : "warning"}
                >
                  {selected.status.replaceAll("-", " ")}
                </Status>
              </div>
              <div className="asset-metrics">
                <article>
                  <span>Acquisition cost</span>
                  <strong>{money(selected.acquisitionCost)}</strong>
                  <small>{shortDate(selected.acquisitionDate)}</small>
                </article>
                <article>
                  <span>Estimated book value</span>
                  <strong>{money(bookValue)}</strong>
                  <small>84-month straight line</small>
                </article>
                <article>
                  <span>Current odometer</span>
                  <strong>{selected.odometerKm.toLocaleString()} km</strong>
                  <small>
                    {selected.engineHours.toLocaleString()} engine hours
                  </small>
                </article>
                <article>
                  <span>Lifecycle events</span>
                  <strong>{events.length || 1}</strong>
                  <small>Commissioning through disposal</small>
                </article>
              </div>
              <Panel
                title="Lifecycle history"
                note="Status, meter and value retained at each transition"
              >
                <div className="lifecycle-timeline">
                  {(events.length
                    ? events
                    : [
                        {
                          id: "derived",
                          vehicleId: selected.id,
                          occurredAt: selected.acquisitionDate,
                          stage: "in-service" as const,
                          status: selected.status,
                          reason: "Initial commissioning",
                          odometerKm: 0,
                          actor: "Fleet Manager",
                        },
                      ]
                  ).map((entry) => (
                    <article key={entry.id}>
                      <i />
                      <div>
                        <header>
                          <strong>{entry.stage.replaceAll("-", " ")}</strong>
                          <Status>{entry.status.replaceAll("-", " ")}</Status>
                        </header>
                        <p>{entry.reason}</p>
                        <small>
                          {shortDate(entry.occurredAt)} ·{" "}
                          {entry.odometerKm.toLocaleString()} km · {entry.actor}
                        </small>
                      </div>
                    </article>
                  ))}
                </div>
              </Panel>
            </>
          ) : null}
        </div>
      </div>
      {showAcquisition && (
        <Modal
          title="Acquire a fleet vehicle"
          detail="Create the asset and initial lifecycle event together."
          onClose={() => setShowAcquisition(false)}
        >
          <form className="workflow-form" onSubmit={submitAcquisition}>
            <div className="workflow-form-grid">
              <Field label="Unit number">
                <input name="unitNumber" autoFocus placeholder="VAN-104" />
              </Field>
              <Field label="VIN" hint="17 characters; I, O and Q are excluded">
                <input name="vin" maxLength={17} />
              </Field>
              <Field label="Year">
                <input
                  name="year"
                  type="number"
                  min="1990"
                  max="2030"
                  defaultValue="2026"
                />
              </Field>
              <Field label="Make">
                <input name="make" />
              </Field>
              <Field label="Model">
                <input name="model" />
              </Field>
              <Field label="Vehicle type">
                <select name="type">
                  <option value="van">Van</option>
                  <option value="truck">Truck</option>
                  <option value="car">Car</option>
                  <option value="specialty">Specialty</option>
                </select>
              </Field>
              <Field label="License plate">
                <input name="plate" />
              </Field>
              <Field label="Department">
                <input name="department" defaultValue="Operations" />
              </Field>
              <Field label="Acquisition date">
                <input
                  name="acquisitionDate"
                  type="date"
                  defaultValue={today().slice(0, 10)}
                />
              </Field>
              <Field label="Acquisition cost">
                <input
                  name="acquisitionCost"
                  type="number"
                  min="0"
                  step=".01"
                />
              </Field>
              <Field label="Opening odometer">
                <input name="odometer" type="number" min="0" defaultValue="0" />
              </Field>
              <Field label="Fuel type">
                <select name="fuelType">
                  <option value="gasoline">Gasoline</option>
                  <option value="diesel">Diesel</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="electric">Electric</option>
                </select>
              </Field>
              <Field label="Tank capacity (L)">
                <input
                  name="tankCapacity"
                  type="number"
                  min="0"
                  defaultValue="70"
                />
              </Field>
            </div>
            {errors.length > 0 && (
              <div className="form-errors" role="alert">
                <AlertTriangle />{" "}
                <div>
                  {errors.map((error) => (
                    <p key={error}>{error}</p>
                  ))}
                </div>
              </div>
            )}
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setShowAcquisition(false)}
              >
                Cancel
              </button>
              <button className="button primary">
                <Save size={15} /> Create asset
              </button>
            </footer>
          </form>
        </Modal>
      )}
      {showDisposal && selected && (
        <Modal
          title={`Dispose ${selected.unitNumber}`}
          detail="Retirement is terminal and creates disposal ledger entries."
          onClose={() => setShowDisposal(false)}
        >
          <form className="workflow-form" onSubmit={submitDisposal}>
            <div className="disposal-summary">
              <span>
                Estimated book value<strong>{money(bookValue)}</strong>
              </span>
              <span>
                Current odometer
                <strong>{selected.odometerKm.toLocaleString()} km</strong>
              </span>
            </div>
            <div className="workflow-form-grid">
              <Field label="Sale proceeds">
                <input name="saleProceeds" type="number" min="0" step=".01" />
              </Field>
              <Field label="Disposal fees">
                <input
                  name="fees"
                  type="number"
                  min="0"
                  step=".01"
                  defaultValue="0"
                />
              </Field>
              <Field label="Reason">
                <select name="reason">
                  <option value="">Select reason</option>
                  <option>Scheduled replacement</option>
                  <option>Excess repair cost</option>
                  <option>Collision total loss</option>
                  <option>Operational surplus</option>
                </select>
              </Field>
            </div>
            {errors.length > 0 && (
              <div className="form-errors" role="alert">
                <AlertTriangle />
                <div>
                  {errors.map((error) => (
                    <p key={error}>{error}</p>
                  ))}
                </div>
              </div>
            )}
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setShowDisposal(false)}
              >
                Cancel
              </button>
              <button className="button danger">
                <Trash2 size={15} /> Retire asset
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </Page>
  );
}

const initialDrivers: DriverProfile[] = [
  {
    id: "driver-a",
    employeeNumber: "E-100",
    displayName: "Driver A",
    status: "active",
    homeDepartment: "Operations",
    licenseNumberMasked: "*****1234",
    licenseClass: "C",
    licenseExpiresAt: "2027-04-14",
    endorsements: [],
    restrictions: [],
    hiredAt: "2021-02-01",
  },
  {
    id: "driver-b",
    employeeNumber: "E-104",
    displayName: "Driver B",
    status: "active",
    homeDepartment: "Freight",
    licenseNumberMasked: "*****9472",
    licenseClass: "A",
    licenseExpiresAt: "2027-01-08",
    endorsements: ["Air brakes"],
    restrictions: [],
    hiredAt: "2020-06-11",
  },
];

export function ReservationsPage() {
  const { state: fleet } = useFleet();
  const { state, upsert } = useOperations();
  const [renderedAt] = useState(() => Date.now());
  const drivers = state.drivers.length ? state.drivers : initialDrivers;
  const pools: VehiclePool[] = state.pools.length
    ? state.pools
    : [
        {
          id: "pool-main",
          name: "Operations pool",
          department: "Operations",
          vehicleIds: fleet.vehicles
            .filter((vehicle) => vehicle.status === "active")
            .map((vehicle) => vehicle.id),
          eligibilityTraining: [],
          advanceBookingDays: 60,
          active: true,
        },
      ];
  const [poolId, setPoolId] = useState(pools[0]?.id ?? "");
  const [showForm, setShowForm] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const pool = pools.find((candidate) => candidate.id === poolId);
  const active = state.reservations.filter(
    (reservation) =>
      !["completed", "cancelled", "no-show"].includes(reservation.status),
  );
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pool) return;
    const data = new FormData(event.currentTarget);
    const driverId = String(data.get("driverId"));
    const driver = drivers.find((candidate) => candidate.id === driverId);
    const vehicleId = String(data.get("vehicleId"));
    const startsAtRaw = String(data.get("startsAt"));
    const endsAtRaw = String(data.get("endsAt"));
    const purpose = String(data.get("purpose"));
    const startsAt = new Date(startsAtRaw);
    const endsAt = new Date(endsAtRaw);
    const requiredErrors: string[] = [];
    if (!driver) requiredErrors.push("Driver is required.");
    if (!vehicleId) requiredErrors.push("Vehicle is required.");
    if (!startsAtRaw || Number.isNaN(startsAt.getTime()))
      requiredErrors.push("Valid reservation start is required.");
    if (!endsAtRaw || Number.isNaN(endsAt.getTime()))
      requiredErrors.push("Valid reservation end is required.");
    if (!purpose.trim())
      requiredErrors.push("Reservation purpose is required.");
    if (!driver || requiredErrors.length) {
      setErrors(requiredErrors);
      return;
    }
    const reservation: VehicleReservation = {
      id: crypto.randomUUID(),
      poolId: pool.id,
      vehicleId,
      driverId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      purpose,
      destination: String(data.get("destination")),
      status: "confirmed",
    };
    const nextErrors = validateReservation(
      reservation,
      pool,
      driver,
      fleet.vehicles,
      state.reservations,
      state.training,
    );
    setErrors(nextErrors);
    if (nextErrors.length) return;
    upsert("reservations", reservation);
    setShowForm(false);
  };
  const checkOut = (reservation: VehicleReservation) => {
    const vehicle = fleet.vehicles.find(
      (candidate) => candidate.id === reservation.vehicleId,
    );
    if (!vehicle) return;
    upsert(
      "reservations",
      checkoutReservation(
        reservation,
        vehicle.odometerKm,
        reservation.startsAt,
      ),
    );
  };
  const checkIn = (reservation: VehicleReservation) => {
    const distance = window.prompt(
      "Return odometer (km)",
      String((reservation.checkedOutOdometerKm ?? 0) + 10),
    );
    if (!distance) return;
    try {
      upsert("reservations", returnReservation(reservation, Number(distance)));
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Return failed."]);
    }
  };
  return (
    <Page
      actions={
        <button
          className="button primary"
          onClick={() => {
            setErrors([]);
            setShowForm(true);
          }}
        >
          <Plus size={16} /> New reservation
        </button>
      }
    >
      <div className="reservation-summary">
        <article>
          <Users />
          <span>
            Active reservations<strong>{active.length}</strong>
            <small>Confirmed or checked out</small>
          </span>
        </article>
        <article>
          <Truck />
          <span>
            Pool vehicles<strong>{pool?.vehicleIds.length ?? 0}</strong>
            <small>{pool?.name ?? "No pool selected"}</small>
          </span>
        </article>
        <article>
          <UserCheck />
          <span>
            Eligible drivers
            <strong>
              {
                drivers.filter(
                  (driver) =>
                    pool &&
                    driverEligibility(driver, pool, state.training).eligible,
                ).length
              }
            </strong>
            <small>License and training current</small>
          </span>
        </article>
        <article>
          <Clock />
          <span>
            Currently checked out
            <strong>
              {
                active.filter(
                  (reservation) => reservation.status === "checked-out",
                ).length
              }
            </strong>
            <small>Return meter required</small>
          </span>
        </article>
      </div>
      <Panel
        title="Pool reservation calendar"
        note="Conflicts, license and training are checked before confirmation"
        action={
          <select
            value={poolId}
            onChange={(event) => setPoolId(event.target.value)}
          >
            {pools.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
        }
      >
        <div className="reservation-calendar">
          <header>
            <span>Vehicle</span>
            {Array.from({ length: 7 }, (_, index) => {
              const date = new Date();
              date.setDate(date.getDate() + index);
              return (
                <span key={index}>
                  {date.toLocaleDateString(undefined, {
                    weekday: "short",
                    day: "numeric",
                  })}
                </span>
              );
            })}
          </header>
          {(pool?.vehicleIds ?? []).map((vehicleId) => {
            const vehicle = fleet.vehicles.find(
              (candidate) => candidate.id === vehicleId,
            );
            return (
              <div key={vehicleId}>
                <strong>{vehicle?.unitNumber}</strong>
                {Array.from({ length: 7 }, (_, index) => {
                  const date = new Date();
                  date.setDate(date.getDate() + index);
                  const reservation = active.find(
                    (candidate) =>
                      candidate.vehicleId === vehicleId &&
                      candidate.startsAt.slice(0, 10) ===
                        date.toISOString().slice(0, 10),
                  );
                  return (
                    <span key={index}>
                      {reservation ? (
                        <button
                          className={`reservation-block ${reservation.status}`}
                          title={reservation.purpose}
                        >
                          {
                            drivers.find(
                              (driver) => driver.id === reservation.driverId,
                            )?.displayName
                          }
                          <small>{reservation.status}</small>
                        </button>
                      ) : (
                        <i>Available</i>
                      )}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      </Panel>
      <Panel
        title="Reservation desk"
        note="Check-out and return meters maintain chain of custody"
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Reservation</th>
                <th>Vehicle</th>
                <th>Driver</th>
                <th>Period</th>
                <th>Purpose</th>
                <th>Meter</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {state.reservations.map((reservation) => (
                <tr key={reservation.id}>
                  <td>
                    <strong>{reservation.id.slice(0, 8)}</strong>
                    <span>
                      {
                        pools.find(
                          (candidate) => candidate.id === reservation.poolId,
                        )?.name
                      }
                    </span>
                  </td>
                  <td>
                    {
                      fleet.vehicles.find(
                        (vehicle) => vehicle.id === reservation.vehicleId,
                      )?.unitNumber
                    }
                  </td>
                  <td>
                    {
                      drivers.find(
                        (driver) => driver.id === reservation.driverId,
                      )?.displayName
                    }
                  </td>
                  <td>
                    {shortDate(reservation.startsAt)}
                    <span>
                      {new Date(reservation.startsAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      –
                      {new Date(reservation.endsAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </td>
                  <td>{reservation.purpose}</td>
                  <td>
                    {reservation.checkedOutOdometerKm?.toLocaleString() ?? "—"}
                    {reservation.returnedOdometerKm && (
                      <span>
                        Return {reservation.returnedOdometerKm.toLocaleString()}
                      </span>
                    )}
                  </td>
                  <td>
                    <Status
                      tone={
                        reservation.status === "completed"
                          ? "success"
                          : "default"
                      }
                    >
                      {reservation.status.replaceAll("-", " ")}
                    </Status>
                  </td>
                  <td>
                    {reservation.status === "confirmed" ? (
                      <button
                        className="button small"
                        onClick={() => checkOut(reservation)}
                      >
                        Check out
                      </button>
                    ) : reservation.status === "checked-out" ? (
                      <button
                        className="button small"
                        onClick={() => checkIn(reservation)}
                      >
                        Return
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {state.reservations.length === 0 && (
          <div className="workflow-empty">
            <Calendar />
            <strong>No reservations yet</strong>
            <span>
              Create a reservation to allocate an eligible pool vehicle.
            </span>
          </div>
        )}
      </Panel>
      {showForm && pool && (
        <Modal
          title="Reserve a pool vehicle"
          detail="FleetWise checks availability, driver credentials and booking policy."
          onClose={() => setShowForm(false)}
        >
          <form className="workflow-form" onSubmit={submit}>
            <div className="workflow-form-grid">
              <Field label="Driver">
                <select name="driverId" defaultValue="">
                  <option value="">Select driver</option>
                  {drivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.displayName} · Class {driver.licenseClass}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Vehicle">
                <select name="vehicleId" defaultValue="">
                  <option value="">Select vehicle</option>
                  {availablePoolVehicles(
                    pool,
                    fleet.vehicles,
                    state.reservations,
                    new Date(renderedAt).toISOString(),
                    new Date(renderedAt + 3_600_000).toISOString(),
                  ).map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicleDisplayName(vehicle)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Start">
                <input name="startsAt" type="datetime-local" />
              </Field>
              <Field label="End">
                <input name="endsAt" type="datetime-local" />
              </Field>
              <Field label="Purpose">
                <input name="purpose" />
              </Field>
              <Field label="Destination">
                <input name="destination" />
              </Field>
            </div>
            {errors.length > 0 && (
              <div className="form-errors" role="alert">
                <AlertTriangle />
                <div>
                  {errors.map((error) => (
                    <p key={error}>{error}</p>
                  ))}
                </div>
              </div>
            )}
            <footer>
              <button
                type="button"
                className="button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button className="button primary">
                <Save size={15} /> Confirm reservation
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </Page>
  );
}

const parseCsv = (text: string): RawMeterRow[] => {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((header) => header.trim());
  return lines.slice(1).map((line, index) => {
    const values = line.split(",").map((value) => value.trim());
    const get = (name: string) => values[headers.indexOf(name)] ?? "";
    return {
      row: index + 2,
      unitNumber: get("unitNumber"),
      recordedAt: get("recordedAt"),
      odometer: get("odometer"),
      engineHours: get("engineHours"),
      source: get("source"),
      reference: get("reference"),
    };
  });
};

export function TelematicsImportPage() {
  const { state: fleet } = useFleet();
  const { state, dispatch } = useOperations();
  const [step, setStep] = useState<
    "upload" | "mapping" | "review" | "complete"
  >("upload");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<RawMeterRow[]>([]);
  const [distanceUnit, setDistanceUnit] = useState<"km" | "mi">("km");
  const [result, setResult] =
    useState<ReturnType<typeof validateMeterImport>>();
  const loadFile = async (file: File) => {
    setFileName(file.name);
    setRows(parseCsv(await file.text()));
    setStep("mapping");
  };
  const validate = () => {
    const validation = validateMeterImport(
      rows,
      fleet.vehicles,
      state.meterReadings,
      { ...defaultMeterImportPolicy, distanceUnit },
    );
    setResult(validation);
    setStep("review");
  };
  const correctCell = (
    rowNumber: number,
    field: keyof RawMeterRow,
    value: string,
  ) => {
    setRows((current) =>
      current.map((row) =>
        row.row === rowNumber ? { ...row, [field]: value } : row,
      ),
    );
  };
  const revalidate = () => {
    const validation = validateMeterImport(
      rows,
      fleet.vehicles,
      state.meterReadings,
      { ...defaultMeterImportPolicy, distanceUnit },
    );
    setResult(validation);
  };
  const commit = () => {
    if (!result) return;
    const batchId = crypto.randomUUID();
    const readings = commitMeterImport(result.accepted, batchId, () =>
      crypto.randomUUID(),
    );
    const batch: ImportBatch = {
      id: batchId,
      kind: "meters",
      fileName,
      importedAt: today(),
      importedBy: "Fleet Manager",
      sourceRowCount: rows.length,
      acceptedRowCount: result.accepted.length,
      rejectedRowCount: result.rejected.length,
      duplicateRowCount: result.duplicates.length,
      status: "committed",
      errors: result.rejected.flatMap((entry) => entry.errors),
      fingerprint: `${fileName}:${rows.length}:${rows.map((row) => row.reference).join("|")}`,
    };
    dispatch({ type: "commit-import", batch, meterReadings: readings });
    setStep("complete");
  };
  const manualExample = () => {
    const vehicle = fleet.vehicles[0];
    if (!vehicle) return;
    setFileName("example-meters.csv");
    setRows([
      {
        row: 2,
        unitNumber: vehicle.unitNumber,
        recordedAt: today(),
        odometer: String(vehicle.odometerKm + 12),
        engineHours: String(vehicle.engineHours + 1),
        source: "telematics",
        reference: `example-${Date.now()}`,
      },
    ]);
    setStep("mapping");
  };
  return (
    <Page>
      <div className="import-steps">
        {[
          ["upload", "Upload"],
          ["mapping", "Map fields"],
          ["review", "Validate & correct"],
          ["complete", "Commit"],
        ].map(([id, label], index) => (
          <div
            key={id}
            className={
              step === id
                ? "active"
                : ["upload", "mapping", "review", "complete"].indexOf(step) >
                    index
                  ? "done"
                  : ""
            }
          >
            <i>
              {["upload", "mapping", "review", "complete"].indexOf(step) >
              index ? (
                <Check />
              ) : (
                index + 1
              )}
            </i>
            <span>{label}</span>
          </div>
        ))}
      </div>
      {step === "upload" && (
        <Panel
          title="Import odometer and engine-hour readings"
          note="CSV data remains local until validation succeeds"
        >
          <div className="upload-zone">
            <Upload />
            <h3>Choose a telematics or meter CSV</h3>
            <p>
              Required columns: unitNumber, recordedAt, odometer. Optional:
              engineHours, source, reference.
            </p>
            <label className="button primary">
              Choose CSV
              <input
                hidden
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void loadFile(file);
                }}
              />
            </label>
            <button className="link-button" onClick={manualExample}>
              Load a one-row example
            </button>
          </div>
          <div className="import-guidance">
            <article>
              <ShieldCheck />
              <div>
                <strong>Chronology validation</strong>
                <p>
                  Regressions and readings beyond later meters are quarantined.
                </p>
              </div>
            </article>
            <article>
              <Gauge />
              <div>
                <strong>Distance normalization</strong>
                <p>Miles convert to canonical kilometers before commit.</p>
              </div>
            </article>
            <article>
              <ArrowRightLeft />
              <div>
                <strong>Duplicate control</strong>
                <p>References and near-identical readings are detected.</p>
              </div>
            </article>
          </div>
        </Panel>
      )}
      {step === "mapping" && (
        <Panel
          title="Confirm source mapping"
          note={`${fileName} · ${rows.length} data rows`}
          action={
            <button className="button primary" onClick={validate}>
              Validate rows <ChevronRight size={15} />
            </button>
          }
        >
          <div className="mapping-grid">
            <aside>
              <Field label="Source distance unit">
                <select
                  value={distanceUnit}
                  onChange={(event) =>
                    setDistanceUnit(event.target.value as "km" | "mi")
                  }
                >
                  <option value="km">Kilometers</option>
                  <option value="mi">Miles</option>
                </select>
              </Field>
              <h3>Expected fields</h3>
              {[
                "unitNumber",
                "recordedAt",
                "odometer",
                "engineHours",
                "source",
                "reference",
              ].map((field, index) => (
                <div key={field}>
                  <span>{field}</span>
                  <ArrowRightLeft />
                  <strong>
                    {field}
                    {index < 3 && " *"}
                  </strong>
                </div>
              ))}
            </aside>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Unit</th>
                    <th>Recorded</th>
                    <th>Odometer</th>
                    <th>Hours</th>
                    <th>Source</th>
                    <th>Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 10).map((row) => (
                    <tr key={row.row}>
                      <td>{row.row}</td>
                      <td>{row.unitNumber}</td>
                      <td>{row.recordedAt}</td>
                      <td>{row.odometer}</td>
                      <td>{row.engineHours || "—"}</td>
                      <td>{row.source || "import"}</td>
                      <td>{row.reference || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      )}
      {step === "review" && result && (
        <Panel
          title="Validation results"
          note="Correct rejected values and revalidate before commit"
          action={
            <>
              <button className="button" onClick={() => setStep("mapping")}>
                Back
              </button>
              <button
                className="button primary"
                disabled={result.rejected.length > 0}
                onClick={commit}
              >
                Commit {result.accepted.length} readings
              </button>
            </>
          }
        >
          <div className="validation-summary">
            <article className="success">
              <Check />
              <strong>{result.accepted.length}</strong>
              <span>Accepted</span>
            </article>
            <article className="danger">
              <AlertTriangle />
              <strong>{result.rejected.length}</strong>
              <span>Rejected</span>
            </article>
            <article>
              <ArrowRightLeft />
              <strong>{result.duplicates.length}</strong>
              <span>Duplicates</span>
            </article>
            <article className="warning">
              <LifeBuoy />
              <strong>{result.warnings.length}</strong>
              <span>Warnings</span>
            </article>
          </div>
          {result.rejected.length > 0 && (
            <div className="correction-table">
              <header>
                <strong>Rows requiring correction</strong>
                <button className="button" onClick={revalidate}>
                  Revalidate
                </button>
              </header>
              {result.rejected.map(({ source, errors }) => (
                <article key={source.row}>
                  <span>Row {source.row}</span>
                  <div className="correction-fields">
                    <Field label="Unit">
                      <input
                        value={source.unitNumber}
                        onChange={(event) =>
                          correctCell(
                            source.row,
                            "unitNumber",
                            event.target.value,
                          )
                        }
                      />
                    </Field>
                    <Field label="Recorded at">
                      <input
                        value={source.recordedAt}
                        onChange={(event) =>
                          correctCell(
                            source.row,
                            "recordedAt",
                            event.target.value,
                          )
                        }
                      />
                    </Field>
                    <Field label="Odometer">
                      <input
                        value={source.odometer}
                        onChange={(event) =>
                          correctCell(
                            source.row,
                            "odometer",
                            event.target.value,
                          )
                        }
                      />
                    </Field>
                  </div>
                  <ul>
                    {errors.map((error) => (
                      <li key={`${error.field}-${error.code}`}>
                        {error.message}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}
          <div className="accepted-preview">
            <h3>Accepted preview</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Vehicle</th>
                    <th>Timestamp</th>
                    <th>Odometer</th>
                    <th>Engine hours</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {result.accepted.slice(0, 20).map((row) => (
                    <tr key={row.row}>
                      <td>{row.row}</td>
                      <td>
                        {
                          fleet.vehicles.find(
                            (vehicle) => vehicle.id === row.vehicleId,
                          )?.unitNumber
                        }
                      </td>
                      <td>{shortDate(row.recordedAt)}</td>
                      <td>{row.odometerKm.toLocaleString()} km</td>
                      <td>{row.engineHours?.toLocaleString() ?? "—"}</td>
                      <td>{row.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      )}
      {step === "complete" && (
        <Panel
          title="Import committed"
          note="Readings are now available to maintenance forecasting"
        >
          <div className="commit-success">
            <Check />
            <h3>{result?.accepted.length ?? 0} readings committed</h3>
            <p>
              Batch {state.imports[0]?.id.slice(0, 8)} is retained for audit and
              rollback review.
            </p>
            <div>
              <button
                className="button"
                onClick={() => {
                  setStep("upload");
                  setRows([]);
                  setResult(undefined);
                }}
              >
                Import another file
              </button>
              <button className="button primary">View meter history</button>
            </div>
          </div>
        </Panel>
      )}
    </Page>
  );
}

export function NotificationsPage() {
  const { state, dispatch, upsert, remove } = useOperations();
  const [tab, setTab] = useState<"inbox" | "rules">("inbox");
  const [showRule, setShowRule] = useState(false);
  const visible = state.notifications.filter((item) => !item.dismissedAt);
  const submitRule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const rule: NotificationRule = {
      id: crypto.randomUUID(),
      name: String(data.get("name")),
      event: data.get("event") as NotificationRule["event"],
      channels: data.getAll("channels") as NotificationRule["channels"],
      audienceRoles: data.getAll("roles") as NotificationRule["audienceRoles"],
      leadTimeDays: Number(data.get("leadTimeDays")) || undefined,
      active: true,
    };
    upsert("notificationRules", rule);
    setShowRule(false);
  };
  const createTest = (rule: NotificationRule) => {
    const notification: NotificationItem = {
      id: crypto.randomUUID(),
      ruleId: rule.id,
      createdAt: today(),
      title: `Test: ${rule.name}`,
      message: `Notification rule “${rule.name}” matched a simulated ${rule.event} event.`,
      severity: "info",
    };
    upsert("notifications", notification);
    setTab("inbox");
  };
  return (
    <Page
      actions={
        <button className="button primary" onClick={() => setShowRule(true)}>
          <Plus size={16} /> New rule
        </button>
      }
    >
      <div className="notification-header">
        <div>
          <Bell />
          <span>
            <strong>{visible.filter((item) => !item.readAt).length}</strong>
            <small>Unread notifications</small>
          </span>
        </div>
        <nav>
          <button
            className={tab === "inbox" ? "active" : ""}
            onClick={() => setTab("inbox")}
          >
            Inbox
          </button>
          <button
            className={tab === "rules" ? "active" : ""}
            onClick={() => setTab("rules")}
          >
            Rules & delivery
          </button>
        </nav>
      </div>
      {tab === "inbox" && (
        <Panel
          title="Notification inbox"
          note="Operational alerts generated by active local rules"
          action={
            <button
              className="button"
              onClick={() =>
                visible.forEach((item) =>
                  dispatch({
                    type: "mark-notification-read",
                    id: item.id,
                    at: today(),
                  }),
                )
              }
            >
              Mark all read
            </button>
          }
        >
          <div className="notification-list">
            {visible.map((item) => (
              <article key={item.id} className={!item.readAt ? "unread" : ""}>
                <i className={item.severity}>
                  <Bell />
                </i>
                <div>
                  <header>
                    <strong>{item.title}</strong>
                    <Status
                      tone={
                        item.severity === "critical"
                          ? "danger"
                          : item.severity === "warning"
                            ? "warning"
                            : "default"
                      }
                    >
                      {item.severity}
                    </Status>
                  </header>
                  <p>{item.message}</p>
                  <small>
                    {shortDate(item.createdAt)} · {item.entityType ?? "System"}
                  </small>
                </div>
                <div>
                  {!item.readAt && (
                    <button
                      className="icon-button"
                      title="Mark read"
                      onClick={() =>
                        dispatch({
                          type: "mark-notification-read",
                          id: item.id,
                          at: today(),
                        })
                      }
                    >
                      <Check />
                    </button>
                  )}
                  <button
                    className="icon-button"
                    title="Dismiss"
                    onClick={() =>
                      dispatch({
                        type: "dismiss-notification",
                        id: item.id,
                        at: today(),
                      })
                    }
                  >
                    <X />
                  </button>
                </div>
              </article>
            ))}
          </div>
          {visible.length === 0 && (
            <div className="workflow-empty">
              <Bell />
              <strong>Inbox is clear</strong>
              <span>Matching rule events will appear here.</span>
            </div>
          )}
        </Panel>
      )}
      {tab === "rules" && (
        <Panel
          title="Notification rules"
          note="Choose the event, audience, lead time and delivery channels"
        >
          <div className="rule-list">
            {state.notificationRules.map((rule) => (
              <article key={rule.id}>
                <span className="rule-icon">
                  <Settings2 />
                </span>
                <div>
                  <header>
                    <strong>{rule.name}</strong>
                    <Status tone={rule.active ? "success" : "muted"}>
                      {rule.active ? "active" : "paused"}
                    </Status>
                  </header>
                  <p>
                    {rule.event.replaceAll("-", " ")} ·{" "}
                    {rule.audienceRoles.join(", ")}
                  </p>
                  <small>
                    {rule.channels.join(" + ")}
                    {rule.leadTimeDays
                      ? ` · ${rule.leadTimeDays} days before`
                      : ""}
                  </small>
                </div>
                <button
                  className="button small"
                  onClick={() => createTest(rule)}
                >
                  <Send size={14} /> Test
                </button>
                <button
                  className="icon-button"
                  title="Delete rule"
                  onClick={() => remove("notificationRules", rule.id)}
                >
                  <Trash2 />
                </button>
              </article>
            ))}
          </div>
          {state.notificationRules.length === 0 && (
            <div className="workflow-empty">
              <Settings2 />
              <strong>No notification rules</strong>
              <span>
                Create a rule for due service, escalated defects, expiring
                documents, approvals, stock or devices.
              </span>
            </div>
          )}
        </Panel>
      )}
      {showRule && (
        <Modal
          title="Create notification rule"
          detail="Rules run locally while FleetWise is open."
          onClose={() => setShowRule(false)}
        >
          <form className="workflow-form" onSubmit={submitRule}>
            <div className="workflow-form-grid">
              <Field label="Rule name">
                <input name="name" required autoFocus />
              </Field>
              <Field label="Trigger event">
                <select name="event">
                  <option value="service-due">Service due</option>
                  <option value="defect-escalated">Defect escalated</option>
                  <option value="document-expiring">Document expiring</option>
                  <option value="approval-requested">Approval requested</option>
                  <option value="stock-low">Stock low</option>
                  <option value="device-stale">Telematics device stale</option>
                </select>
              </Field>
              <Field
                label="Lead time (days)"
                hint="Optional for time-based events"
              >
                <input name="leadTimeDays" type="number" min="0" max="365" />
              </Field>
            </div>
            <fieldset>
              <legend>Delivery channels</legend>
              <label>
                <input
                  type="checkbox"
                  name="channels"
                  value="in-app"
                  defaultChecked
                />{" "}
                In-app inbox
              </label>
              <label>
                <input type="checkbox" name="channels" value="email" /> Email
                (requires production service)
              </label>
            </fieldset>
            <fieldset>
              <legend>Audience roles</legend>
              {["driver", "technician", "fleet-manager", "administrator"].map(
                (role) => (
                  <label key={role}>
                    <input
                      type="checkbox"
                      name="roles"
                      value={role}
                      defaultChecked={role === "fleet-manager"}
                    />{" "}
                    {role.replace("-", " ")}
                  </label>
                ),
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
              <button className="button primary">
                <Save size={15} /> Save rule
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </Page>
  );
}
