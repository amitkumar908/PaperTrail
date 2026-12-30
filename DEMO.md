# Recording outline · 4 minutes 20 seconds

Use a fresh local clone with the default business date. Open the register and the customer tracking page in separate tabs. Open `lib/workflow.ts` and `tests/api.test.ts` in the editor. Rehearse in a separate copy so the recording starts with the supplied snapshot. Use the demonstration name `Demo Reviewer`.

| Elapsed | Show | Talking point |
| --- | --- | --- |
| 0:00–0:30 | Show 11 open cases in the register. Open **Today’s 10** before editing. Point to **10 of 11** and the two on-track selections. | The register has three on-track orders across the whole workload. The lead’s cards describe the ten cases selected for work. |
| 0:30–1:10 | Show PT-1009 first, PT-1011 tenth. Open PT-1011 directly from the queue. | PT-1009’s follow-up was due 31 Dec and it is also late. PT-1011’s requested 14 Jan beats PT-1006’s service date of 15 Jan, even though PT-1011’s own service estimate is 22 Jan. Ask how the lead would defer a blocked case after contacting someone. |
| 1:10–1:40 | Go to **All orders**, select **On hold** and **Late**, open PT-1009. Reset both filters after closing. | Only PT-1009 matches. Its missing reason belongs to the imported snapshot. A valid resume would restore Documents checked. |
| 1:40–2:35 | Open PT-1002. Enter the demo name, choose **Place on hold**, enter `Confirm the scan`, then **Confirm hold**. After the receipt appears, close and reopen PT-1002, enter the demo name again and click **Resume to Documents checked**. Show the two history entries. | The stage returns to its source. History keeps the reason for both transitions. Business-day stage dates and real UTC audit instants answer different questions. |
| 2:35–3:20 | In the tracking tab open browser Network, filter to `/api/track`. Look up PT-1003 with `mei.tanaka@example.com`. Inspect the POST response. Edit the email to `wrong@example.com` and submit. | A clean email matches the imported mixed-case value. The response contains reference, service, progress, next step, estimated date and status. Editing clears the prior result and either credential mismatch gives the same message. |
| 3:20–4:20 | Open `applyAction` and the test named “rolls back the order update when the event insert fails”. Show its assertions. | The update and event share a transaction. If the append fails, version and stage stay at their original values. The concurrent-click test verifies that a stale writer gets a conflict. Close with the local-only access assumption and one thing you personally learned. |

## Live-change practice

Change `RISK_WINDOW_DAYS` in `lib/calendar.ts` from two to three in a practice copy. For Friday 8 January, Wednesday 13 January moves into the at-risk window and Thursday 14 January is just outside. Update the matching boundary assertions in `tests/domain.test.ts`, run `npm test`, and explain any other baseline expectations that legitimately change. The morning queue uses its own hold-follow-up interval. Restore the original policy before recording the assignment demo.

Record and narrate the walkthrough yourself. Add the repository and recording links when you submit.
