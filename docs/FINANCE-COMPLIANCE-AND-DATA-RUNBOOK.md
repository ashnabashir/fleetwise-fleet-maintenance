# Parts, finance, compliance, data, and access operator runbook

## Scope and control principles

This runbook covers parts purchasing, inventory custody, cost allocation, budgets, compliance documents, renewals, integrations, exports, roles, and reporting.
FleetWise stores operational state in the browser and is not a shared accounting, identity, or document-management system.
Use it to structure decisions and retain local workflow evidence, not to replace required systems of record.
Every irreversible or financially material action should have a source record, named owner, review evidence, and reconciliation.
Never place credentials, access tokens, bank details, private keys, or personal documents in notes or export files.

## Parts master field definitions

- `SKU` is the unique internal stock code and is required.
- `Name` is the concise operator-facing part description and is required.
- `Description` adds fitment or specification detail without copying an entire catalog.
- `Manufacturer` and `manufacturer part number` identify the source item when known.
- `Category` groups parts for search, counting, and reporting.
- `Unit of measure` is each, liter, meter, or kit and controls quantity interpretation.
- `Average unit cost` is the weighted inventory value and cannot be negative.
- `Standard unit cost` is an optional planning benchmark.
- `Taxable` indicates expected tax treatment and must be confirmed by finance policy.
- `Active` determines whether a part can be included in normal proposals.
- `Compatible vehicle IDs` are advisory fitment links and do not replace technical verification.
- `Reorder point` is the projected-stock trigger and cannot be negative.
- `Reorder quantity` is the normal replenishment amount and must be positive.
- `Preferred vendor ID` enables vendor-grouped reorder proposals.

## Stock quantity definitions

- `On hand` is physical quantity recorded at a stock location.
- `Reserved` is on-hand quantity committed to work but not yet issued.
- `Available` equals on hand minus reserved.
- `On order` is submitted quantity not yet received.
- `Projected` equals available plus on order.
- A part is below reorder point when projected quantity is at or below its configured point.
- `Suggested order quantity` is the greater of reorder quantity or the amount needed to reach the point.
- Quantities must use the part's unit of measure consistently.
- Reserved cannot be negative or greater than on hand.
- On-hand and on-order quantities cannot be negative.

## Daily stock-room opening

1. Confirm the selected stock location and workstation profile.
2. Review open work orders waiting for parts.
3. Review reservations not yet issued and identify stale commitments.
4. Review balances below reorder point.
5. Review submitted and partially received purchase orders due today.
6. Review yesterday's receipts, issues, returns, transfers, and adjustments.
7. Investigate movements with no source work order, purchase order, or reason.
8. Confirm high-value or safety-critical stock through the required physical check.
9. Record opening exceptions in the approved shift log.

## Reserve, issue, and return parts

1. Confirm part, location, work order, and requested quantity.
2. Verify technical compatibility before reserving.
3. Ensure requested quantity is positive and does not exceed available stock.
4. Reserve before physically staging or issuing the part.
5. Label staged stock with work-order identity.
6. At issue, verify reserved and on-hand quantities both cover the request.
7. Record issue as a negative movement linked to the work order.
8. Record actor and occurrence time at physical handoff.
9. Do not edit an unrelated movement to correct an issue.
10. For an unused return, verify part identity, condition, quantity, and original work order.
11. Record return as a positive movement linked to the same work order.
12. Quarantine damaged, contaminated, or opened items according to policy rather than returning them to available stock.
13. Release unused reservations when work is cancelled or scope is reduced.
14. Reconcile issued quantities to work-order parts at completion.

## Reorder and purchase workflow

1. Run availability by location and review projected quantity.
2. Exclude inactive parts and parts without a preferred vendor from automatic proposals.
3. Group proposed lines by preferred vendor.
4. Review suggested quantity against demand, shelf life, storage, and order history.
5. Compare estimated total with the vendor minimum.
6. Do not add unnecessary stock solely to meet a minimum without approval.
7. Create a draft purchase order with unique number, vendor, location, currency, freight, tax rate, and lines.
8. Each line requires part, description, positive ordered quantity, unit cost, and optional work-order link.
9. Confirm currency before comparing to budget.
10. Route the order through the organization's approval threshold.
11. Submit only after vendor, delivery location, price, quantity, and terms are confirmed.
12. Increase on-order quantity only for the submitted commitment.
13. Retain the external purchase-order acknowledgement.

## Purchase-order value rules

- Subtotal is ordered quantity multiplied by unit cost across all lines.
- Total is subtotal plus freight, with tax then applied to that sum.
- Outstanding value uses ordered less received quantity at line unit cost.
- Freight is nonnegative and must not be hidden in a line to bypass review.
- Tax rate follows a decimal convention and must be reviewed for reasonableness.
- Currency is USD, CAD, EUR, or GBP in the current data contract.
- Budget comparison must use a consistent reporting currency or an approved conversion outside FleetWise.

## Receive a purchase order

1. Confirm the purchase order is submitted or partially received.
2. Match packing evidence to order number and delivery location.
3. Inspect part identity, quantity, condition, and lot or serial data when applicable.
4. Select the exact order line and enter a positive receipt quantity.
5. Reject a receipt greater than the outstanding line quantity.
6. Verify that the stock balance part and location match the order line.
7. Enter actual unit cost when it differs from the order.
8. Record actor and actual receipt time.
9. Partial receipt changes the order to partially received.
10. Receipt of every ordered quantity changes the order to received.
11. The receipt increases on hand and decreases on order.
12. Retain a positive movement linked to the purchase order.
13. Recalculate weighted average cost from existing value and received value.
14. Route shortages, overages, damage, and substitutions through vendor exception handling.
15. Reconcile invoice price, freight, and tax before financial posting.

## Inventory exceptions and cycle counts

- If available stock is insufficient, do not issue negative inventory; expedite, substitute with approval, or reschedule.
- If an issue exceeds reserved quantity, correct the reservation or investigate unauthorized picking.
- If a receipt exceeds outstanding quantity, split the vendor exception from the approved order.
- If the stock location is wrong, do not receive and transfer as a shortcut; correct receiving identity first.
- If a vendor substitutes a part, verify fitment and create or update the correct master record.
- If physical quantity differs, perform a controlled cycle count.
- A cycle count must identify part, location, expected quantity, counted quantity, unit cost, time, and actor.
- Counted quantity cannot be negative.
- Zero variance updates the last-counted date without creating an adjustment.
- Nonzero variance creates an adjustment movement with reason.
- Variance value equals counted-minus-expected quantity multiplied by unit cost.
- Material or repeated variances require independent investigation.
- Never use a cycle-count adjustment to conceal an unrecorded receipt or issue.

## Inventory audit expectations

- Movement-ledger balance reconciles to the stock balance from an established opening quantity.
- Every issue and return links to the correct work order.
- Every receipt links to the correct purchase order.
- Adjustments contain a specific reason and named actor.
- Submitted quantities reconcile to on-order balances.
- Reserved stock reconciles to open work requirements.
- Received order lines do not exceed ordered quantities.
- Inactive parts are excluded from normal reorder proposals.
- Negative quantities and reserved-over-on-hand conditions never persist.
- High-value variances have independent review evidence.

## Cost ledger field definitions

- `Vehicle ID` links a cost to an asset when attributable.
- `Occurred at` is the economic event date under the chosen accounting policy.
- `Category` is acquisition, depreciation, fuel, maintenance, insurance, registration, lease, tax, or disposal.
- `Amount` is the signed category value in the recorded currency.
- `Currency` must match the source or an approved conversion.
- `Source type` names the originating record class.
- `Source ID` provides deduplication and traceability.
- `Vendor ID` is optional and should reference the approved vendor record.
- `Description` explains the cost without exposing invoice-sensitive detail.

## Cost centers and allocation rules

- A cost center has unique code, name, department, manager, and active status.
- Inactive cost centers are excluded from allocation.
- An allocation rule applies to one source category and selected cost centers.
- Equal allocation divides cost across every eligible center.
- Department allocation requires exactly one eligible center matching the vehicle department.
- Distance allocation uses positive distance by eligible center.
- Vehicle allocation uses explicit percentages that total 100 percent within 0.001 tolerance.
- The final allocation line absorbs rounding so allocated amounts equal the source entry.
- Each result records source entry, cost center, amount, method, and explanation.

## Allocate a cost

1. Verify the source ledger entry is complete and not already allocated.
2. Select an active rule whose source category matches the entry.
3. Confirm all target cost centers remain active.
4. For equal allocation, confirm equal sharing reflects current policy.
5. For department allocation, resolve missing or duplicate department mappings.
6. For distance allocation, obtain positive, period-aligned distance by center.
7. For vehicle allocation, confirm percentages include every intended center and total exactly 100 percent.
8. Preview allocation amounts and explanations.
9. Confirm the sum equals the source amount, including cents.
10. Record the rule version or approval evidence outside FleetWise when policy changes.
11. Post allocations once and reconcile them to the accounting system.
12. Reverse through a documented correction; do not silently overwrite exported accounting entries.

## Budget field definitions and review

- A budget belongs to one cost center, fiscal year, and category.
- Categories are fuel, maintenance, tires, compliance, or capital.
- `Amount` is the approved spending authority and cannot be negative.
- `Committed` is approved but not yet actual spending.
- `Actual` is posted spending and cannot be negative.
- `Additional commitment` is a proposed amount used for pre-approval analysis.
- `Consumed` equals committed plus actual plus proposed commitment.
- `Available` equals budget amount minus consumed.
- `Percent consumed` is consumed divided by amount, or zero when amount is zero.
- `Over budget` is true when available is below zero.

## Budget control workflow

1. Confirm cost center, fiscal year, category, and currency basis.
2. Reconcile approved amount to the signed budget.
3. Reconcile committed value to open purchase orders and approved work.
4. Reconcile actual value to posted ledger entries.
5. Enter the proposed commitment before approval.
6. Review available value and percent consumed.
7. If over budget, stop normal approval and obtain the required exception.
8. Do not reduce committed value until the obligation is cancelled, received, or converted to actual.
9. Review zero budgets carefully because percent consumed alone is not informative.
10. Retain approval, transfer, or exception evidence outside the local application.

## Compliance document field definitions

- `Vehicle ID` is optional only for fleet-wide documents.
- `Kind` is registration, insurance, inspection certificate, permit, emissions, lease, or other.
- `Name` is required and should identify the exact operational document.
- `Document number` should be unique within its kind when supplied.
- `Issuer` identifies the issuing authority or provider.
- `Issued at` and `expires at` define validity chronology.
- `Reminder days` are nonnegative integer lead times.
- `File name`, size, and checksum describe an approved attachment when supported.
- Files above 20 MB fail current validation.
- `Status` is valid, due soon, expired, or missing.
- `Note` contains concise operational context, not document contents.

## Document review and renewal

1. Review registration, insurance, inspection certificates, and permits as blocking kinds.
2. Treat a missing blocking document on a non-retired vehicle as an operational hold.
3. Treat an expired blocking document as an operational hold.
4. Determine due-soon state from the configured reminder thresholds.
5. Confirm issue date does not follow expiration date.
6. Confirm document number is not duplicated within the same kind.
7. Plan renewal when expiration falls within the 180-day planning horizon.
8. Use the largest reminder lead to calculate the initial renewal due date.
9. Do not create a second active renewal task for the same document.
10. Assign a named owner and record expected fee when known.
11. Move planned to submitted only after external submission evidence exists.
12. On receipt, create the replacement document before completing the task.
13. Confirm replacement vehicle matches the task vehicle.
14. Do not classify the replacement as `other` for an operational document.
15. Link the replacement document and record received time.
16. Keep the prior record for history rather than overwriting its validity period.
17. Reassess the vehicle hold after replacement validation.

## Recall and document exceptions

- A stop-drive recall blocks operation until the affected vehicle is marked complete.
- A safety recall should receive high priority even when not stop-drive.
- Create recall work only for an affected, incomplete vehicle.
- Preserve campaign number, remedy, severity, and deadline in corrective work.
- If a required document has no expiration, confirm this is legitimate rather than defaulting it to valid.
- If issuer data conflicts with the scan, use the authoritative source and document the correction.
- If reminder dates are missed, escalate based on actual expiration risk.
- If a replacement is received for another vehicle, reject the linkage and correct the task.
- If the attachment is sensitive, retain only approved metadata or a controlled repository reference.

## Integration endpoint definitions

- `Kind` is webhook, CSV drop, telematics, fuel card, or accounting.
- `Direction` is inbound, outbound, or bidirectional.
- `Status` is active, paused, or error.
- `Last success`, `last error`, and `last error text` support operational monitoring.
- `Schedule` describes intended cadence but does not prove execution.
- `Configuration` must contain nonsecret operational settings only.
- An integration run is running, succeeded, partially succeeded, or failed.
- Counts record read, created, updated, and rejected records as nonnegative integers.

## Import and integration operations

1. Confirm source owner, expected file, schema, period, and row count.
2. Preserve the original file in an approved controlled location.
3. Do not import formulas, macros, credentials, or unrelated columns.
4. Preview field mapping and distance units before validation.
5. Validate required references, chronology, duplicates, regressions, and outliers.
6. Correct source data rather than disguising rejected values.
7. Do not commit while rejected rows remain in workflows that require a clean batch.
8. Confirm accepted, rejected, duplicate, and warning counts.
9. Commit a batch once; the fingerprint prevents repeat commitment.
10. Reconcile post-commit totals to accepted counts.
11. A run with rejected records but no fatal error is partially succeeded.
12. A run with an error is failed even if some count values are nonzero.
13. Pause repeated failures and investigate before retrying.
14. Use a new run identity for a corrected retry and cross-reference the failed run.
15. Never place tokens or passwords in endpoint configuration or error notes.

## Export control

1. Define the business purpose, audience, dataset, date range, and minimum fields.
2. Apply filters before exporting and preview control totals.
3. Exclude VINs, plates, driver labels, vendor contacts, free text, and actors when not required.
4. Treat redaction as risk reduction, not guaranteed anonymization.
5. Export to an approved encrypted location.
6. Use a descriptive filename with dataset and date, not personal names.
7. Record row count, total values, requester, approver, and export time.
8. Open the exported file and verify headings, encoding, dates, and totals.
9. Apply retention and deletion policy after delivery.
10. Do not email unrestricted operational exports from a personal account.

## Local roles and access expectations

- Viewer reads operational information and should not perform mutations.
- Driver access is limited to driver-facing tasks defined by policy.
- Technician performs inspections, defects, work, and inventory actions assigned to the workshop.
- Fleet manager manages assets, imports, work, purchasing, compliance, and reports.
- Administrator manages local profiles and configuration.
- Local roles are interface permissions, not a security boundary.
- Operating-system accounts, device encryption, browser policy, and physical access are required controls.
- Shared production use requires authenticated, server-enforced authorization and immutable audit events.
- Disable inactive profiles and review active profile selection at shift start.
- Material approvals should use a different responsible person even when the interface cannot enforce separation.

## Reporting definitions and controls

- Saved reports select one dataset: work orders, fuel, TCO, downtime, inventory, or compliance.
- Dimensions group records; measures calculate values.
- Filters support equals, contains, before, after, or in.
- Sort specifies one field and ascending or descending direction.
- Shared is a workflow label in local state, not actual network publication.
- TCO includes acquisition, depreciation, fuel, maintenance, compliance, other, and disposal credit.
- Cost per kilometer is omitted when period distance is zero.
- Downtime must intersect event times with report boundaries.
- Planned and unplanned downtime must remain distinct.
- Open downtime must be disclosed rather than assigned an invented end time.

## Run and release a report

1. State the decision the report supports.
2. Select the dataset and document the as-of time.
3. Choose dimensions and measures with explicit definitions.
4. Apply vehicle, department, category, status, and date filters as needed.
5. Verify boundary dates and time-zone handling.
6. Reconcile row counts to the source view.
7. Reconcile amounts to ledger or operational control totals.
8. Investigate missing vehicle IDs, zero distance, open events, and duplicate source IDs.
9. Review a small sample back to source records.
10. Save the report definition with a clear name and creator.
11. Mark shared only after audience and field review.
12. Export using the controlled export procedure.
13. Include definitions, filters, exclusions, currency, and generated time with the result.
14. Do not present demonstration metrics as production facts.

## Reporting troubleshooting

- If totals differ, compare date basis, status filters, currency, and duplicate source IDs.
- If cost per kilometer is blank, confirm period distance is positive.
- If downtime is overstated, check event overlap and open-ended records.
- If budget actuals differ from ledger, verify category and fiscal-year mapping.
- If inventory value differs, compare quantity timing and weighted average cost.
- If compliance coverage appears high, verify missing required kinds are included.
- If a saved report appears shared, remember that local state does not distribute it to another user.
- If CSV characters are corrupted, reopen with UTF-8 and verify delimiter handling.

## Cross-domain audit checklist

- Source IDs are unique enough to prevent double posting.
- Material changes identify actor, time, reason, and affected record.
- Financial totals reconcile across source, allocation, budget, and export.
- Inventory quantities reconcile across balances, reservations, orders, and movements.
- Compliance holds reconcile to dispatch availability.
- Renewal completion links to a validated replacement.
- Import counts reconcile from source through commit.
- Exports are minimized, reviewed, and retained according to policy.
- Profile activity matches assigned responsibilities.
- Known application limitations are disclosed with every operational handoff.
