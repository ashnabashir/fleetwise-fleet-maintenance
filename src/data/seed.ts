import type {
  FleetState,
  FuelLog,
  ServiceSchedule,
  Vehicle,
} from "../domain/types";

const now = new Date();
const date = (daysAgo: number) => {
  const value = new Date(now);
  value.setDate(value.getDate() - daysAgo);
  return value.toISOString();
};

export const vehicles: Vehicle[] = [
  {
    id: "veh-101",
    unitNumber: "VAN-101",
    vin: "1FTBR1C80PKA00101",
    year: 2023,
    make: "Ford",
    model: "Transit 250",
    type: "van",
    licensePlate: "FLE-101",
    status: "active",
    odometerKm: 48240,
    engineHours: 1780,
    acquisitionDate: "2023-02-14T00:00:00.000Z",
    acquisitionCost: 51800,
    assignedDriver: "Driver A",
    department: "Metro Delivery",
    fuelType: "gasoline",
    tankCapacityL: 95,
    notes: "Primary downtown route vehicle.",
    createdAt: date(800),
    updatedAt: date(1),
  },
  {
    id: "veh-102",
    unitNumber: "VAN-102",
    vin: "2C4JRGAG5PR500102",
    year: 2023,
    make: "Ram",
    model: "ProMaster 2500",
    type: "van",
    licensePlate: "FLE-102",
    status: "in-service",
    odometerKm: 63610,
    engineHours: 2310,
    acquisitionDate: "2023-01-20T00:00:00.000Z",
    acquisitionCost: 49700,
    assignedDriver: "Driver B",
    department: "Regional Delivery",
    fuelType: "gasoline",
    tankCapacityL: 90,
    createdAt: date(820),
    updatedAt: date(0),
  },
  {
    id: "veh-201",
    unitNumber: "TRK-201",
    vin: "1HTMMMML8PH200201",
    year: 2022,
    make: "International",
    model: "MV607",
    type: "truck",
    licensePlate: "FLE-201",
    status: "active",
    odometerKm: 118450,
    engineHours: 3940,
    acquisitionDate: "2022-05-04T00:00:00.000Z",
    acquisitionCost: 124500,
    assignedDriver: "Driver C",
    department: "Freight",
    fuelType: "diesel",
    tankCapacityL: 190,
    createdAt: date(1000),
    updatedAt: date(3),
  },
  {
    id: "veh-202",
    unitNumber: "TRK-202",
    vin: "3ALACWFC6ND200202",
    year: 2022,
    make: "Freightliner",
    model: "M2 106",
    type: "truck",
    licensePlate: "FLE-202",
    status: "out-of-service",
    odometerKm: 141920,
    engineHours: 4722,
    acquisitionDate: "2022-03-11T00:00:00.000Z",
    acquisitionCost: 131900,
    assignedDriver: "Driver D",
    department: "Freight",
    fuelType: "diesel",
    tankCapacityL: 227,
    notes: "Held pending brake defect repair.",
    createdAt: date(1050),
    updatedAt: date(1),
  },
  {
    id: "veh-301",
    unitNumber: "CAR-301",
    vin: "JTDKAMFP8N3000301",
    year: 2022,
    make: "Toyota",
    model: "Prius Prime",
    type: "car",
    licensePlate: "FLE-301",
    status: "active",
    odometerKm: 35210,
    engineHours: 990,
    acquisitionDate: "2022-08-18T00:00:00.000Z",
    acquisitionCost: 34900,
    assignedDriver: "Pool Vehicle",
    department: "Operations",
    fuelType: "hybrid",
    tankCapacityL: 43,
    createdAt: date(900),
    updatedAt: date(5),
  },
];

const schedules: ServiceSchedule[] = vehicles.flatMap((vehicle, index) => [
  {
    id: `sch-oil-${vehicle.id}`,
    vehicleId: vehicle.id,
    name:
      vehicle.fuelType === "diesel"
        ? "Diesel oil & filter"
        : "Engine oil & filter",
    description:
      "Replace engine oil and filter; inspect for leaks and record condition.",
    basis: "both",
    intervalKm: vehicle.fuelType === "diesel" ? 12000 : 10000,
    intervalDays: 180,
    warningKm: 1500,
    warningDays: 21,
    lastServiceDate: date(130 + index * 18),
    lastServiceOdometerKm: vehicle.odometerKm - (7800 + index * 1200),
    estimatedCost: vehicle.type === "truck" ? 410 : 165,
    category: "preventive",
    active: true,
  },
  {
    id: `sch-safety-${vehicle.id}`,
    vehicleId: vehicle.id,
    name: "Annual safety inspection",
    description:
      "Complete jurisdictional safety inspection and retain inspection evidence.",
    basis: "time",
    intervalDays: 365,
    warningKm: 0,
    warningDays: 45,
    lastServiceDate: date(300 + index * 22),
    estimatedCost: vehicle.type === "truck" ? 350 : 180,
    category: "regulatory",
    active: true,
  },
  {
    id: `sch-tire-${vehicle.id}`,
    vehicleId: vehicle.id,
    name: "Tire rotation & inspection",
    description:
      "Rotate tires where applicable; measure tread depth and pressure.",
    basis: "distance",
    intervalKm: 12000,
    warningKm: 1800,
    warningDays: 0,
    lastServiceOdometerKm: vehicle.odometerKm - (6000 + index * 1700),
    estimatedCost: vehicle.type === "truck" ? 290 : 95,
    category: "preventive",
    active: true,
  },
]);

const fuelLogs: FuelLog[] = vehicles
  .filter((vehicle) => vehicle.fuelType !== "electric")
  .flatMap((vehicle, vehicleIndex) =>
    Array.from({ length: 8 }, (_, index) => {
      const litersPer100 =
        vehicle.type === "truck"
          ? 27 + vehicleIndex
          : vehicle.fuelType === "hybrid"
            ? 5.1
            : 13.2;
      const distance = vehicle.type === "truck" ? 630 : 480;
      const liters = Number(
        (
          ((distance * litersPer100) / 100) *
          (index === 1 && vehicle.id === "veh-101"
            ? 1.45
            : 1 + ((index % 3) - 1) * 0.025)
        ).toFixed(2),
      );
      return {
        id: `fuel-${vehicle.id}-${index}`,
        vehicleId: vehicle.id,
        fueledAt: date(index * 9 + vehicleIndex * 2),
        odometerKm: vehicle.odometerKm - index * distance,
        liters,
        totalCost: Number(
          (liters * (vehicle.fuelType === "diesel" ? 1.72 : 1.56)).toFixed(2),
        ),
        station: index % 2 ? "Northside Fuel" : "Central Fleet Stop",
        fuelType: vehicle.fuelType,
        fullTank: true,
        driver: vehicle.assignedDriver ?? "Unassigned",
        notes:
          index === 1 && vehicle.id === "veh-101"
            ? "Unusually high volume; review receipt and route activity."
            : undefined,
      };
    }),
  );

export const createSeedState = (): FleetState => ({
  schemaVersion: 1,
  vehicles,
  schedules,
  inspections: [
    {
      id: "insp-401",
      vehicleId: "veh-202",
      performedAt: date(2),
      odometerKm: 141920,
      inspector: "Technician A",
      type: "safety",
      result: "failed",
      items: [
        {
          id: "item-1",
          label: "Service brakes",
          category: "Brakes",
          result: "fail",
          note: "Rear axle imbalance exceeds tolerance.",
        },
        {
          id: "item-2",
          label: "Steering response",
          category: "Steering",
          result: "pass",
        },
        {
          id: "item-3",
          label: "Exterior lamps",
          category: "Electrical",
          result: "pass",
        },
        {
          id: "item-4",
          label: "Tires and wheels",
          category: "Tires",
          result: "pass",
        },
      ],
      notes: "Vehicle removed from service immediately.",
      createdAt: date(2),
    },
    {
      id: "insp-402",
      vehicleId: "veh-101",
      performedAt: date(1),
      odometerKm: 48240,
      inspector: "Driver A",
      type: "pre-trip",
      result: "passed-with-defects",
      items: [
        {
          id: "item-5",
          label: "Windshield and mirrors",
          category: "Visibility",
          result: "pass",
        },
        {
          id: "item-6",
          label: "Exterior lamps",
          category: "Electrical",
          result: "fail",
          note: "Right marker lamp intermittent.",
        },
        {
          id: "item-7",
          label: "Fluid leaks",
          category: "Engine",
          result: "pass",
        },
      ],
      createdAt: date(1),
    },
  ],
  defects: [
    {
      id: "def-501",
      vehicleId: "veh-202",
      inspectionId: "insp-401",
      title: "Rear brake imbalance",
      description:
        "Brake force imbalance measured above safe operating tolerance.",
      priority: "critical",
      status: "linked",
      reportedAt: date(2),
      reportedBy: "Technician A",
      workOrderId: "wo-601",
      safetyRelated: true,
    },
    {
      id: "def-502",
      vehicleId: "veh-101",
      inspectionId: "insp-402",
      title: "Intermittent marker lamp",
      description:
        "Right front marker lamp flickers over uneven road surfaces.",
      priority: "medium",
      status: "open",
      reportedAt: date(1),
      reportedBy: "Driver A",
      safetyRelated: false,
    },
    {
      id: "def-503",
      vehicleId: "veh-102",
      title: "Sliding door difficult to close",
      description:
        "Cargo sliding door requires excess force near full closure.",
      priority: "low",
      status: "deferred",
      reportedAt: date(12),
      reportedBy: "Driver B",
      safetyRelated: false,
    },
  ],
  workOrders: [
    {
      id: "wo-601",
      number: "WO-1061",
      vehicleId: "veh-202",
      title: "Diagnose and repair rear brakes",
      description:
        "Inspect full rear brake system, correct imbalance, and complete post-repair road test.",
      priority: "critical",
      status: "in-progress",
      openedAt: date(2),
      scheduledFor: date(0),
      odometerKm: 141920,
      vendorId: "vendor-701",
      defectIds: ["def-501"],
      scheduleIds: [],
      parts: [
        {
          id: "part-1",
          sku: "BRK-KIT-M2-R",
          description: "Rear brake hardware kit",
          quantity: 1,
          unitCost: 286,
        },
        {
          id: "part-2",
          sku: "FLUID-DOT4",
          description: "DOT 4 brake fluid, 1 L",
          quantity: 2,
          unitCost: 18.5,
        },
      ],
      labor: [
        {
          id: "labor-1",
          technician: "Vendor technician",
          hours: 3.5,
          hourlyRate: 145,
          description: "Diagnosis and repair estimate",
        },
      ],
      taxRate: 0.08,
      discount: 0,
      notes:
        "Do not return vehicle to service until verification inspection passes.",
    },
    {
      id: "wo-602",
      number: "WO-1060",
      vehicleId: "veh-102",
      title: "Scheduled engine service",
      description: "Oil and filter change with standard multipoint inspection.",
      priority: "medium",
      status: "scheduled",
      openedAt: date(5),
      scheduledFor: date(-2),
      odometerKm: 63610,
      defectIds: [],
      scheduleIds: ["sch-oil-veh-102"],
      parts: [
        {
          id: "part-3",
          sku: "OIL-SYN-5W20",
          description: "Synthetic engine oil",
          quantity: 6,
          unitCost: 11.25,
        },
      ],
      labor: [
        {
          id: "labor-2",
          technician: "Technician B",
          hours: 1.2,
          hourlyRate: 92,
          description: "Scheduled service",
        },
      ],
      taxRate: 0.08,
      discount: 15,
    },
    {
      id: "wo-599",
      number: "WO-1059",
      vehicleId: "veh-301",
      title: "Replace cabin air filter",
      description:
        "Replace restricted cabin filter and confirm blower performance.",
      priority: "low",
      status: "completed",
      openedAt: date(24),
      completedAt: date(20),
      odometerKm: 34780,
      vendorId: "vendor-702",
      defectIds: [],
      scheduleIds: [],
      parts: [
        {
          id: "part-4",
          sku: "CAF-P301",
          description: "Cabin air filter",
          quantity: 1,
          unitCost: 28,
        },
      ],
      labor: [
        {
          id: "labor-3",
          technician: "Technician C",
          hours: 0.4,
          hourlyRate: 88,
          description: "Filter replacement",
        },
      ],
      taxRate: 0.08,
      discount: 0,
    },
  ],
  fuelLogs,
  vendors: [
    {
      id: "vendor-701",
      name: "Harbor Commercial Service",
      serviceTypes: ["Heavy truck", "Brakes", "Annual inspections"],
      phone: "+1 555 010 2201",
      email: "harbor-service@example.invalid",
      address: "100 Industrial Way, Example City",
      active: true,
      rating: 4.7,
      paymentTerms: "Net 30",
      notes: "Preferred heavy-vehicle vendor.",
    },
    {
      id: "vendor-702",
      name: "Maple Fleet Care",
      serviceTypes: ["Light duty", "Tires", "Preventive maintenance"],
      phone: "+1 555 010 2202",
      email: "maple-desk@example.invalid",
      address: "22 Service Road, Example City",
      active: true,
      rating: 4.4,
      paymentTerms: "Net 15",
    },
  ],
  reminders: [
    {
      id: "rem-801",
      title: "Renew TRK-201 registration",
      dueDate: date(-18),
      vehicleId: "veh-201",
      kind: "registration",
      priority: "high",
      completed: false,
    },
    {
      id: "rem-802",
      title: "Review fleet insurance schedule",
      dueDate: date(-35),
      kind: "insurance",
      priority: "medium",
      completed: false,
    },
    {
      id: "rem-803",
      title: "Confirm winter tire inventory",
      dueDate: date(-60),
      kind: "custom",
      priority: "low",
      completed: false,
    },
  ],
  audit: [
    {
      id: "audit-901",
      occurredAt: date(1),
      actor: "Fleet Manager",
      action: "create",
      entityType: "defect",
      entityId: "def-502",
      summary: "Created defect “Intermittent marker lamp”.",
    },
    {
      id: "audit-902",
      occurredAt: date(2),
      actor: "Fleet Manager",
      action: "status-change",
      entityType: "vehicle",
      entityId: "veh-202",
      summary: "Changed vehicle status from active to out-of-service.",
    },
    {
      id: "audit-903",
      occurredAt: date(2),
      actor: "Fleet Manager",
      action: "create",
      entityType: "work-order",
      entityId: "wo-601",
      summary: "Created critical work order WO-1061.",
    },
  ],
  settings: {
    organizationName: "Northstar Local Logistics",
    distanceUnit: "km",
    currency: "USD",
    dateFormat: "MMM d, yyyy",
    fuelEfficiencyUnit: "L/100km",
    defaultLaborRate: 95,
    dueSoonDays: 30,
    dueSoonKm: 2000,
    anomalyThresholdPercent: 25,
    theme: "light",
  },
});
