# Recording outline · 4 minutes 20 seconds

Use a fresh local clone with the default business date. Click **Demo** in the left sidebar to open the twelve supplied orders. Open **Customer tracking** from that workspace in a second tab. Open `lib/workflow.ts` and `tests/api.test.ts` in the editor. Rehearse in a separate copy so the recording starts with the supplied snapshot. Use the demonstration name `Demo Reviewer`.

| Elapsed | Show | Talking point |
| --- | --- | --- |
| 0:00–0:30 | Show 11 open cases in the register. Open **Today’s 10** before editing. Point to **10 of 11** and the two on-track selections. | The register has three on-track orders across the whole workload. The lead’s cards describe the ten cases selected for work. |
| 0:30–1:10 | Show PT-1009 first, PT-1011 tenth. Open PT-1011 directly from the queue. | PT-1009’s follow-up was due 31 Dec and it is also late. PT-1011’s requested 14 Jan beats PT-1006’s service date of 15 Jan, even though PT-1011’s own service estimate is 22 Jan. Ask how the lead would defer a blocked case after contacting someone. |
| 1:10–1:40 | Go to **Demo**, select **On hold** and **Late**, open PT-1009. Reset both filters after closing. | Only PT-1009 matches. Its missing reason belongs to the imported snapshot. A valid resume would restore Documents checked. |
| 1:40–2:35 | Open PT-1002. Enter the demo name, choose **Place on hold**, enter `Confirm the scan`, then **Confirm hold**. After the receipt appears, close and reopen PT-1002, enter the demo name again and click **Resume to Documents checked**. Show the two history entries. | The stage returns to its source. History keeps the reason for both transitions. Business-day stage dates and real UTC audit instants answer different questions. |
| 2:35–3:20 | In the tracking tab open browser Network, filter to `/api/track`. Look up PT-1003 with `mei.tanaka@example.com`. Inspect the POST response. Edit the email to `wrong@example.com` and submit. | A clean email matches the imported mixed-case value. The response contains reference, service, progress, next step, estimated date and status. Editing clears the prior result and either credential mismatch gives the same message. |
| 3:20–4:20 | Open `applyAction` and the test named “rolls back the order update when the event insert fails”. Show its assertions. | The update and event share a transaction. If the append fails, version and stage stay at their original values. The concurrent-click test verifies that a stale writer gets a conflict. Close with the local-only access assumption and one thing you personally learned. |

## Live-change practice

Change `RISK_WINDOW_DAYS` in `lib/calendar.ts` from two to three in a practice copy. For Friday 8 January, Wednesday 13 January moves into the at-risk window and Thursday 14 January is just outside. Update the matching boundary assertions in `tests/domain.test.ts`, run `npm test`, and explain any other baseline expectations that legitimately change. The morning queue uses its own hold-follow-up interval. Restore the original policy before recording the assignment demo.

Record and narrate the walkthrough yourself. Add the repository and recording links when you submit.

## Walk through the released workspaces

Open the [live application](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site) or start a fresh local copy using the three README commands. On the public site, browsing and customer tracking are open to visitors. Use a local copy or the private editor key for the write steps. Start at **All orders** to show the empty practice register and add an order. Then click **Demo** to switch to the twelve assignment orders. Keep Demo and its **Today’s 10** open in separate tabs for the following walkthrough. [Assignment queue](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/demo/morning) · [Track PT-1003](https://papertrail-amitkumar908.racingpersimmon256.chatgpt.site/demo/track)

| Action | What to verify |
| --- | --- |
| Select **Late**, then add a stage, service, email search or date range. Change **Sort by**. Select **Total orders**. | The filtered count and rows change. Total orders clears the filters. The initial active register has 12 total, 11 open, 4 late, 4 at risk, 3 on track, 2 on hold and 1 delivered. |
| In the calendar choose **14 January 2027**. Open a held order and review its follow-up. Select **Exit preview**. | Eight open cases are late, two are at risk and one is on track. Details are read-only. The queue keeps the same order when trigger dates and tie-breakers are unchanged. Exit restores the January 11 counts. |
| Choose **+ Add order**. Enter Test Customer, `test.customer@example.com`, Fingerprinting, received January 11, requested January 13 and your staff name. | The live service estimate is January 14. The early request is allowed. Create once and open the new case from the receipt. The register now has 13 total, 12 open and 4 on track. |
| In the detail drawer select **Edit order**, correct the email, enter your name and confirm. Close and reopen the detail. | The event identifies the changed field. On **Customer tracking**, the new email and reference return the stage tracker and estimate. The previous email gives the generic miss. **Track another order** clears both inputs. |
| Choose **Archive order**, give a reason, identify yourself and confirm. Open **Archived orders**, select the case and restore it. | Archive removes it from the active register, queue and tracking. Restore returns it to the same stage with the same original deadline. The chronological history includes creation, correction, archive and restore. The 12 supplied cases have archive protection. |
| Narrow the window or use a phone-sized browser viewport. Open the navigation menu, then a case or the intake drawer. | Mobile uses a navigation drawer and a labeled card for each order. Tab moves through the modal controls. Escape returns to the workspace. |

**Interview walkthrough.** Follow one intake from `parseCreate` to `insertOrder` and the creation event. The database allocates the reference inside the insert. A retry carries the same submission ID, while a second intentional order gets a fresh ID. Then trace a stale edit through `managementChange`, the versioned update and event transaction. Finally, change the preview date. Only the read projection changes, so customer tracking and stored dates stay authoritative.
