# Incident response, recovery, accessibility, and release runbook

## Purpose

This runbook governs operational incidents, local-data recovery, accessibility verification, and release decisions.
It complements domain workflows with controls for conditions in which normal operation cannot be trusted.
The application is a local-first demonstration and does not provide centralized availability, authentication, immutable logs, or automatic off-device backup.
Production adoption requires those controls to be supplied by an approved platform and operating process.

## Incident severity model

- Severity 1 is imminent safety harm, active unauthorized disclosure, or fleet-wide loss of dispatch control.
- Severity 2 is a blocked critical workflow, material data corruption, incorrect compliance release, or major financial-control failure.
- Severity 3 is degraded operation with a documented safe workaround and limited data impact.
- Severity 4 is cosmetic, informational, or low-impact behavior with no control failure.
- Severity reflects business impact, not how difficult the technical fix appears.
- Any defect that can assign an unsafe vehicle is Severity 1 until containment proves otherwise.
- Any suspected sensitive-data exposure is handled under the organization's privacy response process.

## Incident roles

- The incident commander sets severity, scope, owners, cadence, and closure criteria.
- The operations lead protects dispatch continuity and validates fleet impact.
- The safety lead controls vehicle restrictions and return-to-service decisions.
- The data custodian protects backups, exports, evidence, and chain of custody.
- The technical lead investigates application, browser, build, and storage behavior.
- The communications lead provides approved updates without speculation.
- The scribe maintains timestamps, decisions, hypotheses, actions, and outcomes.
- One person may hold several roles in a small team, but decision ownership must remain explicit.

## First 15 minutes

1. Protect people, vehicles, cargo, and the environment before preserving application convenience.
2. Record detection time, detector, affected workflow, and observed behavior.
3. Assign an incident reference that contains no personal data.
4. Declare an initial severity and incident commander.
5. Stop the affected mutation workflow when continued use may worsen data.
6. Preserve the current browser profile and avoid reset, clear, import, or restore.
7. Capture the route, visible message, build identifier, browser, and operating system.
8. Record the last known successful operation and the first known failure.
9. Determine whether impact is one record, one browser profile, one workstation, or broader.
10. Switch critical operations to the approved continuity log when trust is insufficient.
11. Notify required safety, privacy, finance, or compliance owners.
12. Set the next update time even when the cause is unknown.

## Evidence preservation

- Export a backup only if export itself is believed safe and does not alter state.
- Preserve the original downloaded file unchanged.
- Compute and retain a checksum using an approved evidence tool outside FleetWise.
- Capture screenshots that avoid unrelated personal or sensitive information.
- Record local times with time-zone offset and, where possible, UTC.
- Preserve source CSVs, report exports, and external acknowledgements.
- Preserve browser and application console evidence through approved technical procedures.
- Do not paste credentials, tokens, full policy numbers, or personal data into the incident log.
- Work on copies when validating a suspect backup.
- Record who collected each artifact, when, from which workstation, and where it is stored.
- Do not promise immutability for the application's browser-local audit history.

## Operational containment

- For dispatch-control failure, freeze new assignments and use the controlled offline board.
- For compliance misclassification, hold affected vehicles until source documents are manually verified.
- For inventory corruption, stop receipts, issues, returns, and counts at affected locations.
- For cost or budget corruption, stop export and downstream posting.
- For claim-state corruption, stop transitions and reconcile with insurer correspondence.
- For integration duplication, pause the source feed and preserve fingerprints and run IDs.
- For suspected unauthorized access, secure the workstation and follow device response policy.
- For accessibility regression blocking a user, provide an equivalent staffed path without removing the defect priority.
- Containment changes must be reversible or explicitly authorized.

## Offline dispatch continuity

1. Open the approved offline dispatch log.
2. Assign a unique temporary reference with incident prefix.
3. Record job window, origin, destination, vehicle, driver, and authorizer.
4. Manually verify vehicle status, safety defects, recalls, and blocking documents.
5. Manually verify driver license, endorsement, training, and current assignment.
6. Use a second person to check overlapping resource commitments.
7. Record departure, material updates, return, and end meter.
8. Keep the offline log access-controlled.
9. After recovery, search for preexisting records before entering each temporary job.
10. Reconcile one record at a time and cross-reference temporary and final IDs.
11. Compare status counts and active assignments before declaring continuity data complete.

## Data integrity triage

1. Identify expected control totals before querying details.
2. Count vehicles, active jobs, claims by status, open orders, stock balances, documents, and ledger entries as relevant.
3. Compare visible totals with the latest known good export or source system.
4. Check for duplicate IDs, duplicate source references, and repeated import fingerprints.
5. Check for missing collections or an unexpected empty-state reset.
6. Check chronology of meter, claim, document, and movement records.
7. Check stock invariants: nonnegative on hand, reserved, and on order; reserved no greater than on hand.
8. Check financial invariants: nonnegative budget inputs and allocations equal source amounts.
9. Check compliance invariants: missing or expired blocking kinds remain holds.
10. Check claim transitions against the allowed lifecycle.
11. Classify data as trusted, suspect, or confirmed corrupt.
12. Do not repair confirmed corruption in the only available copy.

## Common incident patterns

### Unexpected demo or empty state

- Verify the browser profile and application origin.
- Determine whether local storage was cleared by policy, user action, privacy mode, or schema fallback.
- Record both FleetWise storage domains because fleet and operations data are separate.
- Do not continue entering live-like records until recovery source is identified.

### Duplicate imported records

- Stop further imports from the same source.
- Compare batch fingerprint, filename, references, counts, and commit status.
- Identify downstream meter, fuel, or report effects.
- Prefer a tested restore or controlled correction over bulk manual deletion.

### Incorrect meter chronology

- Quarantine the suspect reading and its source file.
- Compare earlier and later readings, source references, units, and telematics offsets.
- Recompute maintenance impact before releasing affected schedules.
- Preserve supersession relationships if a correction is created.

### Inventory balance mismatch

- Freeze affected part and location.
- Reconcile opening quantity plus movements to recorded on hand.
- Compare reserved work, submitted orders, receipts, and physical count.
- Use an adjustment only after the cause and approval are documented.

### Incorrect compliance release

- Return the vehicle to hold.
- Verify document kind, vehicle link, issue date, expiration, and replacement task.
- Review dispatches made during the incorrect release period.
- Escalate regulatory reporting based on jurisdictional policy.

## Eradication and recovery decision

- Remove the cause before restoring data, or the recovered state may be corrupted again.
- Confirm the target build and browser environment are trusted.
- Choose the newest verified backup before the corruption point.
- Identify transactions that occurred after that backup.
- Decide whether to restore, manually reconcile, or rebuild in a new profile.
- Obtain incident-commander and data-owner approval for destructive recovery.
- Preserve the pre-recovery profile until closure.
- Document expected recovery point and expected data loss window.

## Backup operating procedure

1. Schedule backups based on acceptable recovery point, not convenience.
2. Export primary fleet data using its supported settings or data-center workflow.
3. Export operations data using the operations backup workflow when applicable.
4. Name files with application, data domain, UTC date, and environment.
5. Do not put customer, driver, or vehicle identity in filenames.
6. Store files in an approved encrypted location separate from the workstation.
7. Restrict access to designated custodians.
8. Record file size, export time, domain, schema or envelope version, and custodian.
9. Verify the file parses as JSON without editing it.
10. Verify expected format and version fields.
11. Compare collection counts and key totals to the live state.
12. Periodically restore a copy into an isolated test profile.
13. Apply retention and disposal policy to expired backups.
14. Treat every backup as sensitive operational data.

## Operations backup envelope

- `format` must be `fleetwise-operations`.
- `version` must be `1` for the current restore path.
- `exportedAt` records when the file was created.
- `state` contains schema version, revision, and operations collections.
- Restore validates format, version, presence of state, schema version, and collection array shape.
- Current implementation does not prove a cryptographic checksum in the exported envelope.
- Current implementation does not migrate unsupported schema versions.
- Current implementation replaces operations state after validation and increments revision.
- A separate fleet-data export may be required for complete recovery.

## Restore rehearsal

1. Use a disposable browser profile with no needed data.
2. Record the profile and starting empty-state totals.
3. Copy the backup into a restricted rehearsal location.
4. Confirm filename, file size, expected domain, and checksum.
5. Open the application build intended for recovery.
6. Import the file through the matching restore workflow.
7. Confirm a success message appears.
8. Reload the page and verify state persists.
9. Compare every collection count to the recorded backup inventory.
10. Sample vehicles, work, inventory, compliance, ledger, reports, and profiles.
11. Recompute at least one derived result rather than trusting displayed totals.
12. Confirm no records from another data domain were assumed to be present.
13. Record duration, defects, and achieved recovery point.
14. Delete the rehearsal profile and test copy according to policy.

## Failed restore handling

- Malformed JSON should produce an error and leave current data usable.
- Wrong format should be rejected.
- Unsupported version should be rejected.
- Missing state should be rejected.
- Missing or non-array required collections should not be accepted as a valid complete restore.
- A restore failure must not trigger a reset as a workaround.
- Do not edit the backup in place to force acceptance.
- Preserve the error, file checksum, and application build for investigation.
- Escalate migration needs to engineering with a copy sanitized only through approved methods.

## Recovery verification

1. Verify route navigation and application startup.
2. Verify active vehicle and open-work control totals.
3. Verify dispatch conflicts still block invalid assignments.
4. Verify stock invariants and sample movement chains.
5. Verify open purchase orders and received quantities.
6. Verify budgets and allocation totals.
7. Verify missing and expired compliance holds.
8. Verify renewal links and recall exposure.
9. Verify claim statuses and financial values.
10. Verify import fingerprints and run outcomes.
11. Verify saved report definitions and export a non-sensitive test report.
12. Verify local profiles and active-profile selection.
13. Verify page reload retains the recovered state.
14. Obtain functional-owner sign-off before returning to normal operation.

## Incident closure

- Confirm containment is removed only after recovery verification.
- Reconcile all offline transactions into authoritative records.
- Record data loss, duplicate risk, and unresolved limitations.
- Link corrective actions to owners and due dates.
- Update runbooks when the response exposed a procedural gap.
- Retain evidence according to incident, legal, privacy, and financial policy.
- Hold a review focused on controls and system behavior rather than blame.
- Close only when operations, safety, data, and technical owners accept residual risk.

## Accessibility operating standard

FleetWise workflows must be usable without relying on pointer precision, color perception, or visual layout alone.
Operators must be able to identify fields, errors, status, and consequences with assistive technology.
Accessibility defects affecting safety, compliance, backup, or destructive confirmation receive workflow-impact severity.
An alternative process may reduce immediate impact but does not make the product behavior acceptable.

## Keyboard verification

1. Start at the browser address bar and use keyboard input only.
2. Tab through global navigation in a predictable order.
3. Confirm the current route is identifiable without color alone.
4. Open every route used by the release.
5. Traverse tabs with the supported keyboard behavior.
6. Reach search, filters, tables, row actions, pagination, and primary actions.
7. Open each modal from its trigger.
8. Confirm focus moves into the modal.
9. Confirm focus does not move to obscured page controls.
10. Complete and cancel forms without a pointer.
11. Confirm Escape behavior where supported and never rely on it as the only close method.
12. Confirm closing returns focus to the trigger or a logical successor.
13. Verify destructive actions cannot be triggered accidentally by traversal.
14. Record any custom control that lacks native keyboard semantics.

## Screen-reader verification

1. Use at least one supported screen reader and browser combination.
2. Verify the page has one meaningful primary heading.
3. Verify navigation landmarks and route labels.
4. Verify tabs announce role, name, and selected state.
5. Verify form controls announce label, required state, value, and hint where needed.
6. Verify icon-only buttons announce their action.
7. Verify tables announce headers and preserve header-to-cell relationships.
8. Verify status changes use an appropriate live announcement without excessive repetition.
9. Verify validation errors are announced and associated with the field.
10. Verify modal name, description, and modal state.
11. Verify empty states communicate both condition and next action.
12. Verify decorative icons do not add noisy duplicate names.

## Visual and cognitive verification

- Text and interactive controls must meet the agreed contrast baseline.
- Visible focus must remain clear over every background.
- Status must include readable text and not rely solely on hue.
- Error messages must explain correction rather than only state invalidity.
- Date, time, distance, quantity, and currency units must be explicit.
- Destructive and irreversible actions must state consequence.
- Long tables must retain headers or context while scrolling.
- At 200 percent zoom, primary actions and validation messages remain reachable.
- At narrow width, content reflows without clipping essential controls.
- Motion must not be required to understand progress or status.
- Terminology should remain consistent across navigation, forms, and reports.

## Accessibility exception handling

- If focus is lost after a dialog closes, record trigger, route, and next focus position.
- If an error is visual only, block release for forms controlling safety or destructive actions.
- If a custom widget fails keyboard use, prefer a native equivalent in remediation.
- If a table becomes unreadable at zoom, provide structured cards or controlled horizontal scrolling with context.
- If an icon lacks a name, add a concise action label rather than exposing the icon filename.
- If a status is color-only, add status text and semantic state.
- Do not instruct disabled users to use a pointer or different ability as a workaround.

## Release preparation

1. Define release scope, target build, supported browsers, and data assumptions.
2. List changed workflows and the business controls they affect.
3. Identify migrations, storage-key changes, schema changes, and seed changes.
4. Confirm whether backups from the prior release remain restorable.
5. Freeze acceptance inputs and expected results.
6. Run repository lint, type checking, tests, build, sensitive-data scan, and repository verification.
7. Review every failure rather than rerunning until green.
8. Run targeted acceptance for each changed workflow.
9. Run critical regression for dispatch, compliance, inventory, claims, backup, and roles.
10. Complete accessibility checks on changed components and critical paths.
11. Review user-facing limitations and disabled demonstration actions.
12. Prepare rollback trigger, artifact, owner, and communication.

## Release verification matrix

- Startup: application loads without console-blocking errors.
- Routing: every primary route opens directly and through navigation.
- Persistence: a safe mutation remains after reload.
- Isolation: fresh profile begins in the documented state.
- Dispatch: overlap, status, license, endorsement, type, and capacity blocks work.
- Claims: transition graph and financial validations work.
- Inventory: reserve, issue, return, receipt, and count preserve invariants.
- Purchasing: partial receipt and over-receipt controls work.
- Finance: allocations preserve source total and budgets calculate availability.
- Compliance: missing, expired, due-soon, renewal, and recall states work.
- Integration: counts and duplicate fingerprint controls work.
- Reporting: filters, definitions, zero-distance behavior, and export totals work.
- Access: role matrix is accurate and local-only limitation is visible.
- Backup: valid restore succeeds and invalid restore preserves current data.
- Accessibility: keyboard, focus, names, errors, status, zoom, and reflow pass.
- Privacy: no real secrets or personal data exist in seed, logs, screenshots, or packaged output.

## Command verification

- `npm run lint` must exit successfully.
- `npm run typecheck` must exit successfully.
- `npm run test` must complete with all expected tests passing.
- `npm run build` must produce a successful production build.
- `npm run scan` must report no unreviewed sensitive-data findings.
- `npm run verify:repo` must satisfy repository checks.
- `npm run verify` must pass the combined quality gate.
- Generated dependencies and build output are not evidence of authored source quality.
- Record command, timestamp, environment, exit status, and relevant summary.

## Release-blocking conditions

- A blocked vehicle or ineligible driver can be assigned.
- A stop-drive recall or expired blocking document fails to hold a vehicle.
- Claim status or payment validation can be bypassed.
- Stock can become negative or reserved can exceed on hand.
- Receipt can exceed the outstanding purchase quantity.
- Allocation loses or invents money beyond defined rounding.
- Duplicate import can be committed.
- Backup restore corrupts existing state after rejecting a file.
- A critical workflow is inaccessible by keyboard or lacks understandable errors.
- Sensitive data or secrets appear in the release package.
- The build or required quality command fails.
- A known limitation is represented as a working production control.

## Sign-off record

- Record release identifier and source revision.
- Record build artifact and verification environment.
- Attach command summaries and acceptance execution IDs.
- List open defects with severity, owner, workaround, and due date.
- State the tested backup and rollback artifact.
- Obtain operations approval for dispatch and continuity.
- Obtain safety or compliance approval for holds and renewals.
- Obtain finance approval for inventory, claims, allocation, and reports.
- Obtain technical approval for build, persistence, recovery, and privacy.
- Record the final go, no-go, or conditional decision with timestamp.

## Post-release checks

1. Open the released build in a fresh supported browser profile.
2. Confirm route loading and build identity.
3. Run a fictional valid dispatch and one blocked dispatch.
4. Confirm compliance holds and inventory invariants.
5. Export and inspect a non-sensitive test backup.
6. Review browser errors and user-reported accessibility barriers.
7. Compare expected local storage behavior after reload.
8. Keep the rollback owner available for the agreed observation period.
9. Document findings and close the release only after acceptance.
