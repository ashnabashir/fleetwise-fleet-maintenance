export type Id = string;
export type ISODate = string;
export type VehicleStatus =
  "active" | "in-service" | "out-of-service" | "retired";
export type Priority = "low" | "medium" | "high" | "critical";
export type WorkOrderStatus =
  | "draft"
  | "scheduled"
  | "in-progress"
  | "waiting-parts"
  | "completed"
  | "cancelled";
export type DefectStatus = "open" | "deferred" | "linked" | "resolved";
export type ScheduleBasis = "distance" | "time" | "both";

export interface Vehicle {
  id: Id;
  unitNumber: string;
  vin: string;
  year: number;
  make: string;
  model: string;
  type: "van" | "truck" | "car" | "specialty";
  licensePlate: string;
  status: VehicleStatus;
  odometerKm: number;
  engineHours: number;
  acquisitionDate: ISODate;
  acquisitionCost: number;
  assignedDriver?: string;
  department: string;
  fuelType: "gasoline" | "diesel" | "hybrid" | "electric";
  tankCapacityL: number;
  notes?: string;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface ServiceSchedule {
  id: Id;
  vehicleId: Id;
  name: string;
  description: string;
  basis: ScheduleBasis;
  intervalKm?: number;
  intervalDays?: number;
  warningKm: number;
  warningDays: number;
  lastServiceDate?: ISODate;
  lastServiceOdometerKm?: number;
  estimatedCost: number;
  category: "preventive" | "regulatory" | "seasonal";
  active: boolean;
}

export interface InspectionItem {
  id: Id;
  label: string;
  category: string;
  result: "pass" | "fail" | "not-applicable";
  note?: string;
}

export interface Inspection {
  id: Id;
  vehicleId: Id;
  performedAt: ISODate;
  odometerKm: number;
  inspector: string;
  type: "pre-trip" | "post-trip" | "annual" | "safety";
  result: "passed" | "passed-with-defects" | "failed";
  items: InspectionItem[];
  notes?: string;
  createdAt: ISODate;
}

export interface Defect {
  id: Id;
  vehicleId: Id;
  inspectionId?: Id;
  title: string;
  description: string;
  priority: Priority;
  status: DefectStatus;
  reportedAt: ISODate;
  reportedBy: string;
  workOrderId?: Id;
  resolvedAt?: ISODate;
  resolution?: string;
  safetyRelated: boolean;
}

export interface PartLine {
  id: Id;
  sku: string;
  description: string;
  quantity: number;
  unitCost: number;
}

export interface LaborLine {
  id: Id;
  technician: string;
  hours: number;
  hourlyRate: number;
  description: string;
}

export interface WorkOrder {
  id: Id;
  number: string;
  vehicleId: Id;
  title: string;
  description: string;
  priority: Priority;
  status: WorkOrderStatus;
  openedAt: ISODate;
  scheduledFor?: ISODate;
  completedAt?: ISODate;
  odometerKm: number;
  vendorId?: Id;
  defectIds: Id[];
  scheduleIds: Id[];
  parts: PartLine[];
  labor: LaborLine[];
  taxRate: number;
  discount: number;
  notes?: string;
}

export interface FuelLog {
  id: Id;
  vehicleId: Id;
  fueledAt: ISODate;
  odometerKm: number;
  liters: number;
  totalCost: number;
  station: string;
  fuelType: Vehicle["fuelType"];
  fullTank: boolean;
  driver: string;
  notes?: string;
}

export interface Vendor {
  id: Id;
  name: string;
  serviceTypes: string[];
  phone: string;
  email: string;
  address: string;
  active: boolean;
  rating: number;
  paymentTerms: string;
  notes?: string;
}

export interface Reminder {
  id: Id;
  title: string;
  dueDate: ISODate;
  vehicleId?: Id;
  kind: "service" | "registration" | "insurance" | "inspection" | "custom";
  priority: Priority;
  completed: boolean;
  notes?: string;
}

export interface AuditEvent {
  id: Id;
  occurredAt: ISODate;
  actor: string;
  action:
    "create" | "update" | "delete" | "status-change" | "import" | "export";
  entityType: string;
  entityId: Id;
  summary: string;
}

export interface AppSettings {
  organizationName: string;
  distanceUnit: "km" | "mi";
  currency: "USD" | "CAD" | "EUR" | "GBP";
  dateFormat: "MMM d, yyyy" | "yyyy-MM-dd" | "dd/MM/yyyy";
  fuelEfficiencyUnit: "L/100km" | "km/L";
  defaultLaborRate: number;
  dueSoonDays: number;
  dueSoonKm: number;
  anomalyThresholdPercent: number;
  theme: "light" | "dark" | "system";
}

export interface FleetState {
  schemaVersion: number;
  vehicles: Vehicle[];
  schedules: ServiceSchedule[];
  inspections: Inspection[];
  defects: Defect[];
  workOrders: WorkOrder[];
  fuelLogs: FuelLog[];
  vendors: Vendor[];
  reminders: Reminder[];
  audit: AuditEvent[];
  settings: AppSettings;
}

export interface ServiceForecast {
  schedule: ServiceSchedule;
  vehicle: Vehicle;
  dueDate?: ISODate;
  dueOdometerKm?: number;
  daysRemaining?: number;
  kmRemaining?: number;
  status: "overdue" | "due-soon" | "scheduled" | "current";
}

export interface FuelEfficiency {
  log: FuelLog;
  previousLog?: FuelLog;
  distanceKm?: number;
  litersPer100Km?: number;
  costPerKm?: number;
  isAnomaly: boolean;
  anomalyReason?: string;
}

export interface DashboardMetrics {
  activeVehicles: number;
  unavailableVehicles: number;
  overdueServices: number;
  openDefects: number;
  criticalDefects: number;
  openWorkOrders: number;
  maintenanceSpend30Days: number;
  fuelSpend30Days: number;
}
