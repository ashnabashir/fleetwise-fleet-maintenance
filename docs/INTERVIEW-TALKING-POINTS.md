# Interview talking points

## Product framing

- Small fleets often run maintenance across spreadsheets, paper inspections, email, and invoices. FleetWise makes the relationships visible without forcing enterprise software complexity.
- The dashboard answers the morning question: “What can run, what is unsafe, and what needs action next?”
- Safety and preventive work are distinct but connected. Defects preserve their origin and can be traced into corrective work.

## Technical decisions

- **Local-first for the exercise:** zero setup, no secret management, deterministic review, and a clear privacy story. The repository boundary documents where a production service would attach.
- **Derived rather than duplicated:** totals, forecasts, metrics, and efficiency are calculated. This reduces synchronization bugs and makes corrections deterministic.
- **Pure domain rules:** business calculations have no React dependency, making them fast to test and portable to a service.
- **Typed normalized records:** IDs connect aggregates while transactional line items retain historical prices.
- **Explicit degradation:** malformed storage falls back safely; persistence errors are shown; disabled actions are honest instead of cosmetic controls that discard input.

## Interesting business-rule discussions

- A “both” schedule becomes due when either date or distance crosses its threshold. Waiting for both would let high-mileage vehicles run late and low-mileage vehicles age past time-sensitive service.
- Fuel anomalies compare a vehicle to itself because truck, van, and hybrid baselines are not comparable. A production version should use rolling medians and route/load/weather context to reduce false positives.
- Closing a brake repair should not automatically place a vehicle back in service. Separation of repair completion from operational release supports verification and clear accountability.
- Work-order prices are captured on lines rather than looked up live so historical reports remain stable.

## Testing strategy

- Unit tests cover boundary-heavy rules: past-due logic, invalid meters, anomaly thresholds, totals, discounts, numbering, and VIN characters.
- Component smoke tests would cover navigation, filtering, settings, and status changes.
- A production test pyramid would add repository contract tests, schema migrations, accessibility checks, visual regression, and end-to-end flows for inspection → defect → work order → verification.

## What I would build next

1. Validated create/edit forms with optimistic concurrency.
2. Inspection templates and mobile-first offline completion.
3. Inventory receipts, part reservations, reorder points, and purchase orders.
4. Maintenance cost per kilometer and vehicle replacement forecasting.
5. Backend organization accounts, roles, immutable audits, and notification jobs.
6. CSV migration with preview, field mapping, row-level errors, and reversible import batches.

## Trade-offs I would call out

- Context is appropriate for this bounded local demo but server state should move to a query/cache layer as synchronization appears.
- The app uses one stylesheet to make the design system easy to audit. A larger team could split feature styles or adopt scoped CSS while preserving tokens.
- Import validation is intentionally shallow. Accepting arbitrary operational backups in production requires strict runtime schemas, migrations, size limits, and safe failure reporting.
- No chart library is used; simple cost bars avoid dependency weight and remain accessible as labeled values.
