# Architecture and data model

## System shape

FleetWise is a client-side React application with four explicit layers:

1. **Presentation** — routed feature views, reusable status primitives, accessible controls, and responsive layout.
2. **Application state** — `FleetProvider` owns current state, commands, audit creation, persistence, import, and export.
3. **Domain** — TypeScript contracts and pure rules for due forecasting, cost, efficiency, metrics, and validation.
4. **Infrastructure** — browser local storage today; the narrow state boundary permits a later IndexedDB or API repository.

The dependency direction is presentation → application → domain. Domain rules do not import React or browser globals. Seed generation implements domain contracts and can be removed from a production build.

## Data model

### Vehicle

The aggregate root for operational activity. It owns identity, status, assignment, current meter readings, acquisition data, and fuel configuration. Historical readings remain on transactions so old events do not change when the current odometer changes.

### ServiceSchedule

Belongs to one vehicle. Its basis controls whether date, distance, or both determine due status. Last-service readings and intervals are stored; forecast values are derived. Warning values are schedule-specific and are combined with fleet defaults.

### Inspection and Defect

An inspection is an immutable observation with item-level results. A failed item can create a defect. Defects have an independent lifecycle because they can be deferred, linked to a work order, and resolved after the originating inspection.

### WorkOrder

Belongs to a vehicle and may reference many defects and schedules. Parts and labor are value objects embedded in the order because the captured price/rate must remain historical even if a catalog changes. Totals are derived from line items, discount, and tax.

### FuelLog

Stores one fill event with meter, volume, cost, station, and full-tank marker. Efficiency is calculated between compatible records. This avoids persisting a derived value that could become stale if a meter entry is corrected.

### Vendor, Reminder, AuditEvent

Vendors may receive work orders. Reminders optionally target a vehicle and intentionally stay independent from schedules. Audit events record actor, operation, entity, timestamp, and a human-readable summary.

## Invariants and validation

- IDs are stable strings; generated local records use `crypto.randomUUID`.
- Dates are ISO 8601 strings at rest and parsed at calculation boundaries.
- VIN validation accepts 17 uppercase VIN characters and excludes I, O, and Q.
- Work-order quantity, hours, rates, and costs are expected to be non-negative.
- Discounts cannot produce negative totals.
- Fuel efficiency requires increasing odometer readings and positive volume.
- A schedule that is overdue on either configured basis is overdue overall.
- Safety defects are not silently cleared by closing a work order.
- Import requires the current schema version and core collections before replacing state.

## Error, loading, and empty states

Local reads are synchronous, so the shell does not manufacture a loading spinner. A production asynchronous adapter would expose `idle/loading/ready/error` repository status. Corrupt local data falls back to safe demo state. Persistence failure leaves current in-memory work intact and displays a warning. Tables and filtered collections provide explicit empty states.

## Production evolution

For multi-user production use:

1. Replace local storage with an authenticated service and transactional database.
2. Add organization scoping and role-based permissions.
3. Use server-generated immutable audit events.
4. Add optimistic concurrency or record versions.
5. Introduce schema-validated import migrations and quarantine failures.
6. Store attachments in object storage with malware scanning and retention policy.
7. Add background reminders, meter ingestion, and idempotent jobs.
8. Add jurisdiction-specific inspection templates and compliance retention.
9. Keep domain calculations shared between client and server or make the server authoritative.

## Security boundaries

There are no secrets or privileged server operations in this repository. Local storage is readable by JavaScript running on the same origin; therefore production deployment must use a strict Content Security Policy, dependency review, output encoding, and no untrusted script injection. Export files are operational data and should be encrypted at rest by the user's managed environment.
