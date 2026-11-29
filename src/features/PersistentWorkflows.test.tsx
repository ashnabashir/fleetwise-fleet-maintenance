import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { FleetProvider } from "../data/FleetContext";
import { OperationsProvider } from "../data/OperationsContext";
import {
  AssetLifecyclePage,
  NotificationsPage,
  ReservationsPage,
  TelematicsImportPage,
} from "./PersistentWorkflows";

const wrapper = ({ children }: { children: ReactNode }) => (
  <FleetProvider>
    <OperationsProvider>{children}</OperationsProvider>
  </FleetProvider>
);

const renderPage = (page: ReactNode) => render(page, { wrapper });

beforeEach(() => {
  window.localStorage.clear();
});

describe("asset lifecycle workflow", () => {
  it("selects vehicles and shows financial lifecycle metrics", async () => {
    const user = userEvent.setup();
    renderPage(<AssetLifecyclePage />);
    expect(screen.getByText("Asset portfolio")).toBeInTheDocument();
    expect(screen.getByText("Estimated book value")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /VAN-102/ }));
    expect(
      screen.getByRole("heading", { name: /VAN-102/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Lifecycle history")).toBeInTheDocument();
  });

  it("validates required acquisition identity and cost", async () => {
    const user = userEvent.setup();
    renderPage(<AssetLifecyclePage />);
    await user.click(screen.getByRole("button", { name: "Acquire vehicle" }));
    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Create asset" }),
    );
    expect(
      within(dialog).getByText("Unit number is required."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("VIN must contain 17 valid characters."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Acquisition cost must be positive."),
    ).toBeInTheDocument();
  });

  it("creates a vehicle and initial lifecycle event atomically", async () => {
    const user = userEvent.setup();
    renderPage(<AssetLifecyclePage />);
    await user.click(screen.getByRole("button", { name: "Acquire vehicle" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Unit number"), {
      target: { value: "CAR-400" },
    });
    fireEvent.change(within(dialog).getByLabelText(/VIN/), {
      target: { value: "1HGCM82633A004400" },
    });
    fireEvent.change(within(dialog).getByLabelText("Make"), {
      target: { value: "Example" },
    });
    fireEvent.change(within(dialog).getByLabelText("Model"), {
      target: { value: "Courier" },
    });
    fireEvent.change(within(dialog).getByLabelText("License plate"), {
      target: { value: "FLE-400" },
    });
    fireEvent.change(within(dialog).getByLabelText("Acquisition cost"), {
      target: { value: "42000" },
    });
    await user.click(
      within(dialog).getByRole("button", { name: "Create asset" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByText("CAR-400").length).toBeGreaterThan(0);
    expect(
      screen.getByText("Vehicle acquisition and commissioning"),
    ).toBeInTheDocument();
  }, 15000);

  it("requires a disposal reason", async () => {
    const user = userEvent.setup();
    renderPage(<AssetLifecyclePage />);
    await user.click(screen.getByRole("button", { name: "Propose disposal" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Sale proceeds"), "10000");
    await user.click(
      within(dialog).getByRole("button", { name: "Retire asset" }),
    );
    expect(
      within(dialog).getByText("Disposal reason is required."),
    ).toBeInTheDocument();
  });
});

describe("pool reservation workflow", () => {
  it("shows an honest empty state and opens reservation form", async () => {
    const user = userEvent.setup();
    renderPage(<ReservationsPage />);
    expect(screen.getByText("No reservations yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New reservation" }));
    expect(
      screen.getByRole("dialog", { name: "Reserve a pool vehicle" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Driver")).toBeInTheDocument();
    expect(screen.getByLabelText("Vehicle")).toBeInTheDocument();
  });

  it("rejects a reservation without a driver", async () => {
    const user = userEvent.setup();
    renderPage(<ReservationsPage />);
    await user.click(screen.getByRole("button", { name: "New reservation" }));
    await user.click(
      screen.getByRole("button", { name: "Confirm reservation" }),
    );
    expect(screen.getByText("Driver is required.")).toBeInTheDocument();
  });

  it("creates a valid reservation using eligible defaults", async () => {
    const user = userEvent.setup();
    renderPage(<ReservationsPage />);
    await user.click(screen.getByRole("button", { name: "New reservation" }));
    await user.selectOptions(screen.getByLabelText("Driver"), "driver-a");
    const vehicleSelect = screen.getByLabelText("Vehicle") as HTMLSelectElement;
    const vehicleId = [...vehicleSelect.options].find(
      (option) => option.value,
    )?.value;
    expect(vehicleId).toBeTruthy();
    await user.selectOptions(vehicleSelect, vehicleId!);
    const start = new Date(Date.now() + 86_400_000);
    const end = new Date(start.getTime() + 3_600_000);
    fireEvent.change(screen.getByLabelText("Start"), {
      target: { value: start.toISOString().slice(0, 16) },
    });
    fireEvent.change(screen.getByLabelText("End"), {
      target: { value: end.toISOString().slice(0, 16) },
    });
    await user.type(screen.getByLabelText("Purpose"), "Customer visit");
    await user.click(
      screen.getByRole("button", { name: "Confirm reservation" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Customer visit")).toBeInTheDocument();
    expect(screen.getAllByText("confirmed").length).toBeGreaterThan(0);
  });
});

describe("meter import workflow", () => {
  it("loads example data and confirms mapping", async () => {
    const user = userEvent.setup();
    renderPage(<TelematicsImportPage />);
    await user.click(
      screen.getByRole("button", { name: "Load a one-row example" }),
    );
    expect(screen.getByText(/example-meters.csv/)).toBeInTheDocument();
    expect(screen.getByText("unitNumber *")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Validate rows/ })).toBeEnabled();
  });

  it("validates and commits an accepted meter reading", async () => {
    const user = userEvent.setup();
    renderPage(<TelematicsImportPage />);
    await user.click(
      screen.getByRole("button", { name: "Load a one-row example" }),
    );
    await user.click(screen.getByRole("button", { name: /Validate rows/ }));
    expect(screen.getByText("Accepted")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Commit 1 readings/ }));
    expect(screen.getByText("1 readings committed")).toBeInTheDocument();
    expect(screen.getByText(/retained for audit/)).toBeInTheDocument();
  });

  it("imports a user-provided CSV file locally", async () => {
    const user = userEvent.setup();
    renderPage(<TelematicsImportPage />);
    const csv =
      "unitNumber,recordedAt,odometer,engineHours,source,reference\nVAN-101,2026-11-29T10:00:00Z,49000,1800,import,file-1";
    const file = new File([csv], "meters.csv", { type: "text/csv" });
    const input =
      screen.getByLabelText("Choose CSV").querySelector("input") ??
      screen.getByText("Choose CSV").parentElement?.querySelector("input");
    expect(input).toBeTruthy();
    await user.upload(input as HTMLInputElement, file);
    expect(await screen.findByText(/meters.csv/)).toBeInTheDocument();
    expect(screen.getByText("VAN-101")).toBeInTheDocument();
  });
});

describe("notification workflow", () => {
  it("creates a rule and sends a local test notification", async () => {
    const user = userEvent.setup();
    renderPage(<NotificationsPage />);
    await user.click(screen.getByRole("button", { name: "New rule" }));
    await user.type(screen.getByLabelText("Rule name"), "Critical defects");
    await user.selectOptions(
      screen.getByLabelText("Trigger event"),
      "defect-escalated",
    );
    await user.click(screen.getByRole("button", { name: "Save rule" }));
    await user.click(screen.getByRole("button", { name: "Rules & delivery" }));
    expect(screen.getByText("Critical defects")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(screen.getByText("Test: Critical defects")).toBeInTheDocument();
  });

  it("marks a test notification read and dismisses it", async () => {
    const user = userEvent.setup();
    renderPage(<NotificationsPage />);
    await user.click(screen.getByRole("button", { name: "New rule" }));
    await user.type(screen.getByLabelText("Rule name"), "Service warning");
    await user.click(screen.getByRole("button", { name: "Save rule" }));
    await user.click(screen.getByRole("button", { name: "Rules & delivery" }));
    await user.click(screen.getByRole("button", { name: "Test" }));
    expect(screen.getByText("Test: Service warning")).toBeInTheDocument();
    await user.click(screen.getByTitle("Mark read"));
    expect(screen.queryByTitle("Mark read")).not.toBeInTheDocument();
    await user.click(screen.getByTitle("Dismiss"));
    expect(screen.getByText("Inbox is clear")).toBeInTheDocument();
  });

  it("deletes notification rules", async () => {
    const user = userEvent.setup();
    renderPage(<NotificationsPage />);
    await user.click(screen.getByRole("button", { name: "New rule" }));
    await user.type(screen.getByLabelText("Rule name"), "Stock alerts");
    await user.selectOptions(
      screen.getByLabelText("Trigger event"),
      "stock-low",
    );
    await user.click(screen.getByRole("button", { name: "Save rule" }));
    await user.click(screen.getByRole("button", { name: "Rules & delivery" }));
    expect(screen.getByText("Stock alerts")).toBeInTheDocument();
    await user.click(screen.getByTitle("Delete rule"));
    expect(screen.queryByText("Stock alerts")).not.toBeInTheDocument();
    expect(screen.getByText("No notification rules")).toBeInTheDocument();
  });
});

describe("modal accessibility", () => {
  it("labels acquisition and rule dialogs", async () => {
    const user = userEvent.setup();
    renderPage(<AssetLifecyclePage />);
    await user.click(screen.getByRole("button", { name: "Acquire vehicle" }));
    expect(
      screen.getByRole("dialog", { name: "Acquire a fleet vehicle" }),
    ).toHaveAttribute("aria-modal", "true");
  });

  it("closes dialogs from the labeled close button", async () => {
    const user = userEvent.setup();
    renderPage(<NotificationsPage />);
    await user.click(screen.getByRole("button", { name: "New rule" }));
    await user.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("announces form validation errors", async () => {
    const user = userEvent.setup();
    renderPage(<AssetLifecyclePage />);
    await user.click(screen.getByRole("button", { name: "Acquire vehicle" }));
    await user.click(screen.getByRole("button", { name: "Create asset" }));
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
  });
});
