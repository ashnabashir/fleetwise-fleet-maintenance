# FleetWise

FleetWise is a local-first fleet maintenance command center for small operators. It joins service forecasting, inspections, defects, repair orders, fuel analysis, vendors, reminders, and an audit trail in one responsive TypeScript application.

The project is intentionally self-contained: it uses fictional demonstration records, requires no account or API key, sends no data to a server, and persists changes in browser `localStorage`.

## Features

- Fleet dashboard with availability, overdue service, open safety issues, operating cost, and current work
- Vehicle register with assignment, status, odometer, plate, and defect visibility
- Preventive plans with date, distance and engine-hour triggers, warning windows, checklist templates, vehicle assignments, and bundled work-order creation
- Inspection history and a defect register that distinguishes safety-related findings
- Work orders with parts, labor, discount, tax, priorities, and controlled status transitions
- Full-to-full fuel efficiency calculations and configurable anomaly detection
- Vendor directory and maintenance cost comparisons
- Reminders for registrations, insurance, inspections, service, and custom work
- Dispatch readiness planning with driver/vehicle eligibility, payload capacities, turnaround buffers, daily duty limits, reviewable batch assignments, and CSV export
- Dispatch trip close-out with actual arrival, distance, fuel, delivery outcome and exceptions, plus route/driver performance analysis
- Settings, local JSON backup/restore, deterministic demo reset, and audit history
- Responsive navigation, keyboard focus treatment, semantic tables, labels, and empty states

## Quick start

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run dev
```

Open the address printed by Vite. No environment file is needed.

## Quality commands

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run scan
npm run verify:repo
npm run loc
npm run verify
```

Create a submission archive containing repository history but excluding generated dependencies and build output:

```powershell
npm run package:submission
```

The archive is written next to the repository as `fleetwise-submission.zip`.

## Business rules

### Service due forecasting

A schedule may use elapsed time, distance, or both. The next date is `last service date + interval days`; the next odometer is `last service odometer + interval distance`. If either active dimension is past due, the schedule is overdue. If either is inside the larger of the schedule-specific and fleet-wide warning window, it is due soon. Overdue always wins over due soon.

The Preventive plans page supports reusable maintenance policies across selected vehicles. Plans can trigger when any configured interval is reached or only after all configured intervals are reached. Before a linked service completion, meter intervals start at the vehicle's current recorded readings; future intervals use readings captured at completion. Due assignments can be bundled into one draft work order per vehicle, and completed linked orders can be recorded as maintenance history.

### Fuel efficiency and anomalies

Efficiency requires two consecutive full-tank records with increasing odometers. It is calculated as `liters / distance × 100`. A record is flagged when its efficiency deviates from that vehicle's usable-record average by more than the configured percentage. Non-increasing odometers and invalid volumes are also flagged. Flags are review prompts, not allegations of fuel misuse.

### Work order cost

The subtotal is the sum of part quantity × unit cost plus labor hours × hourly rate. Discount applies before tax. A discount cannot create a negative taxable amount. Completing an order stamps its completion time.

### Safety handling

Inspection defects retain their safety classification and can link to corrective work orders. The demo shows a safety failure removing a truck from service. The UI does not automatically return an asset to active service when a work order closes; a human must verify the repair and update the vehicle deliberately.

## Persistence and privacy

Data is serialized under `fleetwise.state.v1` in local storage. A failed parse or unsupported schema falls back to fresh demo data. Exported JSON is readable and should be handled like any operational record. This app is a portfolio/demo implementation, not a compliance system or a substitute for jurisdiction-specific maintenance records.

All names, identifiers, VINs, addresses, contact details, and events in the seed are fictional. Email addresses use reserved example domains. No telemetry, analytics, authentication, cookies, external fonts, paid services, or remote APIs are used.

The GitHub `origin` points to the candidate-owned repository and contains no embedded credentials. Commits use the candidate's GitHub username and privacy-preserving noreply address.

## Project map

- `src/domain/types.ts` — normalized domain contracts
- `src/domain/rules.ts` — pure calculations and validation
- `src/domain/operations.ts` — lifecycle, inventory, tire, battery, warranty, compliance, energy, and cost contracts
- `src/data/seed.ts` — fictional demonstration state
- `src/data/FleetContext.tsx` — local repository and mutation boundary
- `src/services/` — operational policy services for planning, work, inspections, inventory, assignments, compliance, meters, lifecycle, fuel, and EV energy
- `src/features/MaintenancePlansPage.tsx` — preventive policy editing, fleet forecasts, bundled work orders, and completion capture
- `src/App.tsx` — routed feature views and shared UI
- `src/App.css` — responsive visual system
- `src/domain/rules.test.ts` — business-rule tests
- `docs/` — architecture, data model, interview notes, and submission records
- `scripts/` — LOC, sensitive-data scan, repository checks, and packaging

## Design decisions

The current scope favors transparent local operation over a backend. The context repository provides one mutation boundary so IndexedDB or an HTTP adapter can replace local storage later without rewriting business views. Calculations are pure and separately tested. Domain records use stable IDs and ISO timestamps. Derived metrics are computed rather than persisted to avoid stale aggregates.

### Dispatch readiness planning

The enterprise dispatch workspace can generate a plan for unassigned jobs on a selected date. Recommendations require active vehicles and drivers, compatible vehicle types, current licenses, required endorsements, and recorded payload capacity whenever a job declares a payload. The planner also checks vehicle/driver overlap, configured turnaround buffers, and per-driver daily duty limits, then ranks feasible pairings toward lower daily workloads. Operators can review blockers, choose among eligible alternatives, apply only selected assignments, or export the plan as CSV. Applying a plan revalidates every assignment against current queue state before returning any changes, so stale or conflicting plans are not partially applied. Planning preferences are stored locally with the enterprise workspace.

En-route dispatches can be closed only after actual arrival and distance are recorded. Fuel and outcome notes are optional for successful deliveries; partial and failed outcomes require an explanation. The close-out flow warns when recorded distance differs from plan by more than 20% or when arrival is late, and retains warnings as recorded rather than blocking a valid trip. Completed trips feed date-range metrics for route distance variance, fuel efficiency and measurement coverage, on-time percentage, late arrivals, exceptions, weekly trends, driver outcomes, and assignment completeness. The report compares a selected range with the immediately preceding period of equal length. A filterable trip exception review keeps late, distance, delivery-outcome, and operator-note flags visible, and the CSV export contains summary, weekly, route, driver, and trip-level detail.

React Router keeps every major workflow addressable. Cards summarize; tables support operational comparison. The color system reinforces, but never solely communicates, status.

## Known limitations

- This build is single-user and browser-local.
- Seeded records demonstrate the read and status-update workflows; some create buttons are visibly disabled rather than pretending to save incomplete forms.
- Import validates the outer schema but is not a full migration/validation engine.
- There is no authentication or authorization because there is no server or shared data.
- Browser storage is not appropriate for regulated or high-volume production records.

See `docs/ARCHITECTURE.md` for a production evolution path and `docs/INTERVIEW-TALKING-POINTS.md` for trade-offs.
# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
