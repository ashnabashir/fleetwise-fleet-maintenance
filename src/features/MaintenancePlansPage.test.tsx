import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { FleetProvider } from "../data/FleetContext";
import {
  OperationsProvider,
  useOperations,
} from "../data/OperationsContext";
import { createSeedState } from "../data/seed";
import type { MaintenancePlan } from "../services/maintenancePlanning";
import { MaintenancePlansPage } from "./MaintenancePlansPage";

const fleet = createSeedState();
const vehicle = fleet.vehicles[0];
const plan: MaintenancePlan = {
  id: "oil-service",
  name: "Oil and filter service",
  description: "Replace engine oil and inspect filter.",
  vehicleIds: [vehicle.id],
  triggerMode: "any",
  intervalKm: 10000,
  warningKm: 1500,
  estimatedLaborHours: 1.5,
  estimatedPartsCost: 125,
  priority: "medium",
  active: true,
  checklist: ["Drain and replace oil", "Inspect filter"],
};

function SeedPlan({
  seed,
}: {
  seed: {
    plan: MaintenancePlan;
    completion?: {
      id: string;
      planId: string;
      vehicleId: string;
      completedAt: string;
      odometerKm: number;
    };
  };
}) {
  const { upsert } = useOperations();
  useEffect(() => {
    upsert("maintenancePlans", seed.plan);
    if (seed.completion)
      upsert("maintenanceCompletions", seed.completion);
  }, [seed, upsert]);
  return null;
}

function createWrapper(seed?: Parameters<typeof SeedPlan>[0]["seed"]) {
  return ({ children }: { children: ReactNode }) => (
    <FleetProvider>
      <OperationsProvider>
        {seed && <SeedPlan seed={seed} />}
        {children}
      </OperationsProvider>
    </FleetProvider>
  );
}

const renderPage = (seed?: Parameters<typeof SeedPlan>[0]["seed"]) =>
  render(<MaintenancePlansPage />, { wrapper: createWrapper(seed) });

beforeEach(() => {
  window.localStorage.clear();
});

describe("preventive maintenance plan management", () => {
  it("explains the empty state and opens a plan editor", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(
      screen.getByRole("heading", { name: "Maintenance plans" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No active maintenance plans yet"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /New plan/ }));
    expect(
      screen.getByRole("dialog", { name: "Create maintenance plan" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Every kilometers")).toBeInTheDocument();
    expect(screen.getByLabelText("Every engine hours")).toBeInTheDocument();
  });

  it("reports all required inputs instead of saving an incomplete policy", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /New plan/ }));
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    const errors = screen.getByRole("alert");
    expect(within(errors).getByText("Plan name is required.")).toBeInTheDocument();
    expect(
      within(errors).getByText("At least one vehicle is required."),
    ).toBeInTheDocument();
    expect(
      within(errors).getByText("At least one interval is required."),
    ).toBeInTheDocument();
    expect(
      within(errors).getByText("Plan checklist must contain at least one task."),
    ).toBeInTheDocument();
  });

  it("creates a plan with multiple meter triggers and selected vehicles", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /New plan/ }));
    await user.type(screen.getByLabelText("Plan name"), "Winter service");
    await user.type(
      screen.getByLabelText("Description"),
      "Prepare the unit for cold weather.",
    );
    fireEvent.change(screen.getByLabelText("Every kilometers"), {
      target: { value: "12000" },
    });
    fireEvent.change(screen.getByLabelText("Every engine hours"), {
      target: { value: "600" },
    });
    await user.click(screen.getByRole("checkbox", { name: /VAN-101/ }));
    await user.click(screen.getByRole("checkbox", { name: /VAN-102/ }));
    await user.type(
      screen.getByRole("textbox", { name: /Technician checklist/ }),
      "Check coolant{enter}Inspect battery",
    );
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByText("Winter service").length).toBeGreaterThan(0);
    expect(screen.getByText("Winter service created.")).toBeInTheDocument();
    expect(screen.getAllByText("VAN-101").length).toBeGreaterThan(0);
    expect(screen.getAllByText("VAN-102").length).toBeGreaterThan(0);
  });

  it("edits a policy and preserves its paused state", async () => {
    const user = userEvent.setup();
    renderPage({ plan: { ...plan, active: false } });
    await user.click(screen.getByRole("button", { name: /Paused \(1\)/ }));
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(
      screen.getByRole("dialog", { name: "Edit maintenance plan" }),
    ).toBeInTheDocument();
    const name = screen.getByLabelText("Plan name");
    await user.clear(name);
    await user.type(name, "Revised oil service");
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    expect(screen.getByText("Paused plans")).toBeInTheDocument();
    expect(screen.getByText("Revised oil service")).toBeInTheDocument();
    expect(screen.queryByText("Revised oil service", { selector: "strong" }))
      .toBeInTheDocument();
  });

  it("filters forecasts by status and searches vehicle and plan names", async () => {
    const user = userEvent.setup();
    renderPage({ plan });
    expect(screen.getByText("Oil and filter service")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Overdue" }));
    expect(
      screen.getByText("No forecasts match these filters"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.type(screen.getByRole("textbox", { name: "Search forecasts" }), "VAN-101");
    expect(screen.getByText("Oil and filter service")).toBeInTheDocument();
    await user.clear(screen.getByRole("textbox", { name: "Search forecasts" }));
    await user.type(screen.getByRole("textbox", { name: "Search forecasts" }), "not-a-vehicle");
    expect(
      screen.getByText("No forecasts match these filters"),
    ).toBeInTheDocument();
  });

  it("pauses a plan and allows it to be reactivated", async () => {
    const user = userEvent.setup();
    renderPage({ plan });
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.queryByText("Oil and filter service")).not.toBeInTheDocument();
    expect(screen.getByText("Oil and filter service paused.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Paused \(1\)/ }));
    await user.click(screen.getByRole("button", { name: "Reactivate" }));
    expect(screen.getByText("Oil and filter service")).toBeInTheDocument();
    expect(
      screen.getByText("Oil and filter service activated."),
    ).toBeInTheDocument();
  });

  it("bundles due work into a draft work order for the assigned vehicle", async () => {
    const user = userEvent.setup();
    renderPage({
      plan,
      completion: {
        id: "old-oil-service",
        planId: plan.id,
        vehicleId: vehicle.id,
        completedAt: "2020-01-01T00:00:00Z",
        odometerKm: 1000,
      },
    });
    expect(screen.getAllByText("Overdue").length).toBeGreaterThan(0);
    await user.click(
      screen.getByRole("button", { name: /Create due work orders/ }),
    );
    expect(screen.getByText(/1 bundled work order created/)).toBeInTheDocument();
    expect(screen.getByText(/^WO-/)).toBeInTheDocument();
  });

  it("records the linked completed work order as plan history", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      "fleetwise.state.v1",
      JSON.stringify({
        ...fleet,
        workOrders: [
          {
            ...fleet.workOrders[0],
            id: "completed-service",
            number: "WO-1999",
            vehicleId: vehicle.id,
            status: "completed",
            completedAt: "2020-01-01T00:00:00Z",
            odometerKm: 1000,
            scheduleIds: [plan.id],
          },
          ...fleet.workOrders.slice(1),
        ],
      }),
    );
    renderPage({
      plan,
      completion: {
        id: "old-oil-service",
        planId: plan.id,
        vehicleId: vehicle.id,
        completedAt: "2020-01-01T00:00:00Z",
        odometerKm: 1000,
      },
    });
    await user.click(
      screen.getByRole("button", { name: /Record completion/ }),
    );
    expect(
      screen.getByText("Completion recorded for Oil and filter service."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Create due work orders/ }),
    ).toBeEnabled();
  });
});
