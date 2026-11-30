# Operations rulebook

This document records the policy assumptions implemented by FleetWise's expanded domain services. Values are defaults, not legal advice. A production deployment must make jurisdictional and organizational policy explicit.

## Asset lifecycle and replacement

An asset moves from ordered to in service, restricted, stored, or disposed. A disposed asset cannot return to service and must have retired vehicle status. Lifecycle timestamps and odometers are monotonic.

Straight-line depreciation stops at residual value over the useful-life period. Declining-balance depreciation applies a configured annual rate to current book value and never passes residual value. Usage depreciation allocates depreciable basis according to recorded distance.

Disposal reporting separates proceeds, fees, tax on positive gains, and book-value gain or loss. Replacement scoring combines age, distance, recent maintenance, downtime, and safety findings. It is a prioritization aid; it does not authorize disposal.

## Meter and telematics ingestion

Imports identify vehicles by normalized unit number. Dates, non-negative readings, known sources, unique external references, and chronological consistency are validated before commit. Miles are converted to kilometers at ingestion so calculations use one canonical unit.

Near-identical readings inside the duplicate window are quarantined as duplicates. Meter regressions are rejected unless a correction workflow explicitly permits them. Implied daily distance above policy is accepted with a warning so legitimate intensive operation is not silently discarded.

Telematics offsets permit device installation values to align with dashboard meters. Only active devices can report. Provider, serial number, and timestamp form a deterministic source reference. Device health distinguishes healthy, stale, offline, removed, and never-seen states.

## Preventive maintenance

Plans can trigger by elapsed days, kilometers, engine hours, or combinations. `any` mode reflects “whichever occurs first”; `all` mode is reserved for policies that intentionally require every threshold.

Forecasting retains each dimension so users can understand why work is due. Unknown meter dimensions do not manufacture a due value. Due and overdue items may be bundled per vehicle when they fall within configurable time or distance windows.

Before a plan has a linked completion, distance and engine-hour intervals start from the vehicle's current recorded meters. After completion, each meter interval starts from the readings captured for that work; a missing completion reading leaves that dimension unknown instead of assuming a zero meter.

A plan completion can only be produced by a completed work order that links the plan. This prevents a cancelled or unrelated order from resetting maintenance history.

## Inspections and defects

Templates are versioned and immutable after use. Each item declares its response type, required status, safety criticality, and default defect priority. New versions copy sections and items so historical inspections keep their original interpretation.

Completion requires inspector attestation, a non-regressing odometer, every required response, and notes for failures. Failed items create individual defects. High or critical safety failures request immediate removal from service.

Safety defects require a verification inspection before resolution. Linked work-order identity must match. Escalation service levels vary by priority and can require out-of-service status independently of age.

## Work management

Estimates separate parts, labor, sublet work, shop supplies, discount, tax, and total. Part quantities and labor hours must be positive. Rates and costs cannot be negative. Shop supplies and tax rates have defensive upper bounds.

Approval thresholds are cumulative: an estimate crossing multiple thresholds requires each applicable role. Critical emergency work may bypass approval when policy permits, but the bypass remains visible in audit history.

Work-order transitions are constrained. Draft work can be scheduled or cancelled. Scheduled work can start or be cancelled. Active work can wait for parts, complete, or cancel. Terminal states do not reopen through the normal transition function.

Completion requires parts or labor evidence. Corrective work requires completion notes. Technician bookings enforce skills, certification dates, shifts, and overlaps. Work logs subtract breaks and generate priced labor lines only after completion.

## Parts and purchasing

Available stock equals on hand minus reserved. Projected stock also includes on order. Reorder proposals group low-stock parts by preferred vendor and disclose whether vendor minimums are met.

Reservation precedes issue. An issue cannot exceed reserved or on-hand quantities. Returns restore on-hand stock with a linked movement. Every movement is signed, timestamped, typed, and optionally linked to work or purchasing.

Purchase receipts cannot exceed outstanding quantity. Partial receipts retain partial state; complete receipts close the order. Receipts increase on-hand, reduce on-order, and capture actual unit cost. Weighted average cost preserves inventory valuation.

Cycle counts create adjustment movements only for nonzero variance. Counted quantity cannot be negative. Variance value is reported for review.

## Driver assignments and pools

Pool eligibility checks active status, license expiration and class, and current required training. Warnings cover near-term license expiration. Reservations cannot overlap, exceed the advance-booking window, or use unavailable assets.

Checkout is limited to one hour before reservation start and records an odometer. Return requires a non-regressing odometer. Primary vehicle assignments cannot overlap.

Driver risk uses recent incidents, severity, and preventability. It supports coaching prioritization and must not be used as an automated employment decision.

Local roles provide interface-level permissions for a single-browser deployment. They are not a security boundary. Production authorization must be server-enforced.

## Fuel, tanks, charging, and batteries

Fuel-card evaluation checks card status and assignment, products, daily amount and count, vehicle tank capacity, unit price, operating hours, duplicates, and positive values. Exceptions prompt review; they do not prove misuse.

Card transactions match manually entered fuel logs using vehicle, time, amount, and volume distance. Bulk-tank reconciliation follows opening plus deliveries minus dispenses equals expected closing. Variance is normalized by throughput.

Charging sessions require positive energy, non-negative cost, and valid duration. Average power and cost per kilowatt-hour are always available. Where state of charge and rated capacity exist, FleetWise estimates battery gain and charging loss.

Battery health trends annualize state-of-health degradation only when at least two observations span positive time. Low current health or unusually rapid decline creates a warning.

## Compliance, recalls, and warranties

Registration, insurance, inspection certificates, and permits are blocking document types by default. Expired and missing blocking documents prevent operation. Due-soon status uses each document's reminder thresholds.

Recall exposure is evaluated per affected vehicle. Stop-drive recalls block operation until marked complete. Recall work orders preserve campaign number, remedy, severity, and deadline.

Warranty eligibility checks active status, start and end dates, and distance limits. Missing current odometer prevents a distance-limited eligibility assertion. Recoverable claim value never exceeds the claimed or approved amount.

## Cost and downtime reporting

The cost ledger records acquisition, depreciation, fuel, maintenance, compliance, lease, tax, and disposal values with source references. TCO aggregates only the selected vehicle and period. Disposal credits reduce total cost.

Cost per kilometer is omitted when period distance is zero. Downtime intersects each event with report boundaries, separates planned hours, and reports open events. Reports should show definitions and filters beside totals.

## Backup, audit, and privacy

Every mutating workflow should produce a before/after change set and a user-facing audit summary. Automatic undo is denied when newer changes depend on the target event.

Backups require a format identifier, schema version, export time, application version, state, and content checksum. Restore validates all envelope properties before replacing current state. Production restore should also use migrations and transactional rollback.

Support exports redact VINs, plates, driver labels, vendor contacts, free-text notes, and actors. Redaction reduces exposure but cannot guarantee anonymity when operational patterns remain identifiable.
