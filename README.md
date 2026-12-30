# PaperTrail

PaperTrail helps a document-processing team choose its morning workload, move orders through review and explain each change. Customers can look up one order using its reference and email.

## Run locally

Tested with Node **22.14.0** and npm **11.2.0** on Windows. From the cloned repository, run:

```sh
npm ci
npm test
npm run dev
```

Open [the order register](http://127.0.0.1:3000), [Today's 10](http://127.0.0.1:3000/morning) or [customer tracking](http://127.0.0.1:3000/track). Installation generates the Prisma client. Development startup creates the local SQLite file if missing, applies checked-in migrations and imports missing references. Restarting preserves edits. Dependencies need internet access on first install. Running the app requires no accounts, keys or external services.

| Try it on the original snapshot | Expected result |
| --- | --- |
| Open All orders | 12 total, 11 open, 4 late, 4 at risk, 3 on track, 1 delivered |
| Filter On hold and Late | PT-1009 only. Open it to see the missing hold reason and the stage it can resume to. |
| Open PT-1007 | Possible duplicate PT-1008. Each reference keeps its own version and history. |
| Track PT-1003 using `mei.tanaka@example.com` | Fingerprint order received, estimated service date 12 January 2027 |
| Change the email to `wrong@example.com` | The previous result clears. Submitting shows a generic lookup miss. |

## Business rules and design

**Finding an order.** Click a register card to replace both dropdown selections. Open orders selects all open stages; a service urgency card selects that urgency across all stages. Each shortcut keeps your search text. Search matches any part of a customer name or reference, ignoring case and outer spaces. The table shows the matching count, while the cards always describe the full register. Clear search keeps the two dropdowns. Reset clears all three.

**Working across tabs.** After a successful staff change, same-origin tabs in the same browser storage partition receive a BroadcastChannel notification and refetch the list and open detail. Returning to a visible tab also refreshes it, including in browsers without BroadcastChannel. Separate devices and browser sessions refresh on return or reload. A draft keeps its staff name and reason. If its order changed, review the new state before applying an action. Customer tracking reads the latest status when the customer submits a lookup.

**Reading a deadline.** Internal details show the service target, absolute date and weekdays overdue or remaining. “Due tomorrow” means the next calendar date. Weekends add zero working days. For date-override exercises, choose a business date consistent with the records’ receipt and stage dates.

**Two clocks.** The server’s business date defaults to Monday, 11 January 2027. It determines risk and the calendar date of a stage change. An event records the actual UTC instant of the write. To change the business date, set `BUSINESS_DATE` to a valid YYYY-MM-DD before starting the server. In PowerShell use `$env:BUSINESS_DATE = '2027-01-14'`. An invalid override fails the request. The browser only formats server-supplied days.

**Service dates.** Count working days strictly after receipt. Police certificates take ten, apostilles seven and fingerprints three. Weekends are skipped and weekday public holidays count. A Saturday receipt starts counting on Monday. Holds keep their original deadline because the snapshot lacks historical pause durations. The requested date affects priority only. Open cases due before today are late. Today through the second following working day is at risk. Delivered orders leave both urgency buckets.

**Order integrity.** The server computes one legal move from the stored stage. A staff member can advance one step, place an active case on hold with a reason, or resume its recorded stage. Delivery ends the workflow. A version check and a single SQLite transaction prevent a double-click or another open tab from creating a second event. A stale view offers a refresh. History starts at import. Seed upserts use an empty update. They preserve edited orders, historical reasons and empty legacy fields. The original email spelling and trailing space remain in `orders.json`. Import and lookup normalize them.

**Architecture and privacy.** A single Next.js process serves the React pages and route handlers. Prisma reads a local SQLite file. At forty orders, deriving counts, duplicate matches and rankings on read keeps the rules inspectable and avoids stale flags. The register groups duplicate candidates by email, service and receipt date. Opening a detail reads the chosen order, matching peer references and indexed events in one transaction. Multiple application instances or sustained write contention would call for shared storage such as PostgreSQL. All operations routes under `/api/orders` assume a trusted local machine. The dev and production start scripts bind to loopback. Typed staff names provide attribution, and anyone with local access can use staff actions. Public deployment would require protecting every internal route with authentication and authorization, deriving actor identity from the session, and rate-limiting customer lookup.

Customer tracking posts both values in a JSON body and projects six fields on the server. Requests use a generic miss for either mismatch and return `Cache-Control: no-store`. The customer page fetches only the tracking endpoint. No code logs submitted credentials. Internal and public contracts are in [the implementation plan](implementation.md).

## Part 2 — Today's 10

The four cards show selected cases out of all open orders and the service urgency counts within that selection. “How priorities work” explains the ordering in the workspace.

Take up to ten open orders by their earliest service due date, requested date or hold follow-up. Follow-up is two working days after entry to hold. On equal dates within a case, explain the hold first, then the customer request, then the service deadline. Across cases, break ties by oldest stage date and then reference. Each row gives staff a next action and retains its independent urgency badge.

PT-1011 takes slot ten because its 14 January request comes before PT-1006’s 15 January service deadline. The live, global ranking keeps customer needs and blocked work visible alongside service deadlines. A long-running hold can repeatedly consume a slot while the team waits for a reply. **Question for the lead.** When is a blocked case actionable again, and should recording a follow-up defer its return?

## Learn the Prisma path

1. Read [the schema](prisma/schema.prisma). The order reference is its primary key. Each event belongs to that reference and has an increasing ID. Calendar days are strings because they describe whole days. Event timestamps represent instants.
2. Read [the migration](prisma/migrations/20270101000000_initial/migration.sql). It creates both tables, the foreign key and an index on reference plus event ID. `prisma migrate deploy` records which migrations have run.
3. In [customer lookup](app/api/track/route.ts), `findFirst({where: credentials})` requires the reference and normalized email on the same row. The route passes the record to a customer-specific projection.
4. In [the mutation](lib/workflow.ts), Prisma supplies a transaction client. It reads the version, checks the transition, updates the matching version and inserts its event. Throwing at any step rolls back the whole transaction. The rollback test deliberately rejects an event insert in its temporary database.

**Hands-on exercise.** In a practice clone, open PT-1002 and enter `Demo Reviewer`. Hold it with the reason `Confirm the scan`, then resume. Inspect [the internal detail response](http://127.0.0.1:3000/api/orders/PT-1002). Starting from the seed, expect version 2, DOCS_CHECKED, cleared active hold fields and two events retaining the reason. Restart and check those values again.

## Verification, learning and ownership

`npm test` runs calendar, transition, API, queue and component tests. Integration tests construct a disposable SQLite database, apply the real migration and replace the handler client. `npm run typecheck`, `npm run lint` and `npm run build` provide the additional checks. See [the verification record](implementation.md) for observed results and [the recording outline](DEMO.md) for a four-minute walkthrough.

**AI disclosure.** Codex read the supplied brief, wrote the plan and implementation, ran the automated checks and prepared the handoff. During verification, the first migration failed on Windows when the SQLite file did not exist. Opening the file in append mode before migration fixed clean startup and preserved existing data. The observed agent session took approximately 30 minutes, including installation, browser checks and documentation. The 5 h 40 min in the plan is a human work estimate. Candidate time and personal verification are still to be supplied.

**Candidate input before submission.** Identify one tool here that was genuinely new to you and describe what you tried, observed and can now explain. If Prisma was familiar, consider Vitest, Next route handlers or another tool you actually learned. Add the checks you personally performed, actual time spent and how AI assistance fit your own contribution. The hands-on exercise above gives you a concrete observation to discuss.
