import type {
  ImportRowError,
  MeterReading,
  MeterSource,
  TelematicsDevice,
} from "../domain/operations";
import type { Id, Vehicle } from "../domain/types";

export interface RawMeterRow {
  row: number;
  unitNumber: string;
  recordedAt: string;
  odometer: string;
  engineHours?: string;
  source?: string;
  reference?: string;
}

export interface ParsedMeterRow {
  row: number;
  vehicleId: Id;
  recordedAt: string;
  odometerKm: number;
  engineHours?: number;
  source: MeterSource;
  reference?: string;
}

export interface MeterImportPolicy {
  distanceUnit: "km" | "mi";
  maximumFutureMinutes: number;
  maximumDailyDistanceKm: number;
  duplicateMinutes: number;
  allowRegression: boolean;
}

export const defaultMeterImportPolicy: MeterImportPolicy = {
  distanceUnit: "km",
  maximumFutureMinutes: 10,
  maximumDailyDistanceKm: 1800,
  duplicateMinutes: 5,
  allowRegression: false,
};

const sources = new Set<MeterSource>([
  "manual",
  "fuel",
  "inspection",
  "work-order",
  "telematics",
  "import",
]);
const numeric = (value?: string) => {
  if (!value?.trim()) return undefined;
  const parsed = Number(value.replaceAll(",", ""));
  return Number.isFinite(parsed) ? parsed : undefined;
};

export function validateMeterImport(
  rows: RawMeterRow[],
  vehicles: Vehicle[],
  existing: MeterReading[],
  policy = defaultMeterImportPolicy,
  now = new Date(),
) {
  const accepted: ParsedMeterRow[] = [];
  const rejected: Array<{ source: RawMeterRow; errors: ImportRowError[] }> = [];
  const duplicates: ParsedMeterRow[] = [];
  const warnings: Array<{ row: number; message: string }> = [];
  const vehicleByUnit = new Map(
    vehicles.map((vehicle) => [vehicle.unitNumber.toLowerCase(), vehicle]),
  );
  const references = new Set(
    existing.map((reading) => reading.sourceReference).filter(Boolean),
  );

  for (const row of rows) {
    const errors: ImportRowError[] = [];
    const vehicle = vehicleByUnit.get(row.unitNumber.trim().toLowerCase());
    if (!vehicle)
      errors.push({
        row: row.row,
        field: "unitNumber",
        code: "unknown-reference",
        message: `Unknown unit ${row.unitNumber}.`,
      });
    const timestamp = new Date(row.recordedAt);
    if (!Number.isFinite(timestamp.getTime()))
      errors.push({
        row: row.row,
        field: "recordedAt",
        code: "invalid",
        message: "Timestamp is invalid.",
      });
    else if (
      timestamp.getTime() >
      now.getTime() + policy.maximumFutureMinutes * 60_000
    )
      errors.push({
        row: row.row,
        field: "recordedAt",
        code: "invalid",
        message: "Timestamp is too far in the future.",
      });
    const odometer = numeric(row.odometer);
    if (odometer === undefined || odometer < 0)
      errors.push({
        row: row.row,
        field: "odometer",
        code: "invalid",
        message: "Odometer must be non-negative.",
      });
    const engineHours = numeric(row.engineHours);
    if (row.engineHours && (engineHours === undefined || engineHours < 0))
      errors.push({
        row: row.row,
        field: "engineHours",
        code: "invalid",
        message: "Engine hours must be non-negative.",
      });
    const source = (row.source?.toLowerCase() || "import") as MeterSource;
    if (!sources.has(source))
      errors.push({
        row: row.row,
        field: "source",
        code: "invalid",
        message: "Meter source is unknown.",
      });
    if (row.reference && references.has(row.reference))
      errors.push({
        row: row.row,
        field: "reference",
        code: "duplicate",
        message: "Reference was already imported.",
      });
    if (
      errors.length ||
      !vehicle ||
      odometer === undefined ||
      !Number.isFinite(timestamp.getTime())
    ) {
      rejected.push({ source: row, errors });
      continue;
    }
    const candidate: ParsedMeterRow = {
      row: row.row,
      vehicleId: vehicle.id,
      recordedAt: timestamp.toISOString(),
      odometerKm: policy.distanceUnit === "mi" ? odometer * 1.609344 : odometer,
      engineHours,
      source,
      reference: row.reference,
    };
    const history = [
      ...existing,
      ...accepted.map((item): MeterReading => ({
        id: `row-${item.row}`,
        vehicleId: item.vehicleId,
        recordedAt: item.recordedAt,
        odometerKm: item.odometerKm,
        engineHours: item.engineHours,
        source: item.source,
        confidence: "reported",
        sourceReference: item.reference,
      })),
    ].filter((reading) => reading.vehicleId === vehicle.id);
    const duplicate = history.some(
      (reading) =>
        Math.abs(reading.odometerKm - candidate.odometerKm) < 0.01 &&
        Math.abs(
          new Date(reading.recordedAt).getTime() - timestamp.getTime(),
        ) <=
          policy.duplicateMinutes * 60_000,
    );
    if (duplicate) {
      duplicates.push(candidate);
      continue;
    }
    const prior = history
      .filter((reading) => reading.recordedAt <= candidate.recordedAt)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
    const next = history
      .filter((reading) => reading.recordedAt > candidate.recordedAt)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))[0];
    if (
      !policy.allowRegression &&
      ((prior && candidate.odometerKm < prior.odometerKm) ||
        (next && candidate.odometerKm > next.odometerKm))
    ) {
      rejected.push({
        source: row,
        errors: [
          {
            row: row.row,
            field: "odometer",
            code: "regression",
            message: "Reading conflicts with meter chronology.",
          },
        ],
      });
      continue;
    }
    if (prior) {
      const days = Math.max(
        (timestamp.getTime() - new Date(prior.recordedAt).getTime()) /
          86_400_000,
        1 / 24,
      );
      const dailyDistance = (candidate.odometerKm - prior.odometerKm) / days;
      if (dailyDistance > policy.maximumDailyDistanceKm)
        warnings.push({
          row: row.row,
          message: `Implied use is ${dailyDistance.toFixed(0)} km/day.`,
        });
    }
    accepted.push(candidate);
    if (row.reference) references.add(row.reference);
  }
  return { accepted, rejected, duplicates, warnings };
}

export function commitMeterImport(
  rows: ParsedMeterRow[],
  batchId: Id,
  createId: () => Id,
): MeterReading[] {
  return rows.map((row) => ({
    id: createId(),
    vehicleId: row.vehicleId,
    recordedAt: row.recordedAt,
    odometerKm: Number(row.odometerKm.toFixed(3)),
    engineHours:
      row.engineHours === undefined
        ? undefined
        : Number(row.engineHours.toFixed(2)),
    source: row.source,
    sourceReference: row.reference,
    confidence: row.source === "telematics" ? "verified" : "reported",
    importedBatchId: batchId,
  }));
}

export function latestMeters(readings: MeterReading[]) {
  const result = new Map<Id, MeterReading>();
  for (const reading of [...readings].sort((a, b) =>
    a.recordedAt.localeCompare(b.recordedAt),
  )) {
    const prior = result.get(reading.vehicleId);
    if (
      !prior ||
      reading.recordedAt > prior.recordedAt ||
      (reading.recordedAt === prior.recordedAt &&
        reading.confidence === "verified")
    ) {
      result.set(reading.vehicleId, reading);
    }
  }
  return result;
}

export function normalizeDeviceReading(
  device: TelematicsDevice,
  recordedAt: string,
  odometerKm: number,
  engineHours?: number,
): Omit<MeterReading, "id"> {
  if (device.status !== "active")
    throw new Error("Telematics device is not active.");
  const timestamp = new Date(recordedAt);
  if (!Number.isFinite(timestamp.getTime()))
    throw new Error("Device timestamp is invalid.");
  if (!Number.isFinite(odometerKm) || odometerKm < 0)
    throw new Error("Device odometer is invalid.");
  if (
    engineHours !== undefined &&
    (!Number.isFinite(engineHours) || engineHours < 0)
  )
    throw new Error("Device engine hours are invalid.");
  return {
    vehicleId: device.vehicleId,
    recordedAt: timestamp.toISOString(),
    odometerKm: odometerKm + device.odometerOffsetKm,
    engineHours:
      engineHours === undefined
        ? undefined
        : engineHours + device.engineHoursOffset,
    source: "telematics",
    sourceReference: `${device.provider}:${device.serialNumber}:${timestamp.toISOString()}`,
    confidence: "verified",
  };
}

export function deviceHealth(
  devices: TelematicsDevice[],
  now = new Date(),
  staleHours = 24,
) {
  return devices.map((device) => {
    if (device.status !== "active")
      return { device, state: device.status, ageHours: undefined };
    if (!device.lastSeenAt)
      return { device, state: "never-seen", ageHours: undefined };
    const ageHours =
      (now.getTime() - new Date(device.lastSeenAt).getTime()) / 3_600_000;
    return {
      device,
      state: ageHours > staleHours ? "stale" : "healthy",
      ageHours,
    };
  });
}
