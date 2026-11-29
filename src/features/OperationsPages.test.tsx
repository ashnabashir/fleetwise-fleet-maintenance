import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { FleetProvider } from "../data/FleetContext";
import {
  CompliancePage,
  DriversPage,
  EnergyPage,
  HelpPage,
  InventoryPage,
  ReportsPage,
} from "./OperationsPages";

const renderPage = (page: React.ReactNode) =>
  render(<FleetProvider>{page}</FleetProvider>);

beforeEach(() => {
  window.localStorage.clear();
});

describe("parts and purchasing workflow", () => {
  it("shows stock availability and filters the part register", async () => {
    const user = userEvent.setup();
    renderPage(<InventoryPage />);
    expect(screen.getByText("Parts inventory")).toBeInTheDocument();
    expect(screen.getByText("Engine oil filter")).toBeInTheDocument();
    const search = screen.getByPlaceholderText("Search records…");
    await user.type(search, "brake");
    expect(screen.getByText("Rear brake hardware kit")).toBeInTheDocument();
    expect(screen.queryByText("Engine oil filter")).not.toBeInTheDocument();
  });

  it("moves between stock, purchasing, and movement views", async () => {
    const user = userEvent.setup();
    renderPage(<InventoryPage />);
    await user.click(screen.getByRole("tab", { name: "Purchase orders" }));
    expect(screen.getByText("PO-2408")).toBeInTheDocument();
    expect(screen.getByText(/partially received/i)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Issue & returns" }));
    expect(screen.getByText("No pending returns")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Record movement" }),
    ).toBeEnabled();
  });

  it("exposes actionable inventory metrics", () => {
    renderPage(<InventoryPage />);
    const cards = screen.getAllByRole("article");
    const reorder = cards.find((card) =>
      within(card).queryByText("Reorder alerts"),
    );
    expect(reorder).toBeDefined();
    expect(within(reorder!).getByText("2")).toBeInTheDocument();
  });
});

describe("driver workflow", () => {
  it("filters drivers without hiding credential context", async () => {
    const user = userEvent.setup();
    renderPage(<DriversPage />);
    await user.type(screen.getByPlaceholderText("Search records…"), "Freight");
    expect(screen.getByText("Driver C")).toBeInTheDocument();
    expect(screen.getByText("Driver D")).toBeInTheDocument();
    expect(screen.queryByText("Driver A")).not.toBeInTheDocument();
  });

  it("shows credential, incident, and reservation detail", async () => {
    const user = userEvent.setup();
    renderPage(<DriversPage />);
    await user.click(screen.getByRole("tab", { name: "Licenses & training" }));
    expect(screen.getByText("Credential watchlist")).toBeInTheDocument();
    expect(
      screen.getByText("Commercial license · Class A"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Incidents" }));
    expect(screen.getByText(/Backing damage/)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Pools & reservations" }));
    expect(screen.getByText("Vehicle reservations")).toBeInTheDocument();
    expect(screen.getByText("VAN-101 · Site visit")).toBeInTheDocument();
  });
});

describe("compliance workflow", () => {
  it("surfaces expired operation-blocking records", () => {
    renderPage(<CompliancePage />);
    expect(screen.getByText("Compliance register")).toBeInTheDocument();
    const expiredRow = screen
      .getAllByRole("row")
      .find(
        (row) =>
          within(row).queryByText("TRK-202") &&
          within(row).queryByText("Expired"),
      );
    expect(expiredRow).toBeDefined();
  });

  it("switches between recalls and insurance coverage", async () => {
    const user = userEvent.setup();
    renderPage(<CompliancePage />);
    await user.click(screen.getByRole("tab", { name: "Campaigns & recalls" }));
    expect(screen.getByText(/SAFE-26-114/)).toBeInTheDocument();
    expect(screen.getByText(/action required/i)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Insurance & permits" }));
    expect(screen.getByText("POL-FLT-2026")).toBeInTheDocument();
  });
});

describe("cost and operational reporting", () => {
  it("renders vehicle-level TCO and replacement signals", () => {
    renderPage(<ReportsPage />);
    expect(screen.getByText("Vehicle cost profile")).toBeInTheDocument();
    expect(screen.getByText("VAN-101")).toBeInTheDocument();
    expect(
      screen.getAllByText(/retain|monitor|replace/i).length,
    ).toBeGreaterThan(0);
  });

  it("shows downtime causes and budget availability", async () => {
    const user = userEvent.setup();
    renderPage(<ReportsPage />);
    await user.click(screen.getByRole("tab", { name: "Downtime" }));
    expect(screen.getByText("Unscheduled repair")).toBeInTheDocument();
    await user.click(
      screen.getByRole("tab", { name: "Budgets & cost centers" }),
    );
    expect(screen.getByText("Freight")).toBeInTheDocument();
    expect(screen.getAllByText(/available/).length).toBeGreaterThan(0);
  });
});

describe("fuel and energy workflow", () => {
  it("shows reconciliation status and policy exception", () => {
    renderPage(<EnergyPage />);
    expect(
      screen.getByText("Fuel transaction reconciliation"),
    ).toBeInTheDocument();
    expect(screen.getByText(/time exception/i)).toBeInTheDocument();
    expect(screen.getByText("Matched")).toBeInTheDocument();
  });

  it("shows charging health and bulk-tank equation", async () => {
    const user = userEvent.setup();
    renderPage(<EnergyPage />);
    await user.click(
      screen.getByRole("tab", { name: "EV charging & battery" }),
    );
    expect(screen.getByText("91%")).toBeInTheDocument();
    expect(screen.getByText(/annualized degradation/)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Bulk tanks" }));
    expect(screen.getByText("8,958 L")).toBeInTheDocument();
    expect(screen.getByText("−82 L variance")).toBeInTheDocument();
  });
});

describe("help and onboarding", () => {
  it("filters workflow guides and preserves accessibility help", async () => {
    const user = userEvent.setup();
    renderPage(<HelpPage />);
    expect(screen.getByText("Accessibility & keyboard")).toBeInTheDocument();
    await user.type(
      screen.getByPlaceholderText("Search help topics…"),
      "audit",
    );
    expect(screen.getByText("Audit & recovery")).toBeInTheDocument();
    expect(screen.queryByText("Assets & lifecycle")).not.toBeInTheDocument();
    expect(
      screen.getByText("Move through navigation and controls"),
    ).toBeInTheDocument();
  });
});
