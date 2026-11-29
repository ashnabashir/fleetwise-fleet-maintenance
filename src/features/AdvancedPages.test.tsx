import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { FleetProvider } from "../data/FleetContext";
import {
  AccessPage,
  DataCenterPage,
  MaintenanceControlPage,
  TiresPage,
} from "./AdvancedPages";

const renderPage = (page: React.ReactNode) =>
  render(<FleetProvider>{page}</FleetProvider>);

beforeEach(() => {
  window.localStorage.clear();
});

describe("serialized component operations", () => {
  it("filters tires and switches to battery diagnostics", async () => {
    const user = userEvent.setup();
    renderPage(<TiresPage />);
    await user.type(
      screen.getByPlaceholderText("Serial, brand or vehicle…"),
      "TRK-202",
    );
    expect(screen.getByText("TIR-C20811")).toBeInTheDocument();
    expect(screen.queryByText("TIR-A10422")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Batteries" }));
    expect(screen.getByText("BAT-HDV-1110")).toBeInTheDocument();
    expect(screen.getByText("58%")).toBeInTheDocument();
  });

  it("shows vehicle position and rotation planning", async () => {
    const user = userEvent.setup();
    renderPage(<TiresPage />);
    await user.click(screen.getByRole("tab", { name: "Vehicle positions" }));
    expect(screen.getByText("FL")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Rotations & readings" }));
    expect(screen.getByText(/Drive axle cross/)).toBeInTheDocument();
  });
});

describe("maintenance control", () => {
  it("filters the board and exposes approval review", async () => {
    const user = userEvent.setup();
    renderPage(<MaintenanceControlPage />);
    expect(screen.getByText("Maintenance workflow")).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox"), "critical");
    expect(screen.getByText("WO-1061")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Approval queue" }));
    expect(screen.getAllByRole("button", { name: "Review" }).length).toBe(1);
  });

  it("shows technician planning and estimate variance", async () => {
    const user = userEvent.setup();
    renderPage(<MaintenanceControlPage />);
    await user.click(screen.getByRole("tab", { name: "Technician schedule" }));
    expect(screen.getByText("Technician A")).toBeInTheDocument();
    expect(screen.getAllByText("Recall work")).toHaveLength(2);
    await user.click(screen.getByRole("tab", { name: "Estimate variance" }));
    expect(screen.getByText("Estimate-to-actual variance")).toBeInTheDocument();
  });
});

describe("data center and local access", () => {
  it("navigates imports, reporting, audit and backup", async () => {
    const user = userEvent.setup();
    renderPage(<DataCenterPage />);
    expect(screen.getByText("meters-2026-11-28.csv")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Report builder" }));
    expect(
      screen.getByText("Monthly maintenance by vehicle"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Audit & undo" }));
    expect(screen.getByText("Activity history")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Backup & restore" }));
    expect(screen.getByRole("button", { name: "Export now" })).toBeEnabled();
  });

  it("changes local roles and updates permission checks", async () => {
    const user = userEvent.setup();
    renderPage(<AccessPage />);
    expect(screen.getByText("Role permissions")).toBeInTheDocument();
    const role = screen.getByRole("combobox");
    await user.selectOptions(role, "viewer");
    const checked = screen.getAllByRole("checkbox", { checked: true });
    expect(checked).toHaveLength(2);
    await user.click(screen.getByText("Workshop Technician"));
    expect(role).toHaveValue("technician");
  });
});
