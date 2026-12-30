# PaperTrail — Order Tracking System

At 9 am, a document-processing lead has forty open orders and time to work on ten. PaperTrail gives the lead an ordered worklist, gives staff a record of each stage change, and lets a customer check one order using its reference and email. The included snapshot has twelve orders.

[Open the live demo](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site) · [Today’s 10](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/morning) · [Customer tracking](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/track)

**Try the demo.** Open Today’s 10 and compare PT-1011’s requested date with PT-1006’s service deadline. In the register, select **On hold** and **Late** to find PT-1009. On the customer page, enter **PT-1003** and **mei.tanaka@example.com**. All data is synthetic. Visitors can browse without signing in. Saving a change requires a private demo editor key. Local practice clones support the full editing workflow without a key.

## Features

- **Operations dashboard.** Search by customer or reference, combine stage and urgency filters, and open a case directly from the register or morning queue.
- **Deadlines and priorities.** See the working-day service estimate, current urgency and the reason a case earned a place in Today’s 10.
- **Order lifecycle.** Advance one stage, place a case on hold with a reason, or resume its previous stage. History records who made each change.
- **Customer tracking.** Look up one order to see its progress, next step and estimated service date.
- **Consistent edits.** Versioned writes, a single-action detail form and cross-tab refresh protect staff from accidental or stale submissions.

## Technology stack

The local application uses Next.js App Router for React pages and HTTP handlers, strict TypeScript for shared rules, and Prisma with SQLite for persistence. The public demo serves the same Next.js-built pages on a Cloudflare Worker through ChatGPT Sites. Its API uses Cloudflare D1, a persistent SQLite database bound to the Worker. Vitest and React Testing Library cover both the domain behavior and the interface.

## Getting started

Tested on Windows with Node.js **22.14.0** and npm **11.2.0**. From the cloned repository run these three commands:

```sh
npm ci
npm test
npm run dev
```

Install generates Prisma Client. Startup creates the SQLite file if needed, applies migrations and imports missing references. Restarting preserves edits. Open the [order register](http://127.0.0.1:3000), [Today’s 10](http://127.0.0.1:3000/morning) or [customer tracking](http://127.0.0.1:3000/track).

## Architecture

The staff pages fetch same-origin handlers under `/api/orders`. Both the local Prisma handlers and the hosted D1 adapter use the same calendar, priority policy, state machine and customer projection. Counts and rankings are derived on read. Customer tracking has a separate handler at `/api/track`. The hosted build packages the React pages and a server-side API, with schema migrations applied to D1 and an idempotent seed import. The development database stays on the developer’s machine. [Implementation plan](implementation.md) · [Hosted API](hosting/worker.ts)

## Business rules and assumptions

- The server’s business date defaults to **Monday, 11 January 2027**. To try another date, set `BUSINESS_DATE` to a valid `YYYY-MM-DD` consistent with the snapshot before startup. Stage changes use that business day. History records the actual UTC instant of the write.
- Count weekdays strictly after receipt. A Saturday receipt starts counting on Monday. Weekday public holidays count. Police certificates take 10 working days, apostilles 7 and fingerprints 3.
- Open orders due before today are **Late**. Today through the second following working day inclusive is **At risk**. Later orders are **On track**. Delivered is terminal and excluded from open urgency counts.
- Holds retain their service deadline because the snapshot lacks complete pause history. Customer-requested dates affect priority only. New holds require a reason. PT-1009 has no recorded reason in the import and can resume to its recorded Documents checked stage.
- PT-1007 and PT-1008 share an email, service and receipt date. Staff see a possible-duplicate warning and each reference keeps its own history. Import and lookup trim and lowercase email, so PT-1003 matches `mei.tanaka@example.com`.

## Part 2 — Today’s 10 product decision

Rank open orders by the earliest of three dates: service due, customer request and, for held orders, a follow-up two working days after entering hold. Select up to ten across the whole register. Each row explains what needs attention and keeps its service urgency visible.

If dates tie within a case, show the hold follow-up first, then the customer request, then the service deadline. Across cases, prefer the oldest stage date, then ascending reference. PT-1011 earns the tenth slot because its 14 January request comes before PT-1006’s 15 January service deadline. PT-1009 comes first because its hold follow-up was due on 31 December.

A blocked order can keep taking a slot while staff wait for a reply. I’d ask the lead: after someone follows up, when should that case return to the worklist?

## Data integrity and reliability

The server validates the action, actor, reason and reviewed version, and derives the destination from the stored stage. One transaction conditionally updates the matching version and appends its history event. A stale writer gets a conflict. A failed event insert rolls back the stage and version. A successful save replaces the form with a receipt; close and reopen the order for the next action. Other open staff tabs can refetch while retaining unsent draft text. [Transaction implementation](lib/workflow.ts)

Customer lookup matches both normalized inputs and constructs a six-field response: reference, service, progress, next step, estimated due date and status. A wrong email and an unknown reference get the same message. Responses use `Cache-Control: no-store`. [Customer projection](lib/customer.ts)

## Testing

**56 automated tests** cover weekday boundaries, workflow transitions, priority ties, API behavior and component interactions. Local handler tests use temporary SQLite; four hosted-adapter tests exercise the production SQL, authorization, same-version contention and rollback. A separate production Chrome regression checks a real double-click against the local app and inspects the persisted stage, version and events. [Test suite](tests) · [Browser regression](scripts/verify-double-click.mjs)

To trace the Prisma workflow in a practice clone, open PT-1002, enter a staff name and hold it for `Confirm the scan`. Close and reopen the detail, enter the name again and resume. The current order returns to Documents checked at version 2. Both events retain the reason. [Schema](prisma/schema.prisma) · [Initial migration](prisma/migrations/20270101000000_initial/migration.sql)

On the live demo, PT-1002 already shows this hold/resume sequence from deployment verification. Both events survived a new Worker release. Desktop and mobile-sized Chrome checks covered all three pages, the initial ranking, search and filters, the customer response and rejection of an unauthorized write.

## Learning something new

One way to learn the Prisma path in this project is to compare the two PT-1002 records after resuming it. The order’s current hold fields are clear, while the resume event still contains the original reason. In `applyAction`, the transaction reads the old row before updating it and uses that row to fill the event.

## AI usage and ownership

Codex assisted with planning, implementation, tests, documentation and review. The original AI-assisted implementation passed 51 tests, yet one browser double-click on PT-1006 issued **and** delivered the document. Each click used a current version, so both writes passed optimistic concurrency checks. The correction added a synchronous submission guard and an explicit success receipt. A component test and a production browser regression now exercise that failure. The verification described above was run with Codex.

## Limitations and future improvements

Local staff routes assume a trusted machine. In the public synthetic demo, an editor key gates every mutation on the server. Both the conditional row update and the event insert are in one D1 transaction batch. A typed name is attribution; production staff would need individual accounts and authorization. The public demo has one shared dataset, so approved edits are visible to other visitors and persist across deployments. Same-browser tabs receive change notifications; other devices refresh on return or reload. Staff review duplicates manually. Browser verification covered desktop Chrome and mobile-sized/emulated touch views. Physical devices and screen readers remain areas for further testing.

## Time spent

The implementation plan budgets 5 hours 40 minutes of human work. This is a planning estimate. The repository does not contain a measured total for the candidate’s personal time.
