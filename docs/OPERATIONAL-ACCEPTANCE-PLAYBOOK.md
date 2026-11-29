# Operational acceptance and test playbook

## Test governance

Use this playbook for user acceptance, regression, release verification, and controlled demonstrations.
Run tests with fictional records only.
Do not use production VINs, plates, policy numbers, driver details, invoices, or credentials.
Record browser, operating system, build identifier, test date, tester, and starting data state.
Use a fresh browser profile when testing first-use behavior.
Use a separate retained profile when testing persistence and upgrades.
Classify a result as pass, fail, blocked, or not applicable.
A pass requires the expected business outcome, not merely the absence of an error.
Capture the record identifiers and control totals needed to reproduce a failure.
Do not weaken expected results to match an observed defect.

## Acceptance evidence standard

- Each scenario has a unique execution ID.
- Preconditions are verified before the first action.
- Input values are recorded without sensitive data.
- Actual results describe visible state and persisted state separately.
- Validation text is captured when an action is rejected.
- Audit or movement evidence is checked when the workflow promises traceability.
- A destructive scenario starts from an exported, verified test backup.
- Retest evidence points to the original failure.
- A release blocker identifies affected workflow, severity, and safe workaround if one exists.

## Dispatch scenarios

### D-01 Valid vehicle and driver assignment

Given an unassigned job with a valid time window, allowed vehicle type, known payload, license class, and endorsement,
And an active vehicle of the allowed type with sufficient configured capacity,
And an active driver with the required license and endorsement,
And neither resource has an overlapping active job,
When the dispatcher assigns the vehicle and driver,
Then the assignment succeeds,
And the job status becomes assigned,
And both identifiers are retained after page reload,
And no blocking conflict is shown.

### D-02 Vehicle overlap is blocked

Given one assigned job for a vehicle from 09:00 through 11:00,
And a second job from 10:30 through 12:00,
When the same vehicle is proposed for the second job,
Then assignment is rejected with a vehicle-overlap conflict,
And the second job remains unassigned,
And the first job is unchanged.

### D-03 Adjacent windows do not overlap

Given one active job ends at 11:00,
And a second job starts at 11:00,
When the same otherwise eligible vehicle is assigned,
Then no overlap is reported from the boundary alone,
And any operational turnaround policy is still reviewed manually.

### D-04 Driver overlap is blocked

Given a driver is assigned to an active job,
And another nonterminal job intersects that period,
When the same driver is selected,
Then assignment is rejected with a driver-overlap conflict,
And no partial vehicle-only assignment is persisted.

### D-05 Inactive vehicle is blocked

Given a vehicle status is out-of-service, retired, or another non-active value,
When it is proposed for an otherwise valid job,
Then assignment is rejected with a vehicle-status conflict,
And job priority does not bypass the block.

### D-06 Type, license, endorsement, and capacity controls

Given a job requires a truck, class A, air-brake endorsement, and 5,000 kg capacity,
When each requirement is violated one at a time,
Then each run returns the corresponding specific conflict,
And assignment is blocked,
And the error identifies a corrective action without exposing private data.

### D-07 Terminal jobs do not create false overlap

Given completed and cancelled jobs overlap a proposed job,
When an otherwise eligible resource is assigned,
Then those terminal jobs do not block assignment,
And active jobs in the same period still block it.

## Insurance claim scenarios

### C-01 Coverage assessment succeeds

Given an active policy includes the vehicle,
And the incident occurs between policy start and end,
When coverage is assessed,
Then `covered` is true,
And the reasons list is empty.

### C-02 Coverage reasons accumulate

Given a cancelled policy excludes the vehicle,
And the incident is after expiration,
When coverage is assessed,
Then `covered` is false,
And reasons identify policy status, missing endorsement, and post-expiration occurrence.

### C-03 Draft submission validation

Given a draft claim has a blank description or nonpositive claimed amount,
When submission is attempted,
Then transition is rejected,
And status remains draft,
And no submitted timestamp or external reference is fabricated.

### C-04 Allowed claim lifecycle

Given a complete draft claim,
When it moves through submitted, investigating, approved, paid, and closed,
Then each transition succeeds in order,
And approval has a positive reserve,
And payment is positive and no greater than reserve.

### C-05 Disallowed lifecycle transitions

Given claims in each lifecycle status,
When an operator attempts to skip, reverse, or reopen a terminal transition,
Then the action is rejected,
And the original claim remains unchanged.

### C-06 Payment limit

Given an approved claim reserve is 10,000,
When payment of 10,001 is attempted,
Then transition to paid is rejected,
And paid amount is not retained as confirmed payment.

### C-07 Net cost calculation

Given claimed amount 12,000, paid amount 9,000, and deductible 1,000,
When net cost is calculated,
Then result is 4,000,
And a payment above claimed amount does not produce a negative unpaid amount.

## Purchasing and inventory scenarios

### I-01 Availability and reorder calculation

Given on hand 10, reserved 3, on order 2, reorder point 9, and reorder quantity 6,
When availability is calculated,
Then available is 7,
And projected is 9,
And the item is below reorder point,
And suggested quantity is 6.

### I-02 Reservation within available stock

Given on hand 10 and reserved 2,
When 5 units are reserved for a matching part, location, and work order,
Then reserved becomes 7,
And on hand remains 10,
And available becomes 3.

### I-03 Invalid reservation is atomic

Given only 3 units are available,
When 4 units are requested,
Then the reservation is rejected,
And on hand and reserved remain unchanged.

### I-04 Reserved issue

Given on hand 8 and reserved 5,
When 3 reserved units are issued,
Then on hand becomes 5,
And reserved becomes 2,
And a negative issue movement of 3 is created,
And the movement identifies work order, location, actor, and occurrence time.

### I-05 Return restores stock

Given an issued part belongs to a work order,
When 2 unused units are returned to the matching balance,
Then on hand increases by 2,
And a positive return movement links to that work order.

### I-06 Partial and final receipt

Given a submitted order line for 10 units with zero received,
When 4 units are received,
Then line received quantity is 4,
And order state is partially received,
And on hand rises by 4 and on order falls by 4.
When the remaining 6 units are received,
Then order state is received,
And line received quantity is 10.

### I-07 Over-receipt is blocked

Given only 2 units remain outstanding,
When 3 units are received,
Then the receipt is rejected,
And order, balance, and movement ledger remain unchanged.

### I-08 Weighted average cost

Given 10 units at average cost 4.00,
When 5 units are received at 7.00,
Then the resulting average cost is 5.00,
And no currency rounding is applied before the calculation completes.

### I-09 Cycle count variance

Given expected on hand 12 and counted quantity 10 at unit cost 5.00,
When the cycle count is applied,
Then on hand becomes 10,
And an adjustment movement of negative 2 is created,
And variance value is negative 10.00,
And last-counted time is updated.

### I-10 Zero-variance count

Given expected and counted quantities are equal,
When the count is applied,
Then last-counted time updates,
And no adjustment movement is created.

## Cost allocation and budget scenarios

### F-01 Equal allocation preserves total

Given a 100.01 source entry and three active eligible centers,
When equal allocation is applied,
Then three allocations are created,
And their sum is exactly 100.01,
And the final line absorbs any rounding difference.

### F-02 Department allocation requires one match

Given no active center or more than one active center matches the vehicle department,
When department allocation runs,
Then it is rejected,
And no partial allocation is returned.

### F-03 Distance allocation

Given eligible centers have distances 60 and 40,
When 1,000 is allocated by distance,
Then allocations are 600 and 400,
And each explanation reports its share.

### F-04 Zero distance is blocked

Given all eligible distance values are zero or absent,
When distance allocation runs,
Then it is rejected as requiring positive distance.

### F-05 Percentage allocation validation

Given vehicle percentages total 99.9 or 100.1,
When allocation runs,
Then it is rejected outside the 0.001 tolerance.
Given percentages total 100,
Then allocation succeeds only across active eligible centers.

### F-06 Budget position

Given amount 100,000, committed 20,000, actual 50,000, and proposed commitment 10,000,
When budget position is calculated,
Then consumed is 80,000,
And available is 20,000,
And percent consumed is 80,
And over-budget is false.

### F-07 Over-budget and zero budget

Given available becomes negative after a proposed commitment,
Then over-budget is true.
Given budget amount is zero,
Then percent consumed is zero by contract,
And available still reflects commitments and actuals.

### F-08 Negative budget values are rejected

Given amount, committed, or actual is negative,
When position is calculated,
Then the operation is rejected,
And no misleading availability is displayed.

## Compliance and renewal scenarios

### R-01 Missing blocking documents

Given an active vehicle has no registration, insurance, inspection certificate, or permit record,
When compliance is assessed,
Then one missing finding exists for each absent kind,
And every finding blocks operation,
And the vehicle is identifiable by unit number.

### R-02 Expired and due-soon documents

Given a blocking document expired yesterday,
Then its status is expired and it blocks operation.
Given another document expires inside a reminder threshold,
Then its status is due soon and it does not become expired early.

### R-03 Nonexpiring document

Given a document has no expiration,
When assessed,
Then status is valid,
And the message states that no expiration exists,
And an operator review remains possible.

### R-04 Renewal planning horizon

Given a document expires within 180 days and has reminder days 90, 30, and 7,
When renewals are planned,
Then due date is 90 days before expiration,
And a planned task is assigned to the supplied owner.
Given an active task already exists,
Then no duplicate task is created.

### R-05 Renewal completion controls

Given a renewal is not submitted,
When receipt is attempted,
Then completion is rejected.
Given a submitted task and replacement for another vehicle,
Then completion is rejected.
Given a matching submitted task and operational replacement document,
Then task becomes received and links the replacement.

### R-06 Recall exposure

Given an incomplete stop-drive recall affects a vehicle,
When exposure is assessed,
Then operation is blocked.
Given the vehicle is in completed IDs,
Then it is not blocked by that recall.

## Integration, import, and export scenarios

### X-01 Integration run succeeds

Given a running integration run,
When nonnegative integer counts are supplied with no error and zero rejections,
Then status becomes succeeded,
And finish time is recorded.

### X-02 Partial success

Given a running run with one or more rejected records and no fatal error,
When it is finished,
Then status becomes partially succeeded,
And all counts are retained.

### X-03 Failure and invalid counts

Given a running run with an error,
When it is finished,
Then status becomes failed.
Given a negative, fractional, or nonnumeric count,
Then finishing is rejected,
And the run remains running.

### X-04 Duplicate batch commit

Given a committed import has a fingerprint,
When another committed batch uses the same fingerprint,
Then commit is rejected,
And no readings or transactions are duplicated.

### X-05 Meter import validation

Given a CSV has required unit number, recorded time, odometer, source, and reference fields,
When valid rows are reviewed,
Then miles are converted to kilometers when selected,
And duplicates are separated from accepted rows,
And regressions and unknown units are rejected,
And commit is disabled while rejected rows remain.

### X-06 Controlled report export

Given a report has known filters and control totals,
When CSV is exported,
Then headers match selected dimensions and measures,
And row count and totals match the preview,
And restricted fields are absent unless explicitly approved,
And the file opens as valid UTF-8 data.

## Roles and reporting scenarios

### A-01 Role matrix clarity

Given viewer, driver, technician, fleet-manager, and administrator roles,
When each profile is selected,
Then displayed permissions match the documented matrix,
And unavailable permissions are visibly unchecked,
And changing a local role is not described as server authorization.

### A-02 Browser-local limitation

Given two different browser profiles,
When a role or record changes in one profile,
Then the other profile does not receive the change,
And acceptance evidence identifies this as expected local behavior.

### P-01 TCO with positive distance

Given ledger entries and positive period distance for one vehicle,
When TCO is reported,
Then category totals include only that vehicle and period,
And disposal credits reduce total,
And cost per kilometer equals total divided by distance.

### P-02 TCO with zero distance

Given period distance is zero,
When TCO is reported,
Then cost per kilometer is omitted,
And no divide-by-zero value, infinity, or zero-cost assertion appears.

### P-03 Downtime boundaries

Given a downtime event starts before the report and ends inside it,
When downtime is calculated,
Then only the intersecting duration is included.
Given an event remains open,
Then the report labels it open and uses the stated as-of time.

### P-04 Saved report definition

Given a dataset, dimensions, measures, filters, and sort,
When a saved report is created,
Then all selections persist after reload,
And creator and created time remain visible,
And `shared` does not imply actual transmission.

## Incident response scenarios

### IR-01 Safety incident intake

Given a collision report,
When the operator records the event,
Then vehicle, occurrence time, factual description, operational severity, and owner are captured,
And unnecessary medical or personal detail is absent,
And the vehicle is restricted when safe operation is uncertain.

### IR-02 Related records are preserved

Given an incident has dispatch, meter, inspection, defect, work-order, and telematics records,
When a legal or investigation hold is declared,
Then references to every relevant source are listed,
And no source record is reset, overwritten, or silently removed.

### IR-03 Application outage

Given FleetWise is unavailable during dispatch,
When the continuity procedure is invoked,
Then dispatch uses the approved offline log,
And unique temporary references are assigned,
And records are reconciled after recovery without duplicate jobs.

## Backup and restore scenarios

### B-01 Backup creation

Given known control totals and current local state,
When a backup is exported,
Then a JSON file is downloaded,
And its envelope identifies FleetWise format, version, export time, and state,
And it is stored in the approved test location.

### B-02 Valid restore

Given a verified compatible backup and a disposable test profile,
When restore is performed,
Then schema validation succeeds,
And collections and control totals match the backup,
And the revision advances,
And a page reload retains restored state.

### B-03 Invalid restore is safe

Given malformed JSON, wrong format, unsupported version, or missing state,
When restore is attempted,
Then a clear error is shown,
And current state remains usable,
And no partial collection replacement occurs.

### B-04 Separate storage domains

Given FleetWise uses both primary fleet state and operations state,
When backup coverage is tested,
Then the tester identifies which export covers which domain,
And no single-file full-recovery claim is accepted without proving both domains.

## Accessibility scenarios

### U-01 Keyboard-only operation

Given the user does not use a pointer,
When navigating primary routes, tabs, tables, dialogs, forms, and actions,
Then every operable control is reachable in a logical order,
And focus is visible,
And no keyboard trap occurs,
And closing a dialog returns focus to a sensible trigger.

### U-02 Names, labels, and errors

Given a screen reader is active,
When forms and icon buttons are explored,
Then controls have meaningful accessible names,
And required fields have labels,
And validation errors are announced,
And errors identify the affected field and correction.

### U-03 Status without color

Given color perception is unavailable,
When warning, danger, success, and selected states are reviewed,
Then each state also has text, icon, shape, or semantic indication,
And no decision depends on color alone.

### U-04 Zoom and responsive layout

Given browser zoom is 200 percent and a narrow viewport is used,
When core workflows are exercised,
Then content reflows without loss of actions,
And horizontal table scrolling does not hide context permanently,
And dialogs remain operable without two-dimensional page scrolling.

## Exit criteria

- Every critical and high-risk scenario passes on the supported browser set.
- No open defect permits dispatch of a blocked vehicle or ineligible driver.
- No open defect permits over-receipt, negative stock, or duplicate committed imports.
- No open defect loses a claim, financial, compliance, or audit transition.
- Backup restore is proven in an isolated profile.
- Keyboard, labels, errors, focus, zoom, and status semantics meet the agreed accessibility baseline.
- Known demonstrative or disabled actions are clearly disclosed.
- Release sign-off names operations, safety, finance, and technical reviewers appropriate to scope.
