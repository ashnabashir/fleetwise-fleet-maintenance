# Dispatch and insurance claims operator runbook

## Purpose and operating boundary

This runbook gives dispatchers, fleet managers, and claim coordinators a controlled way to use FleetWise.
It covers assignment decisions, handoffs, incident capture, insurance coverage checks, and claim progression.
FleetWise is browser-local, so each instruction assumes one controlled workstation and one current browser profile.
The application does not contact drivers, insurers, brokers, repairers, or emergency services.
An on-screen status is operational evidence, not proof that an external party received a message.
Do not enter secrets, unmasked license numbers, medical facts, payment-card data, or unnecessary personal details.
Use neutral driver identifiers and store sensitive source material in the organization's approved record system.
Jurisdictional reporting deadlines and legal hold requirements remain external policy inputs.

## Roles and separation of duties

- The dispatcher creates jobs, proposes assignments, confirms availability, and records operational handoffs.
- The fleet manager decides whether warnings can be accepted and whether a vehicle remains in service.
- The safety lead controls emergency response, post-incident restrictions, and return-to-service authorization.
- The claim coordinator opens claims, checks policy linkage, tracks adjuster activity, and reconciles payments.
- Finance confirms reserves, deductibles, recoveries, and final cost treatment.
- A viewer may inspect records but must not be relied on as an approval authority.
- Local role labels improve workflow clarity but do not prevent someone with browser access from changing local data.
- For material assignments and claim payments, retain independent approval outside FleetWise.

## Dispatch field definitions

- `Reference` is the organization's unique job or trip identifier.
- `Starts at` is the earliest time the assigned vehicle and driver are committed.
- `Ends at` is the expected release time, including unloading and return activity.
- `Origin` is the dispatch start site, not a free-form place to store contact details.
- `Destination` is the operational endpoint or route label.
- `Distance km` is the planned trip distance used for capacity, service, and cost planning.
- `Payload kg` is cargo weight excluding the vehicle and must come from an approved source.
- `Required vehicle types` lists acceptable classes: van, truck, car, or specialty.
- `Required license class` is the minimum configured class, not a legal determination by the application.
- `Required endorsements` lists exact capabilities such as air brakes.
- `Priority` expresses scheduling urgency and must not override a blocking safety control.
- `Status` follows unassigned, assigned, en-route, completed, or cancelled.
- `Vehicle` and `driver` are absent until an assignment passes validation.
- `Notes` should contain dispatch-relevant facts only and must not become a shadow personnel file.

## Start-of-shift dispatch review

1. Confirm the workstation date, time, and time zone before reviewing today's jobs.
2. Verify that the expected browser profile is open and that no stale test session is being used.
3. Review active vehicles for out-of-service, retired, or otherwise unavailable status.
4. Review open safety defects and inspection failures before considering any assignment.
5. Review compliance findings for missing or expired registration, insurance, inspection certificates, and permits.
6. Treat each missing or expired blocking document as an operational hold.
7. Review stop-drive recall exposure and keep affected vehicles unassigned.
8. Review preventive maintenance that is overdue or likely to fall due during the proposed trip.
9. Review driver status, license expiration, license class, endorsements, and required training.
10. Review jobs already assigned or en-route so overlapping commitments are visible.
11. Confirm that overnight changes are reflected in the local browser state.
12. If the workstation was restored or reset, compare a known control total before dispatching.
13. Record the shift reviewer and completion time in the approved shift log.

## Create and validate a dispatch job

1. Obtain the job reference, time window, route, distance, payload, and equipment requirements.
2. Search existing jobs for the reference before creating a new record.
3. Resolve duplicate references outside FleetWise before proceeding.
4. Enter start and end timestamps using the operating location's agreed time zone.
5. Ensure the end is later than the start and includes realistic turnaround time.
6. Select every acceptable vehicle type rather than selecting a preferred type only.
7. Enter payload only when the weight is known; do not use zero to mean unknown.
8. Enter the minimum license class and each required endorsement exactly as configured.
9. Set priority from documented service commitments.
10. Add concise notes for constraints that are not represented by structured fields.
11. Leave the job unassigned until vehicle and driver readiness are confirmed.
12. Recheck the source request against the saved record.

## Assign a vehicle and driver

1. Select an active vehicle of an allowed type.
2. Confirm capacity from the authoritative vehicle specification when payload is present.
3. Select an active driver with the required license and endorsements.
4. Review the full validation result before accepting the assignment.
5. A vehicle overlap is blocking because one asset cannot serve concurrent active jobs.
6. A driver overlap is blocking because one driver cannot serve concurrent active jobs.
7. A vehicle-status failure is blocking even if the vehicle appears physically available.
8. A vehicle-type failure is blocking because suitability is part of the job contract.
9. A license or endorsement failure is blocking and cannot be waived in the application.
10. A capacity failure is blocking when configured vehicle capacity is below payload.
11. Never shorten a job window merely to bypass an overlap.
12. Correct the source job, choose another resource, or escalate the unmet requirement.
13. After assignment, confirm that both vehicle and driver identifiers appear.
14. Communicate the assignment through the organization's approved dispatch channel.
15. Record external acknowledgement separately because FleetWise does not deliver messages.

## Dispatch exception matrix

- If no active vehicle fits, keep the job unassigned and escalate capacity or subcontracting.
- If a vehicle is out of service, do not change status solely to satisfy the assignment.
- If documents are missing, place the vehicle on hold until valid replacement evidence is reviewed.
- If a license expires during the job window, treat the driver as ineligible unless policy explicitly proves otherwise.
- If required training is absent or expired, use another driver.
- If planned distance will cross a service threshold, consult maintenance before assignment.
- If the trip conflicts with a maintenance booking, resolve ownership of the time slot before dispatch.
- If payload is unknown, obtain it when capacity is material; do not invent a nominal weight.
- If an urgent job has no compliant assignment, urgency does not convert a blocking condition to a warning.
- If local state differs from the dispatch source, stop and establish which record is current.
- If a duplicate job was created, cancel the unused record with a reason; do not silently repurpose it.
- If a job is cancelled after departure, follow the incident-safe recall procedure and preserve the original assignment.

## En-route and completion controls

1. Change a job to en-route only after departure is confirmed through an approved channel.
2. Record material route or timing changes without overwriting the planned time window.
3. For a breakdown, collision, cargo issue, or compliance stop, invoke the incident procedure.
4. Do not mark an interrupted trip completed to remove it from the active queue.
5. At return, verify driver and vehicle identity against the original assignment.
6. Capture the ending odometer through the meter or approved return workflow.
7. Investigate a non-increasing odometer rather than forcing a lower value.
8. Confirm cargo or service handoff using the external proof required by the business.
9. Mark the job completed only when operational custody has ended.
10. Release the vehicle only after defects, damage, and compliance exceptions are assessed.
11. Preserve cancellation reasons and who authorized the cancellation.
12. Review late completions for overlap impact on subsequent jobs.

## Dispatch audit expectations

- Each job should have a unique reference and traceable source request.
- Assignment evidence should identify the selected vehicle and driver.
- Blocking validation results should never be represented as accepted warnings.
- Status changes should have a plausible chronological order.
- Cancelled jobs should retain the reason and authorization evidence.
- Shift review should reconcile unassigned, assigned, en-route, completed, and cancelled totals.
- Active jobs should not share a vehicle or driver during overlapping intervals.
- Vehicles with blocking compliance findings should have no active assignment.
- Stop-drive recall vehicles should have no active assignment.
- Audit review should distinguish application history from external communication records.

## Dispatch troubleshooting

- If an assignment is rejected, read every conflict because several controls can fail at once.
- If a vehicle overlap seems wrong, inspect all non-completed and non-cancelled jobs around both timestamps.
- If a driver overlap seems wrong, check time-zone conversion and end-time assumptions.
- If license comparison seems unexpected, verify that class codes follow one organizational ordering convention.
- If an endorsement is reported missing, compare spelling and capitalization with the driver record.
- If capacity is not checked, confirm that both job payload and configured vehicle capacity are present.
- If changes disappear after closing the browser, verify the correct browser profile and local-storage policy.
- If demo records reappear, investigate a reset, schema mismatch, parse failure, or use of another profile.
- If a page shows data that cannot be edited or persisted, treat it as demonstrative and use the authoritative system.

## Immediate incident intake

1. Protect life and scene safety before interacting with FleetWise.
2. Contact emergency services and the organization's response lead when required.
3. Tell the driver not to admit liability or speculate in the operational record.
4. Record the event time, vehicle identifier, general location, and concise factual description.
5. Record whether injuries, third-party property, cargo, towing, fire, or hazardous materials are involved.
6. Avoid medical detail beyond the minimum operational classification.
7. Restrict or remove the vehicle from service when safe operation is uncertain.
8. Preserve inspection, dispatch, telematics, fuel, work-order, and meter records related to the event.
9. Open a downtime event using accident or other appropriate category.
10. Link corrective work when defects or damage require repair.
11. Notify the claim coordinator through the approved channel.
12. Apply any legal hold outside FleetWise to source documents and communications.

## Insurance policy field definitions

- `Number` is the policy identifier; mask it in broad exports when policy requires.
- `Provider` is the issuing insurer, not the broker unless they are the issuer.
- `Starts at` and `ends at` define the policy coverage period.
- `Coverage type` is liability, collision, comprehensive, cargo, or roadside.
- `Vehicle IDs` identify specifically endorsed assets.
- `Limit` is the recorded coverage limit and must use the policy currency.
- `Deductible` is the retained amount applicable to the recorded coverage.
- `Annual premium` is planning data and not a claim payment.
- `Status` is draft, active, expired, or cancelled.
- `Broker email` is optional and should use an approved business contact.

## Claim field definitions

- `Policy ID` links the claim to the proposed responding policy.
- `Vehicle ID` identifies the fleet asset involved.
- `Incident ID` links the operational event when one exists.
- `Occurred at` is the incident time, not the time data entry began.
- `Reported at` is when notice was first provided to the insurer.
- `Description` is a factual summary without unsupported conclusions.
- `Claimed amount` is the amount submitted or expected to be submitted.
- `Deductible` is copied from the applicable coverage and verified for this event.
- `Reserve amount` is the approved expected insurer exposure.
- `Paid amount` is confirmed insurer payment, not a promise or estimate.
- `External reference` is the insurer or adjuster claim number.
- `Documents` contains references to approved evidence, not embedded secrets.
- `Adjuster` should use a business identifier and avoid unnecessary personal details.

## Coverage assessment before submission

1. Select the policy that matches the loss type.
2. Confirm the policy status is active.
3. Confirm the involved vehicle is endorsed on the policy.
4. Confirm the occurrence is not before the policy start.
5. Confirm the occurrence is not after policy expiration.
6. Compare the loss type with recorded coverage type.
7. Verify limit and deductible against the source policy.
8. Record every failed coverage reason rather than deleting an inconvenient policy record.
9. Escalate ambiguity to the broker or insurer; FleetWise does not determine legal coverage.
10. Do not delay mandatory notice while waiting for a final coverage opinion.

## Open and submit a claim

1. Create the claim in draft status.
2. Link the correct policy, vehicle, and incident.
3. Enter occurred and reported timestamps from reliable sources.
4. Write a concise description separating observations from allegations.
5. Enter a positive claimed amount based on documented estimates.
6. Enter the applicable deductible and initial reserve separately.
7. Attach or reference the evidence list required by policy.
8. Review the record for unnecessary personal or medical content.
9. Obtain the required internal review before submission.
10. Transition draft to submitted only when description is nonblank and claimed amount is positive.
11. Record the insurer reference and adjuster after acknowledgement.
12. Preserve the submission receipt in the approved document repository.

## Claim lifecycle controls

- Draft may move only to submitted.
- Submitted may move to investigating or denied.
- Investigating may move to approved or denied.
- Approved may move only to paid.
- Denied may move only to closed.
- Paid may move only to closed.
- Closed is terminal in the normal workflow.
- Approval requires a positive reserve.
- Payment requires a positive paid amount.
- Payment cannot exceed the recorded reserve.
- A changed estimate should update the reserve through approved review before payment.
- Do not skip statuses to make the queue look current.

## Claim financial review

1. Reconcile claimed amount to repair, cargo, towing, and other supported estimates.
2. Reconcile reserve changes to insurer or internal approval evidence.
3. Reconcile paid amount to a bank or insurer remittance record.
4. Confirm the deductible is not counted twice in the cost ledger.
5. Review the calculated net cost, which is unpaid claimed amount plus deductible.
6. Investigate any result that appears inconsistent with organizational accounting policy.
7. Allocate uninsured and deductible costs to the approved vehicle and cost center.
8. Do not record expected recoveries as received cash.
9. Close only after payment, denial, or withdrawal is documented and all costs are reconciled.

## Claim exception handling

- If no policy appears active, submit notice to the responsible insurance contact and record the coverage exception.
- If the vehicle is not endorsed, verify fleet schedules and endorsements before assuming no coverage.
- If the incident date is disputed, preserve all candidate timestamps and escalate.
- If the claimed amount is not known, keep the claim in draft while meeting external notice obligations separately.
- If the insurer denies directly from submitted, capture the denial reason before closing.
- If a payment exceeds reserve, update and approve the reserve before recording payment.
- If a duplicate claim exists, identify the surviving record and cross-reference the duplicate.
- If repair costs continue after payment, reopen only through the organization's exception process because normal status is terminal.
- If evidence includes sensitive content, store it in the approved repository and retain only a controlled reference.
- If the browser state is lost, reconstruct only from authoritative source records and mark the reconciliation.

## Claim audit expectations

- Every submitted claim has a description and positive claimed amount.
- Every approved claim has a positive reserve.
- Every paid claim has a positive payment not exceeding reserve.
- Claim status follows the allowed transition graph.
- Occurrence date falls within the assessed policy period or has a documented coverage exception.
- Vehicle endorsement was checked and the result retained.
- External claim reference and submission evidence are available when issued.
- Financial values reconcile to insurer and accounting records.
- Closure reason is explicit for denied, paid, withdrawn, or otherwise resolved matters.
- Sensitive source evidence remains outside broad operational exports.
