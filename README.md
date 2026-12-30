# PaperTrail — Order Tracking System

At 9 am, a document-processing lead has forty open orders and time to work on ten. PaperTrail gives the lead an ordered worklist, gives staff a record of each stage change, and lets a customer check one order using its reference and email. The included snapshot has twelve orders.

[Live application](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site) · [Assignment demo](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/demo) · [Today’s 10](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/demo/morning) · [Customer tracking](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/demo/track)

**Try the demo.** The application opens in the regular workspace. Choose **Demo** in the sidebar to see the twelve assignment orders. Open **Today’s 10** to see why PT-1009 ranks first. In **Customer tracking** within Demo, use **PT-1003** and **mei.tanaka@example.com**. Visitors can browse, filter, preview future dates and track synthetic orders. Staff writes on the public site require a private editor key. The local setup supports the full workflow without a key.

## Features

- **Operations dashboard.** Select a count to filter the active register. Search by reference, name or email. Combine stage, urgency, service and inclusive date ranges. Sort by deadline, receipt date, customer or reference.
- **Business date preview.** Pick a future date or step one calendar day at a time. The staff register, details and daily queue use that date until you select **Exit preview**. Other tabs and customer tracking keep their own view.
- **Order intake.** Add a customer, service, receipt date and staff name. The drawer calculates the deadline and flags early requests. The receipt opens the newly created case.
- **Corrections and archive.** Staff can correct an open active order’s contact information and requested date. User-created cases can be archived with a reason, reviewed under **Archived orders** and restored with their complete history.
- **Deadlines and priorities.** See the working-day service estimate, current urgency and the reason a case earned a place in Today’s 10.
- **Order lifecycle.** Advance one stage, place a case on hold with a reason, or resume its previous stage. History records who made each change.
- **Customer tracking.** Look up one order to see its progress, next step and estimated service date.
- **Consistent edits.** Versioned writes, a single-action detail form and cross-tab refresh protect staff from accidental or stale submissions.

## Technology stack

The local application uses Next.js App Router for React pages and HTTP handlers, strict TypeScript for shared rules, and Prisma with SQLite for persistence. The public demo serves the same Next.js-built pages on a Cloudflare Worker through ChatGPT Sites. Its API uses Cloudflare D1, a persistent SQLite database bound to the Worker. Vitest and React Testing Library cover both the domain behavior and the interface.

## Getting started

Tested on Windows with Node.js **22.14.0** and npm **11.2.0**. From the cloned repository run these three commands.

```sh
npm ci
npm test
npm run dev
```

Use **All orders** for your own orders. On a fresh install this starts at zero. Click **Demo** in the left sidebar to explore the twelve supplied cases. Details, filters, Today’s 10, archive, workflow actions and customer tracking follow the selected workspace. Select **All orders** to return. [Assignment workspace](http://127.0.0.1:3000/demo)

Install generates Prisma Client. Startup creates the SQLite file if needed, applies migrations and imports missing references. Restarting preserves edits. Open the [order register](http://127.0.0.1:3000), [Today’s 10](http://127.0.0.1:3000/morning), [archived orders](http://127.0.0.1:3000/archived) or [customer tracking](http://127.0.0.1:3000/track).

## Architecture

The staff pages fetch same-origin handlers under `/api/orders`. Both the local Prisma handlers and the hosted D1 adapter use the same calendar, priority policy, state machine and customer projection. Counts and rankings are derived on read. Customer tracking has a separate handler at `/api/track`. The hosted build packages the React pages and a server-side API, with schema migrations applied to D1 and an idempotent seed import. The development database stays on the developer’s machine. [Implementation plan](implementation.md) · [Hosted API](hosting/worker.ts)

## Business rules and assumptions

- The server’s business date defaults to **Monday, 11 January 2027**. To try another date, set `BUSINESS_DATE` to a valid `YYYY-MM-DD` consistent with the snapshot before startup. Stage changes use that business day. History records the actual UTC instant of the write.
- Count weekdays strictly after receipt. A Saturday receipt starts counting on Monday. Weekday public holidays count. Police certificates take 10 working days, apostilles 7 and fingerprints 3.
- Open orders due before today are **Late**. Today through the second following working day inclusive is **At risk**. Later orders are **On track**. Delivered is terminal and excluded from open urgency counts.
- Holds retain their service deadline because the snapshot lacks complete pause history. Customer-requested dates affect priority only. New holds require a reason. PT-1009 has no recorded reason in the import and can resume to its recorded Documents checked stage.
- PT-1007 and PT-1008 share an email, service and receipt date. Staff see a possible-duplicate warning and each reference keeps its own history. Import and lookup trim and lowercase email, so PT-1003 matches `mei.tanaka@example.com`.

- The active dashboard counts all unarchived cases. Late, at risk and on track partition the open cases. On hold overlaps those three counts. The morning cards describe only the selected cases.

## Part 2 — Today’s 10 product decision

Rank open orders by the earliest of three dates: service due, customer request and, for held orders, a follow-up two working days after entering hold. Select up to ten across the whole register. Each row explains what needs attention and keeps its service urgency visible.

If dates tie within a case, show the hold follow-up first, then the customer request, then the service deadline. Across cases, prefer the oldest stage date, then ascending reference. PT-1011 earns the tenth slot because its 14 January request comes before PT-1006’s 15 January service deadline. PT-1009 comes first because its hold follow-up was due on 31 December.

A blocked order can keep taking a slot while staff wait for a reply. I’d ask the lead: after someone follows up, when should that case return to the worklist?

## Data integrity and reliability

The server validates the action, actor, reason and reviewed version, and derives the destination from the stored stage. One transaction conditionally updates the matching version and appends its history event. A stale writer gets a conflict. A failed event insert rolls back the stage and version. A successful save replaces the form with a receipt; close and reopen the order for the next action. Other open staff tabs can refetch while retaining unsent draft text. [Transaction implementation](lib/workflow.ts)

Customer lookup matches both normalized inputs and constructs a six-field response: reference, service, progress, next step, estimated due date and status. A wrong email and an unknown reference get the same message. Responses use `Cache-Control: no-store`. [Customer projection](lib/customer.ts)

### Order management contracts

| Method and path | Inputs and result |
| --- | --- |
| GET `/api/orders` | Optional stage and urgency filters. Use `scope=queue` for the global top ten or `scope=archived` for the archive. Optional `asOf=YYYY-MM-DD` changes the staff read projection. The response includes the configured business date, read date, population counts and rows. |
| POST `/api/orders` | Supply a UUID `requestId`, customer name, email, service, receipt date, optional requested date and staff actor. Returns the allocated reference. Replaying the same normalized submission returns its original receipt. |
| POST `/api/orders/{reference}/management` | Send `action`, `actor` and `expectedVersion`. An edit includes `customerName`, `email` and `neededBy` (date or null). Archive requires a reason. Restore accepts the common fields. Success returns the reference and next version. |
| POST `/api/orders/{reference}/actions` | Advance, hold and resume continue through the original workflow handler. Mutations reject a preview-date parameter. |
| POST `/api/track` | Reference and normalized email must match an active record. An archived order receives the same generic miss as an unknown order. Restore makes it trackable again. |

Successful writes return 200. Invalid fields or an empty correction return 400. Stale versions, ineligible actions or reusing a submission ID for different data return 409. The hosted adapter requires its existing editor credential on every staff write. Only synthetic data belongs in the shared demo.

Additive migrations preserve legacy orders and events. The workspace migration puts existing imported orders in Demo and existing staff-created orders in the regular register. UI requests send the workspace in the X-PaperTrail-Workspace header. API calls that omit the header open Demo. The order now records import provenance, optional archive time and a unique intake submission key with its payload digest. Audit events hold the staff actor, actual UTC timestamp and optional detail. Corrections record which contact fields changed and both requested dates when applicable. This avoids retaining previous names and emails in history. Archive reasons stay on the archive event after restore. Service, receipt date and reference are fixed after creation.

## Testing

**82 automated tests** cover the original workflow and queue, calendar preview, validation, concurrency, idempotent retries, transactional rollback, corrections, archive, restoration and customer privacy. Local handler tests use temporary SQLite files. Hosted adapter tests execute the actual Worker SQL against in-memory SQLite. A separate production Chrome run checks cross-tab updates, gestures, restart persistence, mobile navigation, long text and six viewport widths. [Test suite](tests) · [Management browser walkthrough](scripts/verify-management.mjs) · [Workflow gesture regression](scripts/verify-double-click.mjs)

To trace the Prisma workflow in a practice clone, open PT-1002, enter a staff name and hold it for `Confirm the scan`. Close and reopen the detail, enter the name again and resume. The current order returns to Documents checked at version 2. Both events retain the reason. [Schema](prisma/schema.prisma) · [Initial migration](prisma/migrations/20270101000000_initial/migration.sql)

Production verification covered all eight workspace pages, the ranked queue, January 14 preview and reset, and sample customer lookup. In the regular workspace, Chrome created a synthetic fingerprinting order, corrected its email, archived and restored it. A second browser session read back the four audit events and tracked the restored order using the corrected email. The verification order was then archived to leave the active register empty. Anonymous creation, workflow, management and seed requests returned HTTP 403. PT-1002 retained its earlier demonstration history after the update.

## Learning something new

One way to learn the Prisma path in this project is to compare the two PT-1002 records after resuming it. The order’s current hold fields are clear, while the resume event still contains the original reason. In `applyAction`, the transaction reads the old row before updating it and uses that row to fill the event.

## AI usage and ownership

Codex assisted with planning, implementation, tests, documentation and review. The original AI-assisted implementation passed 51 tests, yet one browser double-click on PT-1006 issued **and** delivered the document. Each click used a current version, so both writes passed optimistic concurrency checks. The correction added a synchronous submission guard and an explicit success receipt. A component test and a production browser regression now exercise that failure. The verification described above was run with Codex.

## Limitations and future improvements

Local staff routes assume a trusted machine. In the public synthetic demo, an editor key gates every mutation on the server. Both the conditional row update and the event insert are in one D1 transaction batch. A typed name is attribution; production staff would need individual accounts and authorization. The public demo has two workspaces in one persistent D1 database. Data in each workspace is shared with visitors, so use synthetic details for approved edits. Same-browser tabs receive change notifications; other devices refresh on return or reload. Staff review duplicates manually. Browser verification covered desktop Chrome and mobile-sized/emulated touch views. Physical devices and screen readers remain areas for further testing.

## Time spent

The implementation plan budgets 5 hours 40 minutes of human work. This is a planning estimate. The repository does not contain a measured total for the candidate’s personal time.
