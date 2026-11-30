import type { Id, ISODate, Vehicle } from "../domain/types";

export interface DriverProfile {
  id: Id;
  employeeNumber: string;
  displayName: string;
  status: "active" | "leave" | "suspended" | "inactive";
  homeDepartment: string;
  email?: string;
  phone?: string;
  licenseNumberMasked: string;
  licenseClass: string;
  licenseExpiresAt: ISODate;
  endorsements: string[];
  restrictions: string[];
  hiredAt: ISODate;
}

export const DEMO_DRIVER_PROFILES: DriverProfile[] = [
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

export interface DriverTraining {
  id: Id;
  driverId: Id;
  course: string;
  completedAt: ISODate;
  expiresAt?: ISODate;
  provider: string;
  certificateReference?: string;
}

export interface DriverIncident {
  id: Id;
  driverId: Id;
  vehicleId?: Id;
  occurredAt: ISODate;
  category: "collision" | "citation" | "complaint" | "near-miss" | "damage";
  severity: "minor" | "moderate" | "major";
  description: string;
  preventable?: boolean;
  cost?: number;
  closedAt?: ISODate;
}

export interface VehiclePool {
  id: Id;
  name: string;
  department: string;
  vehicleIds: Id[];
  eligibilityTraining: string[];
  minimumLicenseClass?: string;
  advanceBookingDays: number;
  active: boolean;
}

export interface VehicleReservation {
  id: Id;
  poolId: Id;
  vehicleId: Id;
  driverId: Id;
  startsAt: ISODate;
  endsAt: ISODate;
  purpose: string;
  destination?: string;
  status:
    | "requested"
    | "confirmed"
    | "checked-out"
    | "completed"
    | "cancelled"
    | "no-show";
  checkedOutOdometerKm?: number;
  returnedOdometerKm?: number;
}

export interface Assignment {
  id: Id;
  vehicleId: Id;
  driverId: Id;
  startsAt: ISODate;
  endsAt?: ISODate;
  kind: "primary" | "temporary";
  department: string;
  note?: string;
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
  warnings: string[];
}

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
  new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd);

export function driverEligibility(
  driver: DriverProfile,
  pool: VehiclePool,
  trainings: DriverTraining[],
  at = new Date(),
): EligibilityResult {
  const reasons: string[] = [];
  const warnings: string[] = [];
  if (driver.status !== "active")
    reasons.push(`Driver status is ${driver.status}.`);
  if (new Date(driver.licenseExpiresAt) < at)
    reasons.push("Driver license is expired.");
  else {
    const remainingDays =
      (new Date(driver.licenseExpiresAt).getTime() - at.getTime()) / 86_400_000;
    if (remainingDays <= 30)
      warnings.push(
        `Driver license expires in ${Math.ceil(remainingDays)} days.`,
      );
  }
  if (
    pool.minimumLicenseClass &&
    driver.licenseClass < pool.minimumLicenseClass
  )
    reasons.push(`Pool requires license class ${pool.minimumLicenseClass}.`);
  for (const requiredCourse of pool.eligibilityTraining) {
    const valid = trainings.some(
      (training) =>
        training.driverId === driver.id &&
        training.course === requiredCourse &&
        (!training.expiresAt || new Date(training.expiresAt) >= at),
    );
    if (!valid)
      reasons.push(
        `Required training is missing or expired: ${requiredCourse}.`,
      );
  }
  return { eligible: reasons.length === 0, reasons, warnings };
}

export function availablePoolVehicles(
  pool: VehiclePool,
  vehicles: Vehicle[],
  reservations: VehicleReservation[],
  startsAt: string,
  endsAt: string,
) {
  if (new Date(endsAt) <= new Date(startsAt))
    throw new Error("Reservation end must follow start.");
  return vehicles.filter(
    (vehicle) =>
      pool.vehicleIds.includes(vehicle.id) &&
      vehicle.status === "active" &&
      !reservations.some(
        (reservation) =>
          reservation.vehicleId === vehicle.id &&
          !["cancelled", "completed", "no-show"].includes(reservation.status) &&
          overlaps(startsAt, endsAt, reservation.startsAt, reservation.endsAt),
      ),
  );
}

export function validateReservation(
  reservation: VehicleReservation,
  pool: VehiclePool,
  driver: DriverProfile,
  vehicles: Vehicle[],
  reservations: VehicleReservation[],
  trainings: DriverTraining[],
  now = new Date(),
): string[] {
  const errors: string[] = [];
  if (!reservation.purpose.trim())
    errors.push("Reservation purpose is required.");
  if (reservation.poolId !== pool.id)
    errors.push("Reservation does not belong to selected pool.");
  if (!pool.vehicleIds.includes(reservation.vehicleId))
    errors.push("Vehicle is not in selected pool.");
  if (new Date(reservation.endsAt) <= new Date(reservation.startsAt))
    errors.push("Reservation end must follow start.");
  const maximum = new Date(now);
  maximum.setDate(maximum.getDate() + pool.advanceBookingDays);
  if (new Date(reservation.startsAt) > maximum)
    errors.push(
      `Pool allows booking only ${pool.advanceBookingDays} days ahead.`,
    );
  errors.push(
    ...driverEligibility(
      driver,
      pool,
      trainings,
      new Date(reservation.startsAt),
    ).reasons,
  );
  const vehicle = vehicles.find(
    (candidate) => candidate.id === reservation.vehicleId,
  );
  if (!vehicle || vehicle.status !== "active")
    errors.push("Vehicle is not operationally available.");
  const conflict = reservations.some(
    (candidate) =>
      candidate.id !== reservation.id &&
      candidate.vehicleId === reservation.vehicleId &&
      !["cancelled", "completed", "no-show"].includes(candidate.status) &&
      overlaps(
        reservation.startsAt,
        reservation.endsAt,
        candidate.startsAt,
        candidate.endsAt,
      ),
  );
  if (conflict) errors.push("Vehicle has a conflicting reservation.");
  return [...new Set(errors)];
}

export function checkoutReservation(
  reservation: VehicleReservation,
  odometerKm: number,
  at: string,
): VehicleReservation {
  if (reservation.status !== "confirmed")
    throw new Error("Only confirmed reservations can be checked out.");
  if (!Number.isFinite(odometerKm) || odometerKm < 0)
    throw new Error("Checkout odometer must be non-negative.");
  if (
    new Date(at).getTime() <
    new Date(reservation.startsAt).getTime() - 3_600_000
  )
    throw new Error("Checkout is more than one hour early.");
  return {
    ...reservation,
    status: "checked-out",
    checkedOutOdometerKm: odometerKm,
  };
}

export function returnReservation(
  reservation: VehicleReservation,
  odometerKm: number,
): VehicleReservation {
  if (reservation.status !== "checked-out")
    throw new Error("Reservation is not checked out.");
  if (reservation.checkedOutOdometerKm === undefined)
    throw new Error("Checkout odometer is missing.");
  if (odometerKm < reservation.checkedOutOdometerKm)
    throw new Error("Return odometer cannot be below checkout.");
  return {
    ...reservation,
    status: "completed",
    returnedOdometerKm: odometerKm,
  };
}

export function validateAssignment(
  candidate: Assignment,
  assignments: Assignment[],
): string[] {
  const errors: string[] = [];
  if (candidate.endsAt && candidate.endsAt <= candidate.startsAt)
    errors.push("Assignment end must follow start.");
  const candidateEnd = candidate.endsAt ?? "9999-12-31T23:59:59.999Z";
  const conflict = assignments.some(
    (assignment) =>
      assignment.id !== candidate.id &&
      assignment.vehicleId === candidate.vehicleId &&
      assignment.kind === "primary" &&
      candidate.kind === "primary" &&
      overlaps(
        candidate.startsAt,
        candidateEnd,
        assignment.startsAt,
        assignment.endsAt ?? "9999-12-31T23:59:59.999Z",
      ),
  );
  if (conflict)
    errors.push("Vehicle already has a primary assignment in this period.");
  return errors;
}

export function driverRiskScore(
  driver: DriverProfile,
  incidents: DriverIncident[],
  now = new Date(),
) {
  const twoYearsAgo = new Date(now);
  twoYearsAgo.setUTCFullYear(twoYearsAgo.getUTCFullYear() - 2);
  const relevant = incidents.filter(
    (incident) =>
      incident.driverId === driver.id &&
      new Date(incident.occurredAt) >= twoYearsAgo,
  );
  const points = relevant.reduce((sum, incident) => {
    const severity = { minor: 5, moderate: 15, major: 35 }[incident.severity];
    const preventability =
      incident.preventable === true
        ? 1.5
        : incident.preventable === false
          ? 0.75
          : 1;
    return sum + severity * preventability;
  }, 0);
  const score = Math.min(100, points);
  return {
    driverId: driver.id,
    score,
    level: score >= 60 ? "high" : score >= 25 ? "medium" : "low",
    incidentCount: relevant.length,
  };
}

export type Permission =
  | "assets.read"
  | "assets.write"
  | "meters.import"
  | "inspections.perform"
  | "defects.resolve"
  | "work-orders.write"
  | "work-orders.approve"
  | "inventory.write"
  | "purchasing.approve"
  | "reports.read"
  | "settings.manage";

export type LocalRole =
  "viewer" | "driver" | "technician" | "fleet-manager" | "administrator";

const rolePermissions: Record<LocalRole, Permission[]> = {
  viewer: ["assets.read", "reports.read"],
  driver: ["assets.read", "inspections.perform"],
  technician: [
    "assets.read",
    "inspections.perform",
    "defects.resolve",
    "work-orders.write",
    "inventory.write",
  ],
  "fleet-manager": [
    "assets.read",
    "assets.write",
    "meters.import",
    "inspections.perform",
    "defects.resolve",
    "work-orders.write",
    "work-orders.approve",
    "inventory.write",
    "purchasing.approve",
    "reports.read",
  ],
  administrator: [
    "assets.read",
    "assets.write",
    "meters.import",
    "inspections.perform",
    "defects.resolve",
    "work-orders.write",
    "work-orders.approve",
    "inventory.write",
    "purchasing.approve",
    "reports.read",
    "settings.manage",
  ],
};

export function can(role: LocalRole, permission: Permission) {
  return rolePermissions[role].includes(permission);
}

export function requirePermission(role: LocalRole, permission: Permission) {
  if (!can(role, permission))
    throw new Error(`Role ${role} lacks permission ${permission}.`);
}
