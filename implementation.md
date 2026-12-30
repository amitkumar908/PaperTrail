# PaperTrail implementation plan

## Problem and scope

At 9 am an operations lead needs to choose ten of forty open document orders. Staff need a safe way to move one order and see who changed it. A customer needs a private status check for one reference. Product thinking and working quality each carry 30% of the evaluation, learning and communication each carry 20%.

Build a local Next.js App Router application in this root, using strict TypeScript, React, Prisma, SQLite, npm and Vitest. Use local system fonts and CSS. At this scale reading the small order set once to calculate deadlines, duplicates and rank is easier to explain than maintaining derived columns. One process and a local file suit a single-machine demo. Multiple server instances or sustained overlapping writes would justify a shared database such as PostgreSQL. Multi-user deployment needs authenticated staff, authorization on every internal endpoint and trusted actor identity.

## Request flow and files

```text
Staff list / queue -> GET orders -> Prisma reads SQLite -> derive urgency and rank -> staff UI
Staff detail -> GET reference -> SQLite snapshot of orders and indexed events -> detail dialog
Staff action -> POST actions -> validate -> Prisma transaction [read, transition, update, append]
                                        -> return reference/version -> reload detail and list
Customer form -> POST track -> validate -> Prisma matches both values -> safe projection -> form
Server BUSINESS_DATE --------------------> calendar, ranking inputs and transition stageSince
```

- `app/` holds page entry points, CSS and route handlers. `components/` holds the interactive staff workspace, detail and customer lookup.
- `lib/` holds domain types and labels, calendar math, transitions, priority, server date configuration, validation and database operations.
- `prisma/` holds schema and checked-in migrations. `orders.json` is the supplied snapshot. Setup scripts generate the client, deploy migrations and import missing records.
- `tests/` holds focused fixtures, pure tests and handler/database integration tests. README and DEMO cover setup, a Prisma exercise, decisions and the recording.

## Data model and invariants

Order uses reference as unique primary key, normalized email, customerName, service, receivedOn, stage, stageSince, optional neededBy, heldFrom, holdReason and integer version (initially zero). OrderEvent uses an increasing integer id, indexed (order reference, id), action, old/new stage, actor, UTC timestamp and hold context. Imported records represent snapshots. An empty event list means no changes recorded here. Idempotent import inserts missing references without replacing edits. Keep the supplied JSON byte content inside its code fence intact.

Represent calendar days as validated YYYY-MM-DD. Add days using UTC calendar arithmetic. Day one is the first Monday–Friday strictly after receipt, including weekday holidays. Service durations are 10/7/3 working days for police certificate/apostille/fingerprint. Hold and requested date leave that estimate intact. Central server configuration defaults to 2027-01-11 and validates an optional BUSINESS_DATE. Stage changes take this day as stageSince. Audit timestamps use the server's actual instant.

Forward transitions are RECEIVED → DOCS_CHECKED → SUBMITTED → ISSUED → DELIVERED. Each of the first four stages may enter ON_HOLD with a trimmed reason and its source stage. The sole action on a hold restores a valid source stage and clears active hold fields. Preserve its prior reason in the event, including null for the legacy case. Delivered is terminal. In one transaction check persisted state and version, calculate the destination, update conditionally, increment version and append one event. On a stale version return conflict and offer reload. A failed event must roll back the update.

## Algorithms and product choices

Delivered has its own status. Other orders are late before today, at risk from today through two following working days inclusive, on track thereafter. A duplicate candidate shares normalized email, service and receipt day. Keep each reference independently actionable and show its peer.

For each open order choose the earliest service deadline, requested date or (while held) stageSince plus two working days. Break within-order ties by hold, request, service. Rank by trigger day, oldest stageSince, reference ascending and take ten. Explain the winning trigger and a next action. Show urgency separately. An old hold can crowd out actionable cases. Ask the lead when a recorded follow-up should defer it. Recalculate on read and after changes.

## Contracts, workflow and failure handling

| Endpoint | Input | Success |
| --- | --- | --- |
| GET /api/orders | optional stage and urgency (AND), or scope=queue on its own | effective date, global counts and internal rows or ranked global queue |
| GET /api/orders/[reference] | reference | internal order detail with stageSince, warnings, hold context and history in event sequence |
| POST /api/orders/[reference]/actions | action, actor, expectedVersion, reason for hold only | updated version and reference, then UI reloads list, queue and history |
| POST /api/track | only reference and email, normalized together | allowlisted reference, service, stage/progress, next step, estimated due date and customer-safe status |

Reject invalid JSON/shape, extra keys, invalid filters, blank or oversized text, bad version and destination overrides (400). Unknown internal order or failed lookup returns 404, with one message for both lookup misses. Illegal workflow and stale writes return 409. Unexpected failures return a generic 500. Use no-store responses. Avoid body logs. Only change state on POST. Staff type an actor for attribution. Internal routes assume a trusted local machine. Keep customer code and payload independent of the staff list.

Implemented response envelopes use HTTP 200 on success and `{error}` on failure. POST requires application/json (415 otherwise). Text limits are 80 characters for actor, 500 for reason, 64 for lookup reference and 254 for email. The list returns `{businessDate, counts, scope, orders}`, with `triggerDate`, `reason` and `nextAction` added to ranked rows. Detail returns `{businessDate, order, history}`. Actions return `{reference, version}`. Tracking returns exactly `{reference, service, progress, nextStep, estimatedDue, status}`.

Staff open Today's 10 or All orders, select a reference, review warnings and history, type a name and apply the named next step, hold or resume. Disable pending controls and handle empty, loading, error and stale views. Global counts and queue ignore list filters. Customers enter two fields and see an estimate, progress and next step. Clear stale results immediately on edits or failed lookup. Use native labeled controls, visible keyboard focus, readable narrow layouts and text status badges.

## Milestones and requirement-to-test checklist

- [x] **1 · Plan** — inspect root, tooling, brief and identity. Commit the plan before scaffolding.
- [x] **2 · Domain** — table-test service calendars, all seed estimates, risk boundaries, Friday/weekend/year changes, changed clock, every allowed transition and invalid moves.
- [x] **3 · Persistence and API** — migrate disposable SQLite and test real handlers with malformed bodies, hold/resume, version collisions, event rollback, reseeding after edits, duplicate preservation, safe tracking keys and combined filters.
- [x] **4 · Operations** — build staff list, totals, filters and detail actions. Exercise empty/error/loading states, refresh and history. Run focused tests.
- [x] **5 · Tracking** — build separate customer form, plain-language status and safe next steps. Verify result clearing and privacy.
- [x] **6 · Morning queue** — rank, explain and act from live global list. Test seed order, ties, 40 orders, short lists, delivery and replacement by eleventh case.
- [x] **7 · Verification and handoff** — test clean copy (npm ci, npm test, npm run dev), restart after edit, lint, typecheck, production build, HTTP and browser smoke including mobile if available. Review files, record actual outcomes and gaps, commit README and DEMO.

Use separate temporary databases and deterministic fixture builders. The baseline oracle is 12 total, 11 open, 4 late, 4 at risk, 3 on track, 1 delivered. Held + late returns PT-1009. PT-1011 takes the last morning slot ahead of PT-1006 because of the 14 Jan request. Review each milestone and commit only its relevant files.

## Estimated human budget and actual work

Estimated 5 h 40 min: plan 25 min, domain 45, database/API 75, operations 60, tracking 30, queue 35, verification and README 50, recording 20. If time is tight, cut decorative styling and optional view conveniences first. Retain integrity, privacy, executable checks and the recording walkthrough. Actual agent time and candidate input will be recorded separately at handoff.

Domain milestone — 20 Vitest cases passed and strict type checking passed on Node 22.14. The raw JSON was extracted directly from the supplied fence.

Persistence milestone — 29 tests passed, including simultaneous requests and rollback on a forced audit failure. Type checking passed. First-run migrate deploy failed on a missing SQLite file on Windows. Creating it in append mode before migration fixed setup without truncating an existing file.

Operations milestone — 32 tests passed, including combined filters, empty results, retry, required staff attribution and refresh after a stale submission. Type checking and lint passed after using Next navigation links.

Tracking milestone — 35 tests, type checking and lint passed. UI tests cover held, late and delivered messages, clearing on edit and miss, and discarding an interrupted lookup response.

Queue milestone — 39 tests, type checking and lint passed. The initial ten match the acceptance order. A delivery promotes PT-1006, duplicate rows retain both references and the 40-order fixture returns exactly ten.

Review checkpoint — The first clean npm install reported eight dependency advisories. The revised lockfile uses Next 16.5.3, Vitest 5.1.2, jsdom 29.1.1 and Vite 7.3.8. Installation reported zero advisories. The updated suite (39 tests), lint and production build passed. An initial browser check exposed an ambiguous filter label. The controls now use explicit label associations. The order table has a separate presentation component.

Keyboard review — Chrome exposed lost focus when the detail dialog unmounted. Closing now returns focus to the reference button or the workspace heading if the row has left the list. A component assertion and a real Enter/Escape check cover the fix. Startup also suppresses Next's generated agent instruction files.

## Verification record

| Check | Observed result |
| --- | --- |
| Clean local clone on Windows, Node 22.14.0, npm 11.2.0 | Began with no node_modules, generated client, build or database. Plain `npm ci` generated the Prisma client. The install reported zero known npm advisories. |
| `npm test` | 39 tests across five files. The disposable database ran the committed migration. No development database appeared during the clean test run. |
| `npm run dev` | Created the database and migrated and imported the 12 supplied references. No manual environment configuration. |
| Restart after changes in the disposable clone | PT-1002 retained version 2, its restored stage and two events. PT-1010 stayed delivered. PT-1006 retained its place in the recalculated top ten. |
| Real Chrome, staff workflow | Verified initial ranking, both filters together, the legacy hold warning, direct actions from the queue, hold/resume history, delivery and replacement. |
| Real Chrome, customer network | Normalized PT-1003 lookup succeeded. Exactly six allowlisted response keys, no-store, two tracking POSTs including the mismatched lookup. Zero calls to the operations API from the customer page. |
| Responsive and keyboard checks | Inspected desktop and mobile layouts. No page overflow at 320, 390, 768, 1024 or 1440 pixels. Enter opens details, Escape closes them and focus returns to the order. |
| `npm run typecheck`, `npm run lint`, `npm run build` | All exited successfully. Production served the three pages and read SQLite. With BUSINESS_DATE=2027-01-14, PT-1003 became Late in both staff and customer responses. |
| Source and submission review | Raw seed text equals the supplied JSON block. Development data retains 12 version-zero orders and zero audit events. Git excludes the brief, local database, dependencies and build. The README Part 2 section is under 200 words. |

### Commit guide

| Commit | What to study |
| --- | --- |
| `3284e84` | The original implementation plan, committed before application code |
| `af4c304` | Calendar and transition rules with the acceptance oracle |
| `816a002` | Prisma schema, migration, importer, versioned transaction and public lookup |
| `e3d6900` | Operations register, filters, detail, history and stale-data recovery |
| `216ba87` | Customer form, result clearing and response privacy |
| `6a7683a` | Morning policy, ties, duplicate prompts and replacement by the eleventh case |
| `3c784ba` | Dependency updates and explicitly labeled filters |
| `228e3d6` | Keyboard focus after a dialog closes, including refreshed lists |

### Handoff

Actual agent wall time was approximately 30 minutes including tool runs and verification. The 5 h 40 min budget above estimates human work including the recording. Staff authentication and follow-up deferral remain product limitations. Verification covered local Windows and Chromium. Candidate-owned items are the new-tool reflection, personal checks and time, narration, recording, GitHub link and submission.

Final application replay — a fresh local clone of commit 228e3d6 passed npm ci, all 39 tests, dev startup, the browser walkthrough and the restart check. Its Git working tree was clean afterward.

## Phase 3 checklist

- [x] Resolve D2/D3 with metrics for the rendered queue, global register cards and filtered result counts.
- [x] Resolve D4 with focus/visibility refresh, same-origin mutation notifications and version-aware draft preservation.
- [x] Add register search, accessible card filters, working-day context and internal detail fields.
- [x] Explain queue triggers and follow-ups, review customer status copy and responsive layouts.
- [x] Run regression tests, typecheck, lint, build and a clean-clone two-tab delivery/restart walkthrough. Verify original data and audit hashes, then update documentation.

### Phase 3 decisions and verification

The register cards use the global counts returned by the API. Queue cards run the same totals function over the rendered selection and use the global open count as denominator. Stage and urgency filtering remain on the server, including the virtual OPEN stage. A trimmed local substring search narrows that result without sending customer names in URLs. Card shortcuts replace both dropdowns and preserve search.

Successful mutations notify same-origin staff tabs. Focus and visibility changes revalidate on return, with closely spaced signals coalesced. Notifications contain no record data. Refreshes retain the current view while fetching, ignore superseded responses and preserve draft text. An edit started on an older version requires review. The server transaction still decides whether a write can commit.

Detail reads one canonical order, matching reference IDs and history in a transaction. The server computes its working-day label using the business date. The queue exposes its existing follow-up date for display and retains its original ranking policy. The customer response still has six allowlisted fields.

| Check | Observed result |
| --- | --- |
| Baseline and final suite | 39 tests passed before changes. 51 passed after changes, including queue population boundaries, filtered totals, card/search interactions, calendar labels, stale responses, synchronization cleanup and version-aware draft recovery. |
| Installation and static checks | Clean temporary local clone passed npm ci, npm test and npm run dev. Strict typecheck and lint passed. Final production build and restart succeeded. |
| Browser delivery | Initial register showed 11 open, 4 late, 4 at risk, 3 on track. Queue showed 10 of 11, 4 late, 4 at risk, 2 on track. After PT-1010 delivery the register showed 12 total and 2 delivered. Both views showed 10 open/selected, 3 late, 4 at risk and 3 on track. PT-1006 entered, PT-1010 left. |
| Other open tabs | An untouched morning tab updated via broadcast. Another tab kept its search, urgency selection and unsent draft, explained the changed order and showed the delivery event. With BroadcastChannel unavailable, focus fetched an updated customer name. |
| Privacy and persistence | Verified delivered, held/late, normalized, empty and mismatched tracking cases in Chrome. Customer requests were limited to the tracking endpoint. Restart preserved one delivery event and two events for the separate hold/resume exercise. |
| Presentation | Reviewed desktop/mobile captures and exercised 320, 390, 768 and 1440 px layouts. A long unbroken customer name and a 500-character hold reason fit the tested detail panel. |
| Integrity | Development database, raw JSON and original audit file hashes matched their pre-change values. Dependencies, lockfile and schema have no changes. README Part 2 contains 166 whitespace-delimited words including its heading. |

For interview review, trace the selected list into its cards in Workspace.tsx, the tab signal in useOrderSync.ts through the version guard in Detail.tsx, and the weekday rules in calendar.ts. Authentication, candidate learning evidence, personal verification time and the recording remain as described in the handoff.

## Phase 4.1 — One transition per open order detail

- [x] Reproduce F1 in production before changing the application.
- [x] Add a failing browser regression and synchronous submission test, then fix the shared detail form.
- [x] Repeat the gesture on independent seed fixtures, verify recovery and persistence, and compare the original files by SHA-256.

**Reproduction and cause.** At `aa89578`, open PT-1006 in All orders, enter a staff name and double-click **Mark as issued**. During a Chrome `dblclick({ delay: 145 })`, the first POST and detail refresh completed before the second pointer release. The button under the pointer now meant **Mark as delivered**. The actor was still filled in. The two `advance` requests carried versions 0 and 1, and both returned 200. SQLite went from Submitted, version 0, with empty history to Delivered, version 2, with both transitions recorded.

Two simultaneous writers using the same version compete for one conditional update. A stale form also gets a 409 when it submits an older version. F1 involved two sequential, individually valid writes initiated by one gesture. The previous 51 tests covered database conflicts and component interactions but never drove a second physical click after the UI received the new version.

**Interaction decision.** Both staff views use the same detail form. Its submit handler now takes a synchronous lock before sending the request. Pending controls are disabled. A rejected request releases the lock and retains the draft, with refresh/review required for an unknown outcome or version conflict. A confirmed write keeps the lock for the lifetime of the open detail, removes the form and focuses a receipt showing the completed transition. The receipt and history stay available across refetches. An intentional second transition requires closing and reopening the order, reviewing its current stage and entering a staff name again.

A debounce duration would depend on device timing. A pending flag alone expires as soon as the request finishes. Filtering mouse click counts alone would leave keyboard and touch paths to handle separately. Ending the edit gives all input methods the same rule. The existing version uniquely identifies the reviewed revision. An additional source-stage field would also have been valid on the accidental second POST. The server continues to validate the input, derive the destination and commit the versioned update and audit event atomically.

### Production regression evidence

Each run began with PT-1006 at Submitted, version 0, with zero events. The verifier first delivers PT-1010 to bring PT-1006 into the queue. It observes pointer releases, captures action requests and responses, and reads SQLite independently. Delay is the Playwright gesture setting.

| Build and gesture | Stage at second pointer release | Accepted POST versions | Persisted result for PT-1006 |
| --- | --- | --- | --- |
| Original, 145 ms | Issued | 0, 1 | Delivered, v2, two events |
| Fixed, 100 / 145 / 195 ms, three fresh runs | Issued each time | 0 each time | Issued, v1, one Submitted → Issued event each time |
| Fixed, 15 ms, first request held until both clicks finished | Submitted | 0 after release | Issued, v1, one Submitted → Issued event |

All four fixed runs also showed **Document issued** in customer tracking, **Confirm the delivery arrangements** in the observing queue, 10 open on the dashboard, 10 of 10 in the queue, and one event after a page reload.

**Repeat the regression.** From the project root use a fresh disposable clone under the OS temporary directory, with Chrome installed and an existing Playwright Core driver available. In PowerShell:

```powershell
$practice = Join-Path ([IO.Path]::GetTempPath()) ("papertrail-gesture-" + [guid]::NewGuid())
git clone --no-local . $practice
Set-Location -LiteralPath $practice
npm ci
npm run setup
npm run build
$env:PLAYWRIGHT_CORE = '<absolute path to the installed playwright-core package>'
node scripts/verify-double-click.mjs
```

For the pending scenario, repeat in a fresh practice clone and run `node scripts/verify-double-click.mjs --pending`. Set `CLICK_DELAY_MS` to vary the gesture timing. The default is 145. The script starts and stops its own loopback production server. It requires a temp-directory database and the original PT-1006 state. To observe the original failure, run the same script against a seeded production build of `aa89578` in a separate temporary clone.

**Other verification.** A clean installation passed 52 Vitest tests across five files. The added component test submitted twice in the same React batch and observed two calls before the fix and one after it. It also exercises a failed write, safe retry and intentional reopening. Strict TypeScript, ESLint and the production build passed. The existing isolated database tests passed for equal-version contention, stale retries, invalid transitions and rollback on an event-insert failure.

In a restarted production process, Chrome and SQLite still showed PT-1006 at Issued, v1, with one event. A deliberate Enter activation then delivered it at v2. The register showed nine open and three delivered. From the queue, repeated touch taps on PT-1003 advanced Received to Documents checked once. A second tab retained its actor and hold-reason draft and required review. A stale v0 POST returned 409. An injected 503 left the order at v1 and permitted a successful hold retry. Double-clicks and additional clicks at the same coordinates produced one hold and one deliberate resume in separate edits. Repeated Space activation advanced Documents checked to Submitted once. A peer's update refreshed the stage in the first tab without reopening its saved form. Combined search/stage filtering and the PT-1007/PT-1008 duplicate warning also passed.

**Scope and readiness.** The SHA-256 hashes of the original development database, seed JSON and independent final review matched their pre-test values. The F1 technical blocker is resolved. Verification covered Windows Chrome, including emulated touch. Physical touch devices, other browser engines and screen readers were outside this run. The extra reopen/name entry is the deliberate cost of a second transition. The candidate's personal README entries, recording and evaluator-accessible links remain pending.

## Phase 6 implementation checklist

Baseline is 56 passing tests. All verification uses disposable databases. Ship locally for interface review.

- [x] 1. Calendar preview uses a tab-local read date for staff projections and locks all mutation controls.
- [x] 2. Create orders through strict validation, a retry key, database-enforced unique reference and atomic creation history.
- [x] 3. Add versioned customer corrections and reversible archive with imported-record protection. Archived cases leave lookup, register and queue.
- [x] 4. Complete interactive global metrics, combined register filters, deterministic sorts and responsive navigation.
- [x] 5. Enrich detail, queue and tracking with shared progress and date context.
- [x] 6. Exercise acceptance scenarios, retries, concurrent writes, accessibility, viewport sizes and persistence.
- [x] 7. Document operator walkthrough, contracts and verified clean installation/build results.

### Phase 6 regression record

The 80 Vitest cases passed across seven files. They use fresh SQLite files or an in-memory hosted adapter. The January 14 fixture independently expects eight late, two at risk (PT-1004 and PT-1006), one on track and one delivered. Returning to January 11 restores the original counts. The tests compare stored rows, history and the public projection before and after preview.

The production Chrome walkthrough created PT-1013 with the January 13 request and January 14 estimate, observed the queue refresh in another tab, corrected its email, archived it and restarted the server. The archived record, corrected email and three events survived. Restoration kept the original stage and deadline and appended the fourth event. Extra layout checks used a 120-character name and 500-character hold reason. Intake, detail and tracking fitted 320, 375, 768, 1024, 1440 and 1920 CSS pixels. Chrome exposed a lost focus target after cancelling intake. The corrected drawer returns focus to its opener.

The production double-click regression at 145 ms produced one accepted POST and one Submitted → Issued event. Vitest also covers pending submits, a lost intake response, stale revisions, rollback, customer privacy and draft retention. Browser checks used desktop Chrome with resized viewports. Screenshots remain local under `.dist/review/`.

### Phase 6 final verification

| Check | Result |
| --- | --- |
| Clean clone | Node 22.14.0 and npm 11.2.0 installed the lockfile with `npm ci`. All 80 tests passed with `npm test`. The `npm run dev` prestart workflow applied three migrations and imported twelve cases. The register, queue, archive and tracking pages returned HTTP 200. |
| Build | Strict TypeScript, ESLint, the Next production build and the hosted static-pages/Worker build passed. The local hosted artifact contains all three ordered D1 migrations. |
| Migration | Applied both new migrations to a legacy-schema fixture containing all twelve imports and an existing transition. Every original column, event and audit timestamp survived. |
| Persistence | Ran setup again after browser verification. Ordered snapshots of every order and audit row matched before and after initialization, including a user-created archived record. |
| Original materials | SHA-256 of `orders.json` and the project-root development database matched their pre-phase values. Phase 6 added no dependencies. |
| Documentation | Relative README and demo links resolved. README Part 2 contains 141 whitespace-delimited words including its heading. Personal learning and time entries received no new claims. |

To repeat browser acceptance, use the disposable-clone procedure above and run `node scripts/verify-management.mjs` after setup and production build. Set `PAPERTRAIL_SCREENSHOTS` to a local directory to save review images. The script starts with the original fixture and creates its own cases. The repository and public demo await interface review before publication.

## Sidebar demo workspace

- [x] Add Demo to desktop and mobile staff navigation. Keep the active workspace in the URL for register, queue, archive and tracking.
- [x] Assign imports to Demo and existing staff-created records to the regular register. Scope reads, writes, duplicate checks and intake retries to the selected workspace.
- [x] Verify isolated counts and actions on SQLite and the hosted adapter, then open the updated local interface.

All 82 tests, strict TypeScript, lint and both production builds passed. Chrome verified a zero-order practice register, twelve Demo cases, PT-1009 details, Demo’s ranked queue, customer lookup, the return link, mobile navigation and direct reload.

## Published release

The release passed 82 tests, TypeScript, ESLint, the Next.js production build and the hosted Worker build. Sites version 3 updates the existing public Worker and D1 database. Hosted Chrome verified the eight workspace pages, queue, date preview, customer tracking and editor-only changes. A synthetic practice order completed creation, correction, archive and restore. A separate browser session retrieved the persisted history before the verification order was archived again. All twelve imported cases remain in Demo. [Live assignment workspace](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/demo)
