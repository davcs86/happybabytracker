# happybabytracker: UX/UI audit

The app is usable with one thumb, holds up in light and dark, and no page scrolls sideways at any width measured. It is weak at the moments when something is missed, refused, fails or is tapped twice.

**What matters most**

1. After the session has ended, a save that was lost is announced as "Entry added". When only the answer is lost, a stored entry is told as not saved (HB-84, HB-85).
2. The Medication page does not show a missed dose, and a dose that is taken back leaves nothing due (HB-01, HB-59).
3. A refusal is out of sight, in long sheets and for the admin's Disable. So are a failed save and a new reset link (HB-02, HB-03, HB-82).
4. Nothing confirms a logged dose, so a second one follows. A second tap on Save stores a feed twice (HB-58, HB-60).
5. One failed tap on a page, such as End sleep, replaces the page. With the server down every page is bare text (HB-04, HB-57).
6. The one overdue vaccine sits 2,083 px down on a phone, under the ones already given (HB-06).
7. The growth chart has no axis title, and its key gives the child the median line (HB-07, HB-08).

**Keep**

- A failed save in a sheet keeps every value.
- Toasts are clear of the tab bar, and Undo is answered in its own words.
- The visit conflict message, the used-link page and the two steps to delete a child.
- The order of Home, the age-based tiles and the two columns at 1280 px.

**Progress.** All 85 findings are fixed: a first round on kit 1.5.3, the upgrade to kit v1.7.0, the answers of the owner of 2026-12-24, and kit v1.9.0. Each finding says what was built. Two reviews of the branch found more faults, which are fixed too: a dose given a little early left its time overdue for a day, a finished course stayed overdue without end, and a page left open past midnight still said "tomorrow" on the day itself.

The points under "What matters most" describe the app as it was before the fixes, and so do the titles of the screens and the pictures under "before". The pictures under "after" show the app with all fixes on kit 1.9.0: every screen at 390 and 1280 px, in light and dark; the sheet "More" exists on a phone only.

**Questions for the owner**, answered on 2026-12-24. After each stands what became of it.

1. Missed dose: may the Medication page keep it after Home has dropped it, until a dose is logged or the next one is due (HB-01)? **Yes.** Home keeps its own window.
2. Vaccines: may open doses come first, given ones fold into "6 given", and the group's header name the open dose (HB-06)? **Yes.**
3. Growth: may the key show the child as the chart draws it, and may the vertical axis get a title (HB-08, HB-07)? **Yes to both.**
4. Timeline: may the filter fold on a phone, and may its chips start unpressed (HB-10, HB-66)? **Yes to both.** With no chip pressed the entries of a module that is off stay hidden.
5. Names: one name for Sickness or Symptom, Vaccination or Vaccines, Trackers or Modules, and for the product (HB-22, HB-46)? **Yes:** Symptoms, Vaccines, Modules, "Happy baby".
6. Icons: may Medication get the pill icon (HB-23)? **Yes.**
7. Dates: may one form with "Today", "Yesterday" and "Tomorrow" replace the six, and may Latest say "Yesterday 19:10" (HB-20, HB-61)? **Yes.** The PDF keeps its dates. On 2026-12-25 the owner added that a time of an earlier year keeps its clock for 30 days.
8. Access: may a guardian leave a child, against DESIGN 8.6 (HB-26)? **Yes,** while another guardian is active. DESIGN 8.6 says so now.
9. Visits: may Cancel visit go away once a visit has notes or records (HB-37)? **Yes.**
10. One look: may Medication and Visits take the headings and the empty state of the other pages, and every Delete the red outlined button (HB-34, HB-24)? **Yes to both.**
11. Reminders: may turning ntfy on tick every child, and may the card say when none is ticked (HB-62)? **Yes to both.**
12. Milestones off: hide the lists, or keep them (HB-67)? **Hide,** as DESIGN 8.5 says and Medication does.
13. Shared parts: may this app's design take the kit's changes (HB-70, HB-15, HB-74, HB-72, HB-75)? **Yes.**
14. Words for a lost save: may DESIGN 8.2 take three sentences for "signed out", "somebody else is signed in" and "no answer" (HB-84, HB-85, HB-28, HB-33)? **Yes,** as they stand in DESIGN 8.2.
15. Doubles after a lost answer: may the methods that add an entry take a request key, medicine doses first (HB-60, HB-85)? **Not now,** on 2026-12-24; **yes,** on 2026-12-25. The app stores the key with each entry, in 14 tables, and those of the outcomes of visits in a table of their own, and has the one new sentence of DESIGN 8.2.

**Found while the fixes were built**

16. A combined vaccine can stand on two cards. The British schedule gives one injection of MMRV at 3 years 4 months; the app shows it as dose 3 (measles, mumps, rubella) and as dose 2 (varicella), since it counts each disease by itself. One card for one injection: **refused by the owner** on 2026-12-24, so it stays.
17. UKHSA changed its schedule page on 7 December 2026, after the app's copy of 22 November. Only the row of MMRV was compared. Comparing the whole table: **refused by the owner** on 2026-12-24, so the app keeps its copy, whose date it shows.
18. "Record birth vaccines" ticked RSV when it was open, though its card says "May not be needed, depending on the product". **Fixed:** it starts unticked (owner, 2026-12-24).
19. With two reminder times less than 30 minutes apart, a dose logged between them can count for the later one. **Fixed:** a course asks for at least 30 minutes between two times, over midnight too (owner, 2026-12-25). One that has closer times keeps them until it is saved again.

**Not covered:** expired links (they need time to pass; used and unknown links were captured), single sign-on refusals and Web Push that really fails (no provider here; blocked and failed were made in the browser), and the caps on children and entries. An ended session was made by dropping the cookie, and a lost answer in the browser. The API's time limit was only read in the code. The app has no offline page, so that view is the browser's. No real phone, Safari or screen reader was used.

## Tracker

| Severity | open | fixed | kit | deferred | rejected | total |
|---|---|---|---|---|---|---|
| critical | 0 | 5 | 0 | 0 | 0 | 5 |
| major | 0 | 18 | 0 | 0 | 0 | 18 |
| minor | 0 | 55 | 0 | 0 | 0 | 55 |
| polish | 0 | 7 | 0 | 0 | 0 | 7 |

## Consolidated: one cause, several screens

| Finding | Owner | Screens | Same cause as |
|---|---|---|---|
| [HB-01](README.md#hb-01) The Medication page does not show a missed dose | tenant | 3 | - |
| [HB-02](README.md#hb-02) A refused form in a long sheet looks as if Save did nothing | tenant | 4 | KIT-33, KIT-50 |
| [HB-03](README.md#hb-03) The admin's Disable, Enable, New reset link and New invite link answer out of sight, or not at all | tenant | 4 | KIT-33 |
| [HB-04](README.md#hb-04) One failed tap on a page replaces the whole page with an error page | tenant | 6 | KIT-38 |
| [HB-06](README.md#hb-06) The one overdue vaccine is buried under the ones already given | tenant | 3 | - |
| [HB-07](README.md#hb-07) The growth chart has no axis titles | tenant | 5 | - |
| [HB-08](README.md#hb-08) The key of the growth chart gives the child the line of the 50th percentile | tenant | 6 | - |
| [HB-11](README.md#hb-11) The header has no bell, so Notifications is hard to find | tenant | 95 | - |
| [HB-12](README.md#hb-12) The links inside the log sheets are 18 px high | tenant | 21 | - |
| [HB-13](README.md#hb-13) On a wide screen the header is not in the content block | kit | 97 | KIT-06 |
| [HB-14](README.md#hb-14) No tab is marked on a child's Home, Access or Edit details | tenant | 13 | - |
| [HB-15](README.md#hb-15) The current tab is marked by color alone, and More never | kit | 17 | KIT-31 |
| [HB-16](README.md#hb-16) A refusal looks like a notice | tenant | 25 | - |
| [HB-17](README.md#hb-17) A form names one fault at a time | tenant | 5 | KIT-22 |
| [HB-18](README.md#hb-18) The medication forms have no summary when they are refused | tenant | 2 | KIT-50 |
| [HB-19](README.md#hb-19) Home does not say which vaccine is due | tenant | 10 | - |
| [HB-20](README.md#hb-20) The Vaccines page writes its dates as code, and the app has six forms | tenant | 25 | - |
| [HB-21](README.md#hb-21) The age line of a baby born early is cut on every phone page | tenant | 35 | - |
| [HB-22](README.md#hb-22) One tracker has up to three names | tenant | 10 | - |
| [HB-23](README.md#hb-23) Sickness and Medication share one icon and one color | tenant | 7 | - |
| [HB-24](README.md#hb-24) Some deletes do not look like one, and most confirms have no Cancel | tenant | 9 | - |
| [HB-25](README.md#hb-25) "Note" on a vaccine does not look like something that opens | tenant | 5 | - |
| [HB-26](README.md#hb-26) The only guardian is offered Leave, which can only fail | tenant | 5 | - |
| [HB-27](README.md#hb-27) A change outside a sheet is not confirmed | tenant | 3 | KIT-34 |
| [HB-28](README.md#hb-28) "Could not undo that" looks like a success | tenant | 1 | KIT-38 |
| [HB-29](README.md#hb-29) A refused sheet leaves its error on the page behind it | tenant | 4 | - |
| [HB-32](README.md#hb-32) Words from the code reach the parent | tenant | 7 | KIT-46 |
| [HB-33](README.md#hb-33) "The server is not reachable" is said in three ways | tenant | 6 | KIT-11 |
| [HB-34](README.md#hb-34) Section headings and empty states have two styles | tenant | 6 | - |
| [HB-35](README.md#hb-35) Sleep and tummy time rows have no time in the time column | tenant | 6 | - |
| [HB-36](README.md#hb-36) The week strip on the Timeline is a chart with no key | tenant | 3 | - |
| [HB-37](README.md#hb-37) On a phone, Delete visit comes before the notes from the visit | tenant | 3 | - |
| [HB-38](README.md#hb-38) The head of a log sheet takes about 100 px before the first field | tenant | 10 | - |
| [HB-39](README.md#hb-39) A young baby's growth points sit on top of each other | tenant | 3 | - |
| [HB-40](README.md#hb-40) Two selects cut off the value that tells the choices apart | tenant | 6 | - |
| [HB-42](README.md#hb-42) The admin's phone has a tab bar with one tab | tenant | 7 | KIT-24 |
| [HB-43](README.md#hb-43) Export leaves its refusal to the browser | tenant | 1 | KIT-48 |
| [HB-44](README.md#hb-44) Account has no icon and no note in the navigation | kit | 108 | KIT-05 |
| [HB-45](README.md#hb-45) The Account page does not follow the layout of the other pages | kit | 7 | KIT-06 |
| [HB-46](README.md#hb-46) The product has three names | tenant | 21 | - |
| [HB-47](README.md#hb-47) Sign-in does not use the design's fixed sentences | kit | 2 | KIT-11 |
| [HB-48](README.md#hb-48) The password field says its rule twice when it is broken | kit | 2 | KIT-43 |
| [HB-49](README.md#hb-49) The title of a sheet and its Close button are not on one line | kit | 66 | KIT-13 |
| [HB-50](README.md#hb-50) Sign in and Change password leave blank fields to the browser | kit | 2 | KIT-48 |
| [HB-51](README.md#hb-51) A refused password change does not say which password is wrong | kit | 1 | KIT-36 |
| [HB-52](README.md#hb-52) Details and Signed-in devices exist twice | tenant | 3 | - |
| [HB-53](README.md#hb-53) The sentence about signing out stands three times on Notifications | tenant | 3 | - |
| [HB-54](README.md#hb-54) Small gaps in the words of cards | tenant | 6 | - |
| [HB-56](README.md#hb-56) Toasts have two heights | kit | 39 | KIT-40 |
| [HB-57](README.md#hb-57) With the server down, every page becomes a bare page without a style | tenant | 6 | KIT-03 |
| [HB-59](README.md#hb-59) A dose that is taken back leaves nothing due | tenant | 3 | - |
| [HB-60](README.md#hb-60) A second tap on Save logs the feed twice | tenant | 2 | KIT-61 |
| [HB-61](README.md#hb-61) Latest shows yesterday's times without the day | tenant | 3 | - |
| [HB-64](README.md#hb-64) The weight has four labels | tenant | 4 | - |
| [HB-65](README.md#hb-65) Recording a vaccine starts with a list of 27 | tenant | 4 | - |
| [HB-69](README.md#hb-69) The admin's Home says the app's name and offers nothing | tenant | 1 | KIT-23 |
| [HB-70](README.md#hb-70) The current page is not marked in the navigation | kit | 103 | KIT-04 |
| [HB-71](README.md#hb-71) A blank 48 px row sits above every title from 768 px up | kit | 10 | KIT-14 |
| [HB-72](README.md#hb-72) Page titles sit at different heights | kit | 4 | KIT-15 |
| [HB-73](README.md#hb-73) The space under the page header is twice the rhythm | kit | 1 | KIT-16 |
| [HB-74](README.md#hb-74) Group labels look like notes beside the field labels | kit | 9 | KIT-20 |
| [HB-75](README.md#hb-75) One thing has several names | kit | 12 | KIT-37 |
| [HB-76](README.md#hb-76) A failed save on a page is told in a toast that leaves | kit | 1 | KIT-38 |
| [HB-77](README.md#hb-77) Sign in clears the password when the connection was the problem | kit | 2 | KIT-49 |
| [HB-78](README.md#hb-78) Refused forms have no summary | kit | 2 | KIT-50 |
| [HB-80](README.md#hb-80) From 768 px a toast is centered on the window, not on the page | kit | 39 | KIT-62 |
| [HB-81](README.md#hb-81) Every app builds its own list of signed-in devices, or has none | kit | 2 | KIT-63 |
| [HB-82](README.md#hb-82) A failed save in a long sheet is told out of sight | kit | 3 | KIT-64 |
| [HB-83](README.md#hb-83) A refused form leaves its sheet when the sheet was opened with a query | tenant | 2 | KIT-65 |
| [HB-84](README.md#hb-84) After the session has ended, a save that was lost is announced as saved | tenant | 4 | KIT-66 |
| [HB-85](README.md#hb-85) A bottle whose answer was lost is told as not saved | tenant | 1 | KIT-67 |
| [HB-86](README.md#hb-86) Undo over an open sheet empties that sheet | tenant | 1 | KIT-67 |

## Critical

### HB-01

**The Medication page does not show a missed dose** · state · this repository · **fixed**

- **Seen:** A course due at 10:06 was left until after 10:06. Home says "Iron drops · 10:06 · overdue". The line leads to the Medication page, which says "No dose logged yet" and "Next due 2026-12-24 10:06". Nothing there says that today's dose was missed. Two hours after a missed 09:00 dose Home has no line for it any more either, and the card says only "Next due 2026-12-24 09:00": no page tells that it was missed. The design spec says the Due list and each course's next due read the same rows "so the list and the pushes never disagree".
- **Why it matters:** A parent who opens the page to check reads that the next dose is tomorrow. A dose of medicine is skipped.
- **Fix:** The course's card shows what Home shows, by the rule that DueEntries has. ListMedications takes the course's latest past reminder in any state, and returns it only when it is pending or expired, the course is active and has not ended, and the child's overdue window (60 minutes unless a guardian changed it) is not over. To look for the latest one that is not done would be wrong: after today's dose it finds yesterday's missed one (TestDueEntriesTakeTheLatestPastRowInAnyState pins this for Home). CourseCard shows the line first, in the words of Home, "10:06 · overdue", with the Overdue badge that Vaccines uses, and then "Next due". The card of an overdue course comes first. Owner question: may the line stay on the Medication page after that window, until a dose is logged or the next one is due? The answer of 2026-11-23 for the Due list is that a missed dose "then disappears".
- **Code:** api/internal/store/medications.go:266 (due_at > now drops the overdue row); ui/src/lib/components/medication/CourseCard.svelte:62; ui/src/lib/due.ts:43
- **Resolution:** The course’s card has a line and the badge "Overdue" for a missed dose, until a dose for that time is logged or the next one is due (owner, 2026-12-24). A late dose counts for the time that was missed, unless the next one is nearly due, and a course with a missed dose stands first. Home keeps its own window of 60 minutes.
- **Screens:** [Medication, the same dose overdue](screens/medication-overdue/README.md), [Home, a dose overdue](screens/home-overdue/README.md), [Medication, the overdue dose logged by mistake and deleted](screens/medication-dose-taken-back/README.md)

### HB-02

**A refused form in a long sheet looks as if Save did nothing** · usability · this repository · **fixed**

- **Seen:** Save is at the foot of the sheet. After a refusal the sheet does not scroll and the focus stays on Save. At 390 px, with the sheet at y 68 to 844: in Edit details the field message is at y -335 and the summary at -468; in Record a vaccination they are at -1,004 and -1,299; in Add a child no message is on screen. It is the same at 768 and 1280 px, where the sheet is as long.
- **Why it matters:** The person taps Save again and again, then closes the sheet and believes that the vaccination or the change was saved.
- **Fix:** In savedAs, when the result is a failure in a sheet, wait for the render, then focus the first [aria-invalid="true"] control and call scrollIntoView({ block: "center" }); with no such control, focus the alert. One change in lib/drawer.ts covers every sheet.
- **Code:** ui/src/lib/drawer.ts (savedAs, the "failure" branch); ui/src/lib/components/KidForm.svelte:116; ui/src/routes/(app)/kids/[kid]/vaccines/new/+page.svelte:33
- **Same cause as:** KIT-33, KIT-50
- **Resolution:** A refused save brings the first refused field into view and puts the focus there, in every sheet and on every page.
- **Screens:** [Edit details, name blank and born in the future](screens/kid-err-settings/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Record a vaccination, nothing ticked](screens/vaccines-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Add a child, refused](screens/kid-new-refused/README.md) (desktop-1280-light, phone-390-light), [Add a visit, blank](screens/visits-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light)

### HB-03

**The admin's Disable, Enable, New reset link and New invite link answer out of sight, or not at all** · state · this repository · **fixed**

- **Seen:** The answers are written at the top of a page of about 2,500 px. (1) Disabling the only guardian of a child is refused: on a 390 px phone the message was 872 px above the screen, and it does not name the parent. (2) New reset link on a row far down the list: the card with the link ends 1,635 px above the screen at 390 px and 1,462 px at 1280 px. The focus is lost, and the only sign in view is the line "Reset link issued Just now" in the row. The card says that the link is shown only once. (3) After Disable no element of the page says that it was done, at either width. Only the badge and the button of the row change. The action returns { done: true }, which the page never reads.
- **Why it matters:** The admin can believe that a person has lost access when they have not. A link that nobody sees is issued again, and each new one is one more that has to be handed over.
- **Fix:** Build the prototype's sheets. New reset link and New invite link open the sheet "One-time link", with the link, how long it lasts, "Closing this window removes the link. You can issue another.", Copy link and Done. Disable opens the sheet "Disable parent" with its three consequences and the button "Disable {name}". A refusal is an alert in that sheet: "{name} is the only guardian of at least one child. Another guardian must be added first." Toasts: "Disabled {name}", "Enabled {name}" and "Link copied", all of the prototype. The actions return the parent's id and a code. The page adds the name from the row that it shows: a name in an error string is against rule 5 of CLAUDE.md. A child is never named. Without JavaScript the answer stands in that parent's row: the page comes back at #parent-{id} with the disclosure open and the refusal or the link in it.
- **Code:** ui/src/routes/(app)/admin/parents/+page.svelte:168 (pageError, done), :171 (link) and :245 to :290 (the row); admin/parents/+page.server.ts:8 and :58 to :75
- **Same cause as:** KIT-33
- **Resolution:** Built as written: the two links open in the sheet "One-time link", Disable asks in a dialog of its own (owner, 2026-12-24), and a refusal stands in it. What worked is told in a toast.
- **Screens:** [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md), [New reset link from a lower row, what the screen shows](screens/admin-parents-link-low/README.md), [A parent disabled, what the screen shows](screens/admin-parents-disabled/README.md), [One-time link shown once](screens/admin-parents-link/README.md)

### HB-59

**A dose that is taken back leaves nothing due** · state · this repository · **fixed**

- **Seen:** Iron drops were due at 11:06 and overdue. A dose was logged and then deleted. Home then has no line for Iron drops, and the Medication page says "No dose logged yet" and "Next due 2026-12-24 11:06". Logging a dose sets the reminder to done, and nothing opens it again. The same holds for a dose that is moved to another time: the old time stays done (read in the code and its test). Deleting the second of two doses does no harm.
- **Why it matters:** The mistake is corrected and the medicine is still missing, and now no page and no push says so. With Undo after Log dose now (HB-58) it is one tap away.
- **Fix:** DeleteDose, and UpdateDose for the time that the dose leaves, open the reminder again in the same transaction. Which one: the one that markDone takes for that dose, which is the latest occurrence due at most 30 minutes after it (times 08:00 and 12:00, a dose at 11:40: 12:00). markDone writes and stops at a done row, so its lookup becomes a function that returns the occurrence, and both use it. Only if no dose that is left has the same one; for UpdateDose the dose at its new time counts among those left. And only if the course's present timing still gives it (schedule.Occurrences on the course as it is): a done row of an older timing stays in the table, and opened again it would send a push at a time that is no longer right. It becomes pending while it can still be sent (30 minutes after the due time), else expired. No push goes out twice, because a delivery is unique for each reminder and device. A delivery that was cancelled while it waited for a retry stays cancelled: that device gets no push, and the Due list shows the dose. That is accepted. This changes row 15 of docs/superpowers/plans/2026-11-22-sickness-medication-reminders.md, "Editing or deleting a dose does not undo done", a ruling of the plan's author, and the two tests that pin it: doses_test.go:378 (TestEditingADoseMarksTheNewOccurrenceAndKeepsTheOld) and :401 (TestDeleteDoseKeepsDone). New tests: log, delete and find the line in the Due list; two doses, delete one; change the times, then delete.
- **Code:** api/internal/store/doses.go:32 (markDone), :139 (UpdateDose) and :162 (DeleteDose); api/internal/store/doses_test.go:378 and :401
- **Resolution:** A dose that is taken back or moved leaves no trace on its reminders, so the due time is open again (owner, 2026-12-24; this reverses rule D7 of the design handoff).
- **Screens:** [Home, the overdue dose logged by mistake and deleted](screens/home-dose-taken-back/README.md), [Medication, the overdue dose logged by mistake and deleted](screens/medication-dose-taken-back/README.md), [Toast: Dose deleted](screens/dose-toast-deleted/README.md)

### HB-84

**After the session has ended, a save that was lost is announced as saved** · state · this repository · **fixed**

- **Seen:** A bottle was filled in, the session cookie was dropped, and Save was tapped. The sheet closes with what was typed and Sign in opens. After signing in, Home says "Entry added", and no bottle is stored. Undo does the same: a deleted diaper, Undo without a session, sign in, and the Timeline says "Entry restored" while the diaper is gone. So does Cancel visit: "Visit cancelled", and the visit is still upcoming; Restore visit and Delete have the same code. Log dose now, the timers, Reached and Dismiss go to Sign in without a word that nothing was saved (read in the code).
- **Why it matters:** The parent has it in writing that the feed is there. It is missing, and nobody looks for it.
- **Fix:** Without a session the answer to a post is a redirect to /login, and savedAs, takeBack and `done` on the visit page take every redirect for a success. These three and the handler of HB-04 ask the kit's saveFailure(result, online) (KIT-66) which outcome an answer is. The words, with their link or button, come from one table in ui/src/lib/constants.ts, by outcome, in place of the app's two copies of the sentences. Signed out: the sheet or the page and every value stay, no toast appears, and the alert has the link Sign in, which opens in a new tab. The next Save first asks the kit's new route, GET /api/session, who is signed in, and compares it with the username in the page's data. The same person: the save goes on. Nobody: the same alert. Somebody else: nothing is sent, and an alert appears. No answer: nothing is sent, and the sentence for no connection or a failing server applies. adminMay in lib/slots/handle.ts gets /api/session; without it the admin is redirected to the parents' list. A failed Undo says "Could not undo that" and offers Sign in (HB-28). The words until the owner answers question 14: "Couldn't save." for both, and for somebody else that means without a reason. With a yes: "You've been signed out, so this wasn't saved. Sign in, then save again." and "Someone else is signed in on this device." with the button Reload. A yes changes the table and nothing else. Waits for the kit release that has saveFailure. Tests: drop the cookie, save, find the sheet open and no toast; the same for Cancel visit; sign in as another parent, save, find nothing sent. Owner question: may DESIGN 8.2 take the two sentences?
- **Code:** ui/src/lib/drawer.ts:44 and :45 (OFFLINE, SERVER_ERROR), takeBack and savedAs; ui/src/routes/(app)/kids/[kid]/visits/[visit]/+page.svelte:66 (done); ui/src/lib/slots/handle.ts:22 (adminMay)
- **Same cause as:** KIT-66
- **Resolution:** A save without a session is never told as saved: the form stays with everything typed and says "You’ve been signed out, so this wasn’t saved. Sign in, then save again." When somebody else has signed in since, nothing is sent (words: owner, 2026-12-24).
- **Screens:** [Save a bottle after the session has ended](screens/log-signed-out/README.md), [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md), [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md), [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md)

## Major

### HB-04

**One failed tap on a page replaces the whole page with an error page** · state · this repository · **fixed**

- **Seen:** With the API unreachable, End sleep, Log dose now, Reached and Dismiss each leave the page for "The app cannot reach its server right now / Error 503". Saving Details on Account does the same. With no connection, Cancel visit gives "Something went wrong / Error 500". The page, its scroll position and a typed amount are gone. In a sheet the same failure keeps everything and says "Couldn't save."
- **Why it matters:** At night, on weak Wi-Fi, one tap loses the page with the running timer on it. DESIGN 8.2 says that offline and server errors must keep the typed values.
- **Fix:** A failure is told where the button is, and the page stays (KIT-38). One submit handler for the forms on a page: where the kit's saveFailure(result, online) names a failure (KIT-66, KIT-67), it does not call update() and shows the words for it (HB-84, HB-85) in an Alert, in the card, row or section that the form is in: the timer card, the course card, the milestone's row, the vaccine's line, above the visit's actions, the Details card. Typed values stay, the same button is the retry, and the alert goes at the next submit. No toast. A 404 still opens the Not found page, as in savedAs. The other plain use:enhance forms take the handler too: Start sleep and Start tummy time, the growth units, Dismiss earlier vaccines and its Undo, Leave this child, Devices, the ntfy and device forms on Notifications, and the admin's forms. The handler waits for the kit release that has saveFailure: with the two sentences that the app has today, a dose that was stored would read "this wasn't saved".
- **Code:** ui/src/lib/components/RunningTimer.svelte:64 (else await update()); ui/src/lib/components/medication/DoseForm.svelte:28; ui/src/lib/components/milestones/Checklist.svelte:92; ui/src/lib/components/vaccines/VaccineGroup.svelte:143 and :162; ui/src/routes/(app)/kids/[kid]/visits/[visit]/+page.svelte:66; ui/src/lib/components/account/here.ts (inSection); ui/src/lib/components/QuickLog.svelte:101; ui/src/lib/components/NotificationDevice.svelte:38 and :78; ui/src/routes/(app)/kids/[kid]/+page.svelte:103, growth/+page.svelte:64 and vaccines/+page.svelte:286; ui/src/routes/(app)/account/notifications/+page.svelte; ui/src/routes/(app)/admin/parents/+page.svelte
- **Same cause as:** KIT-38
- **Resolution:** Every form on a page keeps its page and says the failure next to its button, with the kit’s words for each outcome.
- **Screens:** [End a timer while the API is unreachable](screens/home-err-timer/README.md), [Log a dose while the API is unreachable](screens/medication-err-log-dose/README.md), [Tap Reached while the API is unreachable](screens/milestones-err-reached/README.md), [Dismiss a vaccine line while the API is unreachable](screens/vaccines-err-server/README.md), [Save your details while the API is unreachable](screens/account-err-server/README.md), [Cancel a visit with no connection](screens/visits-err-offline/README.md)

### HB-05

**Saving an entry that someone else deleted opens the Not found page** · state · this repository · **fixed**

- **Seen:** Two people had one entry open. One deleted it, the other pressed Save. The sheet, the Timeline and the typed values are replaced by "Not found. We can't find that page. It may not exist, or you may not have access to it." The design has a sentence for this: "Someone deleted this entry, so it can't be saved. It's been removed from your list."
- **Why it matters:** Two parents log the same baby, so this happens. The page suggests that the child or the access is gone.
- **Fix:** Only for a form that edits an existing record: on a 404, savedAs closes the sheet, reloads the list and shows the fixed sentence of DESIGN 8.2 as a 9 s alert toast (PATTERNS P1: "toast, row removed"). If the list answers 404 too, the child or the access is gone, and the Not found page is right. A form that adds a record keeps the Not found page.
- **Code:** ui/src/lib/drawer.ts (if (result.status === 404) return update(...)); an option for the edit forms, savedAs("…", { edits: true })
- **Resolution:** In a sheet: it closes, the list loads again and a toast says that somebody deleted the entry. An edit form opened as a page of its own, and every Delete, keep the Not found page.
- **Screens:** [Save an entry someone else deleted](screens/entry-err-gone/README.md)

### HB-06

**The one overdue vaccine is buried under the ones already given** · hierarchy · this repository · **fixed**

- **Seen:** On Mila's page the only overdue dose, Rotavirus dose 1, starts at y 2,083 of 5,699 px at 390 px. Six Given cards of 150 to 171 px come first in the same group. Every antigen has a card of its own, so one 6-in-1 injection is several cards. Each open line also shows a reason select and a Dismiss button, ten times on this page, so a line is 178 to 216 px. A 2-year-old with one record gets 11,819 px, about 14 screens. The baseline is about 2,000 px: pages/vaccines.md has "one 6-in-1 card, not six rows" and one Dismiss button of 98 px on an open line.
- **Why it matters:** The question at the clinic is "what is missing?". Today the answer takes five screens of scrolling.
- **Fix:** Build what the page spec has. One card for each schedule group, dose and state, "6-in-1 · dose 2", with its antigens on the second line, in place of one card for each antigen. A group in which some antigens are given and some are open becomes two cards, and each names its own antigens, so a missing one is never hidden behind a given one. On an open line only the window and Dismiss. The reason is asked after the tap, in the Dismiss sheet of the prototype. Dismiss posts every line of its card, and Undo brings all of them back. The contract takes one line in a request today, for Dismiss and for its Undo, so both requests get a repeated field, and the store writes the lines in one transaction. Owner question: may the open doses come first in a group, the given ones fold into one row, "6 given", and the group's header name the open dose? The baseline has none of the three.
- **Code:** ui/src/lib/components/vaccines/VaccineGroup.svelte; ui/src/routes/(app)/kids/[kid]/vaccines/+page.svelte; vaccines/+page.server.ts:37; proto/happybabytracker/v1 (SetVaccineDismissalRequest, ClearVaccineDismissalRequest)
- **Resolution:** Open doses come first, the given ones fold into "6 given", and the head of a group names its open dose (owner, 2026-12-24). One card for each dose, and Dismiss is a sheet of its own that names its vaccines.
- **Screens:** [Vaccines](screens/vaccines/README.md), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md)

### HB-07

**The growth chart has no axis titles** · accessibility · this repository · **fixed**

- **Seen:** The baseline draws "Corrected age, months" under the chart. The app has that text and "Weight (kg)" in the page, but neither is drawn: their namespace is XHTML and their box is 0 by 0 px. Svelte compiles a <text> at the top level of a snippet as HTML. The tick numbers, inside {#each}, are SVG and do show. The test passes because it only checks that the text exists.
- **Why it matters:** A chart with "0 5 10 15" on both sides does not say kilograms, pounds or months. For a baby born early it also hides that the ages are corrected.
- **Fix:** Wrap the snippet's content in one <g>, or move it to a component with <svelte:options namespace="svg" />, and draw "Corrected age, months" as in the baseline. Check in the test that the title's box is larger than 0. Owner question: may the vertical axis get its title too, "Weight, kg"? The baseline has none.
- **Code:** ui/src/lib/components/GrowthChart.svelte:154 and :169
- **Resolution:** Both axes have their titles, "Corrected age, months" and "Weight (kg)" (owner, 2026-12-24).
- **Screens:** [Growth, weight](screens/growth/README.md), [Growth, head circumference](screens/growth-head/README.md), [Growth, a measurement selected](screens/growth-selected/README.md), [Growth, two measurements](screens/growth-sparse/README.md), [Toast: Measurement added](screens/growth-toast-added/README.md)

### HB-08

**The key of the growth chart gives the child the line of the 50th percentile** · visual · this repository · **fixed**

- **Seen:** The key shows the child as a solid grey line. On the chart the only solid grey line is the 50th percentile. The child is drawn as red points on a red line. The baseline has the same key.
- **Why it matters:** A parent who reads the key takes the median curve for their own child.
- **Fix:** Draw the key as the chart does: a line in stroke-primary with one 3 px point in fill-primary, and leave the 50th percentile to the label at the end of its line. Owner question: may the key change so? The baseline has the same wrong key.
- **Code:** ui/src/lib/components/GrowthChart.svelte:264
- **Resolution:** The key shows the child as the chart draws it, a line with a point (owner, 2026-12-24).
- **Screens:** [Growth, weight](screens/growth/README.md), [Growth, head circumference](screens/growth-head/README.md), [Growth, a measurement selected](screens/growth-selected/README.md), [Growth, two measurements](screens/growth-sparse/README.md), [Toast: Measurement added](screens/growth-toast-added/README.md), [Toast: Measurement deleted](screens/growth-toast-deleted/README.md)

### HB-09

**Show doses seems to do nothing on a phone** · usability · this repository · **fixed**

- **Seen:** The tap reloads the page at the top. The only change, the heading "Recent doses" that becomes "Doses of Amoxicillin suspension", is at y 1,211 on a screen of 844 px. The button looks the same as before and the focus is not moved.
- **Why it matters:** The person taps again, or gives up before finding the history of the medicine.
- **Fix:** Link to the list: add #doses-heading to the href, give the heading tabindex="-1" and scroll-mt-4, and mark the button of the filtered course with aria-pressed and the chip fill.
- **Code:** ui/src/lib/components/medication/CourseCard.svelte:68; ui/src/routes/(app)/kids/[kid]/medication/+page.svelte:133
- **Resolution:** Show doses goes to the list of doses. The button of the chosen course is marked with `aria-current`, since `aria-pressed` is not allowed on a link.
- **Screens:** [Medication, doses of one course](screens/medication-filtered/README.md) (phone-390-light)

### HB-10

**On a phone the Timeline starts under the fold** · hierarchy · this repository · **fixed**

- **Seen:** At 390 by 844 px the first entry starts at y 933. Above it are the Since last card, the week strip, two date fields, nine filter chips in five rows (y 526 to 734) and a Show button. The baseline shows the first entry at about y 654. At 1280 px it is at y 226, which is good.
- **Why it matters:** The page answers "what happened today?" and does not show it. The chips also wait for Show, which is easy to miss.
- **Fix:** Below 1280 px, put the dates, the chips and Show in one closed disclosure of 48 px, "Filter: 7 days, all", after the week strip, open when a filter is on. Owner question: may the filter fold on a phone? The baseline draws it open.
- **Code:** ui/src/routes/(app)/kids/[kid]/timeline/+page.svelte
- **Resolution:** Below 1280 px the filter is folded into one row that says what is on (owner, 2026-12-24).
- **Screens:** [Timeline](screens/timeline/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Entry deleted, Undo toast](screens/undo-toast/README.md) (phone-390-dark, phone-390-light)

### HB-11

**The header has no bell, so Notifications is hard to find** · usability · this repository · **fixed**

- **Seen:** DESIGN 3.2 puts a 48 px bell in the header that leads to the notification settings, and the wiki describes it. The header shows only the child and the role. The one way there is a row in the last card of Account, at y 2,807 on a phone for a person with many devices. No page of a child has the bell; the account pages have none either.
- **Why it matters:** Dose reminders depend on this page. A parent who never opens Account does not find out that they exist.
- **Fix:** Add the bell to the header snippet beside the role badge: a 48 px ghost icon button named "Notifications", href /account/notifications, with aria-current="page" there.
- **Code:** ui/src/lib/slots/Layout.svelte (kidRole)
- **Resolution:** Built as the prototype draws it: a bordered button of 48 px, "Notification settings", on every page of a parent.
- **Screens:** [My account](screens/account/README.md), [Home, a dense day](screens/home/README.md), [Home, as a caregiver](screens/home-caregiver/README.md), [Leave this child, confirm](screens/home-leave/README.md), [Home, a 2-year-old with a long name](screens/home-sparse/README.md), [Home, two timers running](screens/home-running/README.md), [Choose child (no-JS page)](screens/choose-child/README.md), [Log a bottle, as a page (no-JS route)](screens/log-bottle-page/README.md), [Log sleep, as a page](screens/log-sleep-page/README.md), [Entry deleted, Undo toast](screens/undo-toast/README.md), [Timeline](screens/timeline/README.md), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md), [Timeline, range refused](screens/timeline-refused/README.md), [Timeline, nothing in range](screens/timeline-empty/README.md), [Growth, weight](screens/growth/README.md), [Growth, head circumference](screens/growth-head/README.md), [Growth, a measurement selected](screens/growth-selected/README.md), [Growth, two measurements](screens/growth-sparse/README.md), [Vaccines](screens/vaccines/README.md), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md), [Medication](screens/medication/README.md), [Medication, doses of one course](screens/medication-filtered/README.md), [Medication, switched off](screens/medication-off/README.md), [Log dose now tapped a second time](screens/dose-logged-twice/README.md), [Dose logged](screens/dose-logged/README.md), [Visits](screens/visits/README.md), [Visits, none yet](screens/visits-empty/README.md), [A visit to come](screens/visit-upcoming/README.md), [A past visit, recorded](screens/visit-recorded/README.md), [Delete a visit, confirm](screens/visit-delete/README.md), [Milestones](screens/milestones/README.md), [Milestones, a 2-year-old](screens/milestones-toddler/README.md), [Export PDF](screens/export/README.md), [Export PDF, refused](screens/export-refused/README.md), [Child profile](screens/kid-profile/README.md), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md), [Child settings, as a page](screens/kid-settings-page/README.md), [Access page](screens/access/README.md), [Modules page](screens/modules/README.md), [Your details](screens/account-profile/README.md), [Signed-in devices](screens/account-sessions/README.md), [Notifications](screens/account-notifications/README.md), [Home without JavaScript](screens/home-nojs/README.md), [Toast: Entry added](screens/log-toast-added/README.md), [Toast: Entry saved](screens/log-toast-saved/README.md), [Toast: Entry restored](screens/log-toast-restored/README.md), [Toast: Could not undo that](screens/log-toast-undo-failed/README.md), [Toast: Measurement added](screens/growth-toast-added/README.md), [Toast: Measurement saved](screens/growth-toast-saved/README.md), [Toast: Measurement deleted](screens/growth-toast-deleted/README.md), [Save tapped twice while the first is on its way: two bottles](screens/log-saved-twice/README.md), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md), [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md), [Toast: Course added](screens/medication-toast-added/README.md), [Toast: Course saved](screens/medication-toast-saved/README.md), [Toast: Course deleted](screens/medication-toast-deleted/README.md), [Toast: Dose saved](screens/dose-toast-saved/README.md), [Toast: Dose deleted](screens/dose-toast-deleted/README.md), [Toast: Visit added](screens/visits-toast-added/README.md), [Toast: Visit saved](screens/visits-toast-saved/README.md), [Toast: Visit recorded](screens/visits-toast-recorded/README.md), [Toast: Visit cancelled](screens/visits-toast-cancelled/README.md), [Toast: Visit restored](screens/visits-toast-restored/README.md), [Toast: Visit deleted](screens/visits-toast-deleted/README.md), [Toast: Milestone saved](screens/milestones-toast-saved/README.md), [Toast: Milestone removed](screens/milestones-toast-removed/README.md), [Toast: Milestone restored](screens/milestones-toast-restored/README.md), [Toast: Modules saved](screens/modules-toast-saved/README.md), [Toast: Details saved](screens/kid-toast-saved/README.md), [Toast: Child added](screens/kid-toast-added/README.md), [Delete a child, the name does not match](screens/kid-err-delete-name/README.md), [Toast: You left](screens/access-toast-left-sheet/README.md), [Start sleep while a sleep timer runs](screens/log-err-timer-running/README.md), [Dismiss older lines, no date](screens/vaccines-err-dismiss/README.md), [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md), [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md), [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md), [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md), [Home, the overdue dose logged by mistake and deleted](screens/home-dose-taken-back/README.md), [Medication, the overdue dose logged by mistake and deleted](screens/medication-dose-taken-back/README.md), [Home, a dose overdue](screens/home-overdue/README.md), [Medication, the same dose overdue](screens/medication-overdue/README.md), [Export PDF, start before birth](screens/export-err-range/README.md), [Change password, current one wrong](screens/account-err-password-wrong/README.md), [Change password, the two differ](screens/account-err-password-mismatch/README.md), [Change password, blank](screens/account-err-password-blank/README.md), [Your details, saved](screens/account-profile-saved/README.md), [Notifications, blocked by the browser](screens/account-notifications-err-blocked/README.md), [Notifications, could not be turned on](screens/account-notifications-err-failed/README.md), [Notifications, ntfy on and New topic open](screens/account-notifications-ntfy-on/README.md), [Notifications, ntfy children saved](screens/account-notifications-saved/README.md), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md)

### HB-12

**The links inside the log sheets are 18 px high** · accessibility · this repository · **fixed**

- **Seen:** "Advanced: volume per source" is 189 by 18 px, "Advanced: weigh before and after" 216 by 18, "Advanced: volume per side" 173 by 18, "Use one total" 85 by 18 and "Export a PDF first" 109 by 18. DESIGN 5 asks for at least 44 px on everything that can be tapped.
- **Why it matters:** These are used with one thumb in the dark. A miss hits the field next to it.
- **Fix:** One layout for the head of a log sheet, together with HB-38. The 48 px block with the title and Close (KIT-13), then "Times are in Europe/Madrid" (20 px) right under it, as in the prototype, then the link in a row of 44 px ("inline-flex min-h-11 items-center") with no gap of its own, then the first label. Without a link there are 14 px between the note and the first label. That is 112 px with a link and 82 px without one, where today they are 137 and 103. "Use one total" and "Export a PDF first" get the same class.
- **Code:** ui/src/lib/components/entry/TrackerForm.svelte:78; ui/src/lib/components/entry/SourceVolumes.svelte; ui/src/routes/(app)/kids/[kid]/settings/+page.svelte
- **Resolution:** The link is a target of 44 px in a row of its own, and Close stands on the line of the title.
- **Screens:** [Log a bottle sheet](screens/log-bottle/README.md), [Log a bottle, volume per source](screens/log-bottle-sources/README.md) (desktop-1280-light, phone-390-light), [Log a bottle, refused](screens/log-bottle-refused/README.md), [Log a bottle, no connection](screens/log-bottle-offline/README.md), [Log a bottle, as a page (no-JS route)](screens/log-bottle-page/README.md), [Log nursing sheet](screens/log-nursing/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log pumping sheet](screens/log-pumping/README.md), [Edit bottle sheet](screens/edit-bottle/README.md), [Edit nursing sheet](screens/edit-nursing-weighed/README.md), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md), [Save tapped, the answer still on its way](screens/log-saving/README.md), [Delete a child, the name does not match](screens/kid-err-delete-name/README.md), [Log nursing, end before start](screens/log-err-nursing/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log pumping, blank](screens/log-err-pumping/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log a bottle, volume and time out of range](screens/log-err-bottle-range/README.md), [Log nursing, no connection, seen from Save](screens/log-err-save-offline/README.md) (desktop-1280-light, landscape-844-light, phone-390-light), [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md), [Log a bottle, stored, the answer lost on the way](screens/log-err-lost-answer/README.md), [Undo tapped over an open sheet: what was typed is gone](screens/undo-over-sheet/README.md), [Save a bottle while the API is unreachable](screens/log-err-api-down/README.md), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md)

### HB-13

**On a wide screen the header is not in the content block** · layout · kit · **fixed**

- **Seen:** At 1280 px the child button starts at x 241 and the title under it at x 293. The role badge ends at x 1,264 and the content at x 1,213. At 1920 px the child button is 372 px to the left of the content. DESIGN 2.1 puts the header inside the centered 920 px block. The admin's pages and the page of a parent with no child have no block at all: their content sits against the side navigation.
- **Why it matters:** The page has two left edges, and on a large screen the child's name is far from the child's data.
- **Fix:** A Page component with the block built in: one column to 1279 px (720, or 448 for a form), then 448 + 24 + 448 centred, with Page.Main and Page.Aside; the title row spans both, and so does any other child of Page: controls, an alert, a table. FormFrame keeps its 920 px block and offers the same two columns: a form without optional fields uses the left one only, one with its own grid keeps it. Column map: Users, Roles and Access tokens left, their note right; Account: roles and password left, single sign-on and the tenant's sections right; Add user: username and passwords left, Roles right, buttons last on the left. A right column with little in it is accepted by 2.1. A tenant's section may name its column (`column: 'main'` in account-sections; right without it), because an approved design can have it on the left. In happybabytracker: the pages keep their own columns, and the page of a parent with no child and the admin's Home move into the block.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/app-shell/app-shell.svelte:153; ui/packages/tenant-kit-ui/src/lib/patterns/FormFrame.svelte
- **Same cause as:** KIT-06
- **Resolution:** Came with tenant kit v1.7.0: the header row and the content share one block from 1280 px.
- **Screens:** [Home, a dense day](screens/home/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Home, as a caregiver](screens/home-caregiver/README.md) (desktop-1280-light), [Leave this child, confirm](screens/home-leave/README.md) (desktop-1280-light), [Home, a 2-year-old with a long name](screens/home-sparse/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Home, two timers running](screens/home-running/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Choose child (no-JS page)](screens/choose-child/README.md) (desktop-1280-light), [Log a bottle, as a page (no-JS route)](screens/log-bottle-page/README.md) (desktop-1280-light), [Log sleep, as a page](screens/log-sleep-page/README.md) (desktop-1280-light), [Entry deleted, Undo toast](screens/undo-toast/README.md) (desktop-1280-light), [Timeline](screens/timeline/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md) (desktop-1280-light), [Timeline, range refused](screens/timeline-refused/README.md) (desktop-1280-light), [Timeline, nothing in range](screens/timeline-empty/README.md) (desktop-1280-light), [Growth, weight](screens/growth/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Growth, head circumference](screens/growth-head/README.md) (desktop-1280-light), [Growth, a measurement selected](screens/growth-selected/README.md) (desktop-1280-light), [Growth, two measurements](screens/growth-sparse/README.md) (desktop-1280-light), [Vaccines](screens/vaccines/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md) (desktop-1280-light), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md) (desktop-1280-light), [Medication](screens/medication/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Medication, doses of one course](screens/medication-filtered/README.md) (desktop-1280-light), [Medication, switched off](screens/medication-off/README.md) (desktop-1280-light), [Log dose now tapped a second time](screens/dose-logged-twice/README.md) (desktop-1280-light), [Dose logged](screens/dose-logged/README.md) (desktop-1280-light), [Visits](screens/visits/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Visits, none yet](screens/visits-empty/README.md) (desktop-1280-light), [A visit to come](screens/visit-upcoming/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [A past visit, recorded](screens/visit-recorded/README.md) (desktop-1280-light), [Delete a visit, confirm](screens/visit-delete/README.md) (desktop-1280-light), [Milestones](screens/milestones/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Milestones, a 2-year-old](screens/milestones-toddler/README.md) (desktop-1280-light), [Export PDF](screens/export/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Export PDF, refused](screens/export-refused/README.md) (desktop-1280-light), [Child profile](screens/kid-profile/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md) (desktop-1280-light), [Child settings, as a page](screens/kid-settings-page/README.md) (desktop-1280-light), [Access page](screens/access/README.md) (desktop-1280-light), [Modules page](screens/modules/README.md) (desktop-1280-light), [Notifications](screens/account-notifications/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Toast: Entry added](screens/log-toast-added/README.md) (desktop-1280-light), [Toast: Entry saved](screens/log-toast-saved/README.md) (desktop-1280-light), [Toast: Entry restored](screens/log-toast-restored/README.md) (desktop-1280-light), [Toast: Could not undo that](screens/log-toast-undo-failed/README.md) (desktop-1280-light), [Toast: Measurement added](screens/growth-toast-added/README.md) (desktop-1280-light), [Toast: Measurement saved](screens/growth-toast-saved/README.md) (desktop-1280-light), [Toast: Measurement deleted](screens/growth-toast-deleted/README.md) (desktop-1280-light), [Save tapped twice while the first is on its way: two bottles](screens/log-saved-twice/README.md) (desktop-1280-light), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md) (desktop-1280-light), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md) (desktop-1280-light), [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md) (desktop-1280-light), [Toast: Course added](screens/medication-toast-added/README.md) (desktop-1280-light), [Toast: Course saved](screens/medication-toast-saved/README.md) (desktop-1280-light), [Toast: Course deleted](screens/medication-toast-deleted/README.md) (desktop-1280-light), [Toast: Dose saved](screens/dose-toast-saved/README.md) (desktop-1280-light), [Toast: Dose deleted](screens/dose-toast-deleted/README.md) (desktop-1280-light), [Toast: Visit added](screens/visits-toast-added/README.md) (desktop-1280-light), [Toast: Visit saved](screens/visits-toast-saved/README.md) (desktop-1280-light), [Toast: Visit recorded](screens/visits-toast-recorded/README.md) (desktop-1280-light), [Toast: Visit cancelled](screens/visits-toast-cancelled/README.md) (desktop-1280-light), [Toast: Visit restored](screens/visits-toast-restored/README.md) (desktop-1280-light), [Toast: Visit deleted](screens/visits-toast-deleted/README.md) (desktop-1280-light), [Toast: Milestone saved](screens/milestones-toast-saved/README.md) (desktop-1280-light), [Toast: Milestone removed](screens/milestones-toast-removed/README.md) (desktop-1280-light), [Toast: Milestone restored](screens/milestones-toast-restored/README.md) (desktop-1280-light), [Toast: Modules saved](screens/modules-toast-saved/README.md) (desktop-1280-light), [Toast: Details saved](screens/kid-toast-saved/README.md) (desktop-1280-light), [Toast: Child added](screens/kid-toast-added/README.md) (desktop-1280-light), [Delete a child, the name does not match](screens/kid-err-delete-name/README.md) (desktop-1280-light), [Toast: You left](screens/access-toast-left-sheet/README.md) (desktop-1280-light), [Start sleep while a sleep timer runs](screens/log-err-timer-running/README.md) (desktop-1280-light), [Dismiss older lines, no date](screens/vaccines-err-dismiss/README.md) (desktop-1280-light), [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md) (desktop-1280-light), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md) (desktop-1280-light), [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md) (desktop-1280-light), [Home, the overdue dose logged by mistake and deleted](screens/home-dose-taken-back/README.md) (desktop-1280-light), [Medication, the overdue dose logged by mistake and deleted](screens/medication-dose-taken-back/README.md) (desktop-1280-light), [Home, a dose overdue](screens/home-overdue/README.md) (desktop-1280-light), [Medication, the same dose overdue](screens/medication-overdue/README.md) (desktop-1280-light), [Export PDF, start before birth](screens/export-err-range/README.md) (desktop-1280-light), [Notifications, blocked by the browser](screens/account-notifications-err-blocked/README.md) (desktop-1280-light), [Notifications, could not be turned on](screens/account-notifications-err-failed/README.md) (desktop-1280-light), [Notifications, ntfy on and New topic open](screens/account-notifications-ntfy-on/README.md) (desktop-1280-light), [Notifications, ntfy children saved](screens/account-notifications-saved/README.md) (desktop-1280-light), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md) (desktop-1280-light), [Admin home](screens/admin-home/README.md) (desktop-1280-light), [Admin parents](screens/admin-parents/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light), [Create parent, refused](screens/admin-parents-create/README.md) (desktop-1280-light), [One-time link shown once](screens/admin-parents-link/README.md) (desktop-1280-light), [New reset link from a lower row, what the screen shows](screens/admin-parents-link-low/README.md) (desktop-1280-light), [A parent disabled, what the screen shows](screens/admin-parents-disabled/README.md) (desktop-1280-light), [Disable a parent, confirm](screens/admin-parents-disable/README.md) (desktop-1280-light), [Create parent, username taken](screens/admin-err-taken/README.md) (desktop-1280-light), [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md) (desktop-1280-light), [Home, a parent with no child](screens/home-new-parent/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light)

### HB-44

**Account has no icon and no note in the navigation** · consistency · kit · **fixed**

- **Seen:** In the side navigation and the More sheet every entry has an icon but Account, which leaves a hole where the icon goes. In More it is also the only row with nothing at the right.
- **Why it matters:** It looks like a child of Child profile, not like a page of its own.
- **Fix:** The package exports the icons of the kit's own entries and of Home (navIcons), the generated layout passes them, and an entry without an icon gets a small dot, so the column never has a hole. The layout cannot import an icon library itself: ui/package.json is the tenant's and need not have one. nav.ts is typed NavEntry[], so a tenant can give an icon and mark an entry primary, which its type forbids today; a tenant with entries of its own adds @lucide/svelte at the kit's version, as one already does. In happybabytracker: nothing to build; lib/nav-icons.ts keeps the icons of its own entries.
- **Code:** go/scaffold/templates/ui/kit/ui/src/routes/(app)/+layout.svelte.tmpl
- **Same cause as:** KIT-05
- **Resolution:** Came with tenant kit v1.7.0: its own entries have icons, and an entry without one gets a dot.
- **Screens:** [More sheet](screens/more-sheet/README.md), [My account](screens/account/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Home, a dense day](screens/home/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Home, as a caregiver](screens/home-caregiver/README.md) (desktop-1280-light, tablet-768-light), [Leave this child, confirm](screens/home-leave/README.md) (desktop-1280-light), [Home, a 2-year-old with a long name](screens/home-sparse/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Home, a parent with no child](screens/home-new-parent/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Home, two timers running](screens/home-running/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Choose child (no-JS page)](screens/choose-child/README.md) (desktop-1280-light, tablet-768-light), [Log a bottle, as a page (no-JS route)](screens/log-bottle-page/README.md) (desktop-1280-light, tablet-768-light), [Log sleep, as a page](screens/log-sleep-page/README.md) (desktop-1280-light), [Entry deleted, Undo toast](screens/undo-toast/README.md) (desktop-1280-light, tablet-768-light), [Timeline](screens/timeline/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md) (desktop-1280-light, tablet-768-light), [Timeline, range refused](screens/timeline-refused/README.md) (desktop-1280-light), [Timeline, nothing in range](screens/timeline-empty/README.md) (desktop-1280-light, tablet-768-light), [Growth, weight](screens/growth/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Growth, head circumference](screens/growth-head/README.md) (desktop-1280-light, tablet-768-light), [Growth, a measurement selected](screens/growth-selected/README.md) (desktop-1280-light, tablet-768-light), [Growth, two measurements](screens/growth-sparse/README.md) (desktop-1280-light, tablet-768-light), [Vaccines](screens/vaccines/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md) (desktop-1280-light, tablet-768-light), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md) (desktop-1280-light), [Medication](screens/medication/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Medication, doses of one course](screens/medication-filtered/README.md) (desktop-1280-light), [Medication, switched off](screens/medication-off/README.md) (desktop-1280-light, tablet-768-light), [Log dose now tapped a second time](screens/dose-logged-twice/README.md) (desktop-1280-light), [Dose logged](screens/dose-logged/README.md) (desktop-1280-light), [Visits](screens/visits/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Visits, none yet](screens/visits-empty/README.md) (desktop-1280-light), [A visit to come](screens/visit-upcoming/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [A past visit, recorded](screens/visit-recorded/README.md) (desktop-1280-light, tablet-768-light), [Delete a visit, confirm](screens/visit-delete/README.md) (desktop-1280-light), [Milestones](screens/milestones/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Milestones, a 2-year-old](screens/milestones-toddler/README.md) (desktop-1280-light), [Export PDF](screens/export/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Export PDF, refused](screens/export-refused/README.md) (desktop-1280-light), [Child profile](screens/kid-profile/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md) (desktop-1280-light, tablet-768-light), [Child settings, as a page](screens/kid-settings-page/README.md) (desktop-1280-light, tablet-768-light), [Access page](screens/access/README.md) (desktop-1280-light, tablet-768-light), [Modules page](screens/modules/README.md) (desktop-1280-light, tablet-768-light), [Your details](screens/account-profile/README.md) (desktop-1280-light, tablet-768-light), [Signed-in devices](screens/account-sessions/README.md) (desktop-1280-light, tablet-768-light), [Notifications](screens/account-notifications/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Admin home](screens/admin-home/README.md) (desktop-1280-light), [Admin parents](screens/admin-parents/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Create parent, refused](screens/admin-parents-create/README.md) (desktop-1280-light, tablet-768-light), [One-time link shown once](screens/admin-parents-link/README.md) (desktop-1280-light, tablet-768-light), [New reset link from a lower row, what the screen shows](screens/admin-parents-link-low/README.md) (desktop-1280-light), [A parent disabled, what the screen shows](screens/admin-parents-disabled/README.md) (desktop-1280-light), [Disable a parent, confirm](screens/admin-parents-disable/README.md) (desktop-1280-light), [Toast: Entry added](screens/log-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Entry saved](screens/log-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Entry restored](screens/log-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Could not undo that](screens/log-toast-undo-failed/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement added](screens/growth-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement saved](screens/growth-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement deleted](screens/growth-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Save tapped twice while the first is on its way: two bottles](screens/log-saved-twice/README.md) (desktop-1280-light), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md) (desktop-1280-light, tablet-768-light), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course added](screens/medication-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course saved](screens/medication-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course deleted](screens/medication-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Dose saved](screens/dose-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Dose deleted](screens/dose-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit added](screens/visits-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit saved](screens/visits-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit recorded](screens/visits-toast-recorded/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit cancelled](screens/visits-toast-cancelled/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit restored](screens/visits-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit deleted](screens/visits-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone saved](screens/milestones-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone removed](screens/milestones-toast-removed/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone restored](screens/milestones-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Modules saved](screens/modules-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Details saved](screens/kid-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Child added](screens/kid-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Child deleted](screens/kid-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Child deleted from the page the profile links to](screens/kid-deleted-from-page/README.md) (desktop-1280-light, tablet-768-light), [Delete a child, the name does not match](screens/kid-err-delete-name/README.md) (desktop-1280-light, tablet-768-light), [Leave a child from Home: no message](screens/access-toast-left/README.md) (desktop-1280-light, tablet-768-light), [Toast: You left](screens/access-toast-left-sheet/README.md) (desktop-1280-light, tablet-768-light), [Start sleep while a sleep timer runs](screens/log-err-timer-running/README.md) (desktop-1280-light, tablet-768-light), [Dismiss older lines, no date](screens/vaccines-err-dismiss/README.md) (desktop-1280-light, tablet-768-light), [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md) (desktop-1280-light), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md) (desktop-1280-light), [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md) (desktop-1280-light), [Home, the overdue dose logged by mistake and deleted](screens/home-dose-taken-back/README.md) (desktop-1280-light), [Medication, the overdue dose logged by mistake and deleted](screens/medication-dose-taken-back/README.md) (desktop-1280-light), [Home, a dose overdue](screens/home-overdue/README.md) (desktop-1280-light, tablet-768-light), [Medication, the same dose overdue](screens/medication-overdue/README.md) (desktop-1280-light, tablet-768-light), [Export PDF, start before birth](screens/export-err-range/README.md) (desktop-1280-light, tablet-768-light), [Change password, current one wrong](screens/account-err-password-wrong/README.md) (desktop-1280-light, tablet-768-light), [Change password, the two differ](screens/account-err-password-mismatch/README.md) (desktop-1280-light, tablet-768-light), [Change password, blank](screens/account-err-password-blank/README.md) (desktop-1280-light, tablet-768-light), [Your details, saved](screens/account-profile-saved/README.md) (desktop-1280-light, tablet-768-light), [Notifications, blocked by the browser](screens/account-notifications-err-blocked/README.md) (desktop-1280-light, tablet-768-light), [Notifications, could not be turned on](screens/account-notifications-err-failed/README.md) (desktop-1280-light, tablet-768-light), [Notifications, ntfy on and New topic open](screens/account-notifications-ntfy-on/README.md) (desktop-1280-light, tablet-768-light), [Notifications, ntfy children saved](screens/account-notifications-saved/README.md) (desktop-1280-light, tablet-768-light), [Create parent, username taken](screens/admin-err-taken/README.md) (desktop-1280-light, tablet-768-light), [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md) (desktop-1280-light, tablet-768-light), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md) (desktop-1280-light, tablet-768-light)

### HB-45

**The Account page does not follow the layout of the other pages** · layout · kit · **fixed**

- **Seen:** The title is at y 75, right under the child button (the others are at 95 to 104), over a 38 px line and a large gap. At 1280 px everything is in one 448 px column that starts at x 241, not at 293, with 575 px empty at the right. The order is Roles, single sign-on, password, then the person's own name and units, devices and children.
- **Why it matters:** The page that a parent opens to change units starts with a role that they cannot change.
- **Fix:** A Page component with the block built in: one column to 1279 px (720, or 448 for a form), then 448 + 24 + 448 centred, with Page.Main and Page.Aside; the title row spans both, and so does any other child of Page: controls, an alert, a table. FormFrame keeps its 920 px block and offers the same two columns: a form without optional fields uses the left one only, one with its own grid keeps it. Column map: Users, Roles and Access tokens left, their note right; Account: roles and password left, single sign-on and the tenant's sections right; Add user: username and passwords left, Roles right, buttons last on the left. A right column with little in it is accepted by 2.1. A tenant's section may name its column (`column: 'main'` in account-sections; right without it), because an approved design can have it on the left. In happybabytracker: the My profile baseline has Details and the password at the left and the devices and the children at the right. So Details stays left, above Change password, and Devices, Children and Notifications go right. Details names its column (`column: 'main'`); the others need nothing.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/app-shell/app-shell.svelte:153; ui/packages/tenant-kit-ui/src/lib/patterns/FormFrame.svelte
- **Same cause as:** KIT-06
- **Resolution:** Came with tenant kit v1.7.0: Account has the kit’s two columns, with this app’s cards in them.
- **Screens:** [My account](screens/account/README.md), [Change password, current one wrong](screens/account-err-password-wrong/README.md), [Change password, the two differ](screens/account-err-password-mismatch/README.md), [Change password, blank](screens/account-err-password-blank/README.md), [Your details](screens/account-profile/README.md), [Signed-in devices](screens/account-sessions/README.md), [Your details, saved](screens/account-profile-saved/README.md)

### HB-57

**With the server down, every page becomes a bare page without a style** · state · this repository · **fixed**

- **Seen:** With the API down, Home, Timeline and Export show unstyled text at the top left: "The service is not responding, try again soon", "Error 503" and a link "Try again". When the API answers with an error it is "Something went wrong", "Error 500". Pressing Save in a sheet gives the same page and takes the sheet, the page under it and the typed values away. A parent who opens /admin gets "Not found", "Error 404" and a Try again that can only fail again. docs/wiki/Not-built-yet.md lists it under "Other gaps the screenshots show", not under what was left out on purpose.
- **Why it matters:** At night this looks as if the app is gone. Nothing says that the person is still signed in.
- **Fix:** Draw src/error.html like Error.dc.html, which is the design for "any failing route". +error.svelte has its layout, but not its titles. No card: "Happy baby", the title, the sentence, "Error 503" and one button of 52 px, in the colors of the preset, light or dark as the device is, with no script. 503: "The app can’t reach its server right now", "Your sign-in is kept. Try again in a moment.", Try again. 404: "We can’t find that page", "It may not exist, or you may not have access to it.", Go to Home. Any other status: "Something went wrong" with the sentence and the button of 503. The file can only carry the status and the message, so it holds all three, and a style on data-status="%sveltekit.status%" shows one. +error.svelte takes the same titles and sentences, in place of "Not found" and "The app cannot reach its server right now". Both pages treat 504 like 503. The tests that look for "Not found" change with it (13 files in ui/e2e, for example hbt.ts:267 and areas.spec.ts:19), and so does docs/wiki/Error-pages.md. The kit's card (KIT-03) is not used here.
- **Code:** ui/src/error.html; ui/src/routes/+error.svelte:9 to :18; ui/e2e/hbt.ts:267; ui/e2e/areas.spec.ts:19
- **Same cause as:** KIT-03
- **Resolution:** The page for a server that is down has the app’s look, light and dark, with the titles of the prototype.
- **Screens:** [Open the app while the API is unreachable](screens/home-err-api-down/README.md), [Open the app while the API answers 500](screens/home-err-api-500/README.md), [Tap Timeline while the API is unreachable](screens/timeline-err-api-down/README.md), [Open a log sheet while the API is unreachable](screens/log-err-sheet-api-down/README.md), [Download the PDF while the API is unreachable](screens/export-err-server/README.md), [Parents list, as a parent](screens/admin-refused/README.md)

### HB-58

**Nothing confirms a logged dose, so a second one follows, with no way back** · state · this repository · **fixed**

- **Seen:** After Log dose now the only change is a 14 px line in the card, "Last dose logged at 09:40". No toast, and no Undo. A second tap about one second later logs a second dose: the list then has "Vitamin D drops 10:56" twice. While the request runs the button is off, so a double tap is stopped. A tap after the answer is not.
- **Why it matters:** It is medicine. A tired parent who sees no answer taps again. The record then says two doses, and the next one may be left out.
- **Fix:** Keep the 303, so that a reload logs nothing again, and let it carry the id of the new dose, which CreateDose gives: ?logged={id}, an id and never a name. With JavaScript DoseForm reads the id from the redirect, shows the toast "Dose logged", in the word of the button (PATTERNS P3), with Undo, and leaves the id out of the address. Without JavaScript the page looks the dose up for this child and shows "Dose logged" and an Undo button as a status line; an unknown id shows nothing. Undo posts to /medication/doses/{id}?/delete, and the API can take a dose back today. A redirect to the sign-in page has no id, so it confirms nothing (HB-84). HB-59 comes first: without it Undo leaves a dose that nobody gave marked as given.
- **Code:** ui/src/lib/components/medication/DoseForm.svelte:28; ui/src/routes/(app)/kids/[kid]/medication/+page.server.ts:38 to :48; medication/+page.svelte
- **Resolution:** A logged dose is confirmed with "Dose logged" and Undo, also without JavaScript.
- **Screens:** [Dose logged](screens/dose-logged/README.md), [Log dose now tapped a second time](screens/dose-logged-twice/README.md)

### HB-60

**A second tap on Save logs the feed twice** · state · this repository · **fixed**

- **Seen:** While an answer is on its way Save is not off, has no aria-busy and looks as before. With the answer held back by 1.5 s and a second tap after 0.4 s, a bottle, a diaper, a measurement, a visit, a course and a vaccination were each stored twice. One toast, "Entry added", and Today says "Bottles 2 · 240 ml". Start and End of a timer send two requests as well, and the server keeps one. Log dose now has a guard. New reset link and New invite link have none (read in the code): a second tap issues a second link.
- **Why it matters:** The day's total is what the parent tells the doctor. A double feed or a double vaccination is found only by reading the Timeline.
- **Fix:** Waits for the kit release that exports once(submit) (KIT-61); the order is that release, the upgrade here, then this. The app has its own savedAs, so the upgrade alone changes nothing. Wrap savedAs in once(submit), and the plain use:enhance forms too: the timers, the milestones, the vaccines, and the admin's two links. The second submit is dropped, and the button that sent it gets aria-busy and aria-disabled. A test holds the answer back, taps twice and finds one entry. A second Save after a lost answer can still make a double (HB-85). That is work of its own and not part of this. The kit only passes an Idempotency-Key header on to a method marked own_idempotency_key (v1.5.1). The app has to build the rest: a key in each form that adds an entry, the key and a hash of what was sent stored with the entry, a migration with a unique index per person in 14 tables, and the lookup. No request of the contract changes. A second save with changed values is refused with the kit's new sentence, "This was already saved, with the values from before your change. You can change it in the list." (KIT-61). The other way is `replay`: the kit stores and looks up, and keeps every answer for 90 days. Owner question: may the methods that add an entry take such a key, medicine doses first?
- **Code:** ui/src/lib/drawer.ts (savedAs); ui/src/lib/components/RunningTimer.svelte:60; ui/src/lib/components/milestones/Checklist.svelte; ui/src/lib/components/vaccines/VaccineGroup.svelte; ui/src/routes/(app)/admin/parents/+page.svelte:246
- **Same cause as:** KIT-61
- **Resolution:** A second tap on Save, or on any other button that writes, is dropped while the first is under way. A second Save after a lost answer adds nothing either: each form that adds an entry sends a key, which the API stores with the entry (owner, 2026-12-25). Saved again with other values, it says "This was already saved, with the values from before your change. You can change it in the list."
- **Screens:** [Save tapped, the answer still on its way](screens/log-saving/README.md), [Save tapped twice while the first is on its way: two bottles](screens/log-saved-twice/README.md)

### HB-70

**The current page is not marked in the navigation** · usability · kit · **fixed**

- **Seen:** In the side navigation the current entry has a pale orange fill, which is 1.05:1 on the navigation, and orange text. Nothing else marks it.
- **Why it matters:** A person who does not see the orange well cannot tell where they are.
- **Fix:** Use the selected look the kit already has for a radio row and a pressed chip: --accent fill and a 1 px --primary border, in the side navigation and in More. The border, not the fill, carries it (--accent on --card is 1.09:1); hover stays the fill alone. Changes COMPONENTS 10. In happybabytracker: nothing to build; the upgrade brings it in. It is part of owner question 13.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/app-shell/app-shell.svelte:101
- **Same cause as:** KIT-04
- **Resolution:** Came with tenant kit v1.7.0: the current page has the filled and bordered mark in the side navigation and in More.
- **Screens:** [My account](screens/account/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Home, a dense day](screens/home/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Home, as a caregiver](screens/home-caregiver/README.md) (desktop-1280-light, tablet-768-light), [Leave this child, confirm](screens/home-leave/README.md) (desktop-1280-light), [Home, a 2-year-old with a long name](screens/home-sparse/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Home, two timers running](screens/home-running/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Choose child (no-JS page)](screens/choose-child/README.md) (desktop-1280-light, tablet-768-light), [Log a bottle, as a page (no-JS route)](screens/log-bottle-page/README.md) (desktop-1280-light, tablet-768-light), [Log sleep, as a page](screens/log-sleep-page/README.md) (desktop-1280-light), [Entry deleted, Undo toast](screens/undo-toast/README.md) (desktop-1280-light, tablet-768-light), [Timeline](screens/timeline/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md) (desktop-1280-light, tablet-768-light), [Timeline, range refused](screens/timeline-refused/README.md) (desktop-1280-light), [Timeline, nothing in range](screens/timeline-empty/README.md) (desktop-1280-light, tablet-768-light), [Growth, weight](screens/growth/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Growth, head circumference](screens/growth-head/README.md) (desktop-1280-light, tablet-768-light), [Growth, a measurement selected](screens/growth-selected/README.md) (desktop-1280-light, tablet-768-light), [Growth, two measurements](screens/growth-sparse/README.md) (desktop-1280-light, tablet-768-light), [Vaccines](screens/vaccines/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md) (desktop-1280-light, tablet-768-light), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md) (desktop-1280-light), [Medication](screens/medication/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Medication, doses of one course](screens/medication-filtered/README.md) (desktop-1280-light), [Medication, switched off](screens/medication-off/README.md) (desktop-1280-light, tablet-768-light), [Log dose now tapped a second time](screens/dose-logged-twice/README.md) (desktop-1280-light), [Dose logged](screens/dose-logged/README.md) (desktop-1280-light), [Visits](screens/visits/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Visits, none yet](screens/visits-empty/README.md) (desktop-1280-light), [A visit to come](screens/visit-upcoming/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [A past visit, recorded](screens/visit-recorded/README.md) (desktop-1280-light, tablet-768-light), [Delete a visit, confirm](screens/visit-delete/README.md) (desktop-1280-light), [Milestones](screens/milestones/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Milestones, a 2-year-old](screens/milestones-toddler/README.md) (desktop-1280-light), [Export PDF](screens/export/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Export PDF, refused](screens/export-refused/README.md) (desktop-1280-light), [Child profile](screens/kid-profile/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md) (desktop-1280-light, tablet-768-light), [Child settings, as a page](screens/kid-settings-page/README.md) (desktop-1280-light, tablet-768-light), [Access page](screens/access/README.md) (desktop-1280-light, tablet-768-light), [Modules page](screens/modules/README.md) (desktop-1280-light, tablet-768-light), [Your details](screens/account-profile/README.md) (desktop-1280-light, tablet-768-light), [Signed-in devices](screens/account-sessions/README.md) (desktop-1280-light, tablet-768-light), [Notifications](screens/account-notifications/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Toast: Entry added](screens/log-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Entry saved](screens/log-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Entry restored](screens/log-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Could not undo that](screens/log-toast-undo-failed/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement added](screens/growth-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement saved](screens/growth-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement deleted](screens/growth-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Save tapped twice while the first is on its way: two bottles](screens/log-saved-twice/README.md) (desktop-1280-light), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md) (desktop-1280-light, tablet-768-light), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course added](screens/medication-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course saved](screens/medication-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course deleted](screens/medication-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Dose saved](screens/dose-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Dose deleted](screens/dose-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit added](screens/visits-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit saved](screens/visits-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit recorded](screens/visits-toast-recorded/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit cancelled](screens/visits-toast-cancelled/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit restored](screens/visits-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit deleted](screens/visits-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone saved](screens/milestones-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone removed](screens/milestones-toast-removed/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone restored](screens/milestones-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Modules saved](screens/modules-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Details saved](screens/kid-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Child added](screens/kid-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Delete a child, the name does not match](screens/kid-err-delete-name/README.md) (desktop-1280-light, tablet-768-light), [Toast: You left](screens/access-toast-left-sheet/README.md) (desktop-1280-light, tablet-768-light), [Start sleep while a sleep timer runs](screens/log-err-timer-running/README.md) (desktop-1280-light, tablet-768-light), [Dismiss older lines, no date](screens/vaccines-err-dismiss/README.md) (desktop-1280-light, tablet-768-light), [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md) (desktop-1280-light), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md) (desktop-1280-light), [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md) (desktop-1280-light), [Home, the overdue dose logged by mistake and deleted](screens/home-dose-taken-back/README.md) (desktop-1280-light), [Medication, the overdue dose logged by mistake and deleted](screens/medication-dose-taken-back/README.md) (desktop-1280-light), [Home, a dose overdue](screens/home-overdue/README.md) (desktop-1280-light, tablet-768-light), [Medication, the same dose overdue](screens/medication-overdue/README.md) (desktop-1280-light, tablet-768-light), [Export PDF, start before birth](screens/export-err-range/README.md) (desktop-1280-light, tablet-768-light), [Change password, current one wrong](screens/account-err-password-wrong/README.md) (desktop-1280-light, tablet-768-light), [Change password, the two differ](screens/account-err-password-mismatch/README.md) (desktop-1280-light, tablet-768-light), [Change password, blank](screens/account-err-password-blank/README.md) (desktop-1280-light, tablet-768-light), [Your details, saved](screens/account-profile-saved/README.md) (desktop-1280-light, tablet-768-light), [Notifications, blocked by the browser](screens/account-notifications-err-blocked/README.md) (desktop-1280-light, tablet-768-light), [Notifications, could not be turned on](screens/account-notifications-err-failed/README.md) (desktop-1280-light, tablet-768-light), [Notifications, ntfy on and New topic open](screens/account-notifications-ntfy-on/README.md) (desktop-1280-light, tablet-768-light), [Notifications, ntfy children saved](screens/account-notifications-saved/README.md) (desktop-1280-light, tablet-768-light), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md) (desktop-1280-light, tablet-768-light), [Admin home](screens/admin-home/README.md) (desktop-1280-light), [Admin parents](screens/admin-parents/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Create parent, refused](screens/admin-parents-create/README.md) (desktop-1280-light, tablet-768-light), [One-time link shown once](screens/admin-parents-link/README.md) (desktop-1280-light, tablet-768-light), [New reset link from a lower row, what the screen shows](screens/admin-parents-link-low/README.md) (desktop-1280-light), [A parent disabled, what the screen shows](screens/admin-parents-disabled/README.md) (desktop-1280-light), [Disable a parent, confirm](screens/admin-parents-disable/README.md) (desktop-1280-light), [Create parent, username taken](screens/admin-err-taken/README.md) (desktop-1280-light, tablet-768-light), [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md) (desktop-1280-light, tablet-768-light)

### HB-82

**A failed save in a long sheet is told out of sight** · state · kit · **fixed**

- **Seen:** With the connection dropped, seen from Save: on a phone the message ends 1,257 px above the screen in Record a vaccination, 462 px in Edit details and 1 px in Add a visit. In landscape it is above the screen in all ten forms that were tried, by 19 px (Feeding) to 1,710 px. At 1280 px the vaccination and the visit hide it too. The focus stays on Save.
- **Why it matters:** The parent sees a button that does nothing, and closes the sheet in the belief that the vaccination was saved.
- **Fix:** The alert sticks to the top of what scrolls: in the sheet at a negative `top` as large as the sheet's own padding, or the form shows in a gap of 10 px above it; in FormFrame as a page (KIT-38) at 0. Its background is opaque. Save stays under the finger as the retry: FormSheet and FormFrame measure the pressed button before and after the alert appears and scroll by the difference, with the browser's own scroll anchoring off for that moment (Safari has none, Chrome would correct twice). Focus does not move. While the alert stands, the scroller gets a scroll-padding of its height, so that a focused field is never under it. It goes at the next `submit` event of the form, which FormSheet listens to itself. PATTERNS P1 says so. A refusal is not touched: there the focus goes to the first refused field, or to the summary when no field was refused (KIT-50). In happybabytracker: nothing to build; the sheets are the kit's.
- **Code:** ui/packages/tenant-kit-ui/src/lib/patterns/FormSheet.svelte, FormFrame.svelte; ui/design-system/PATTERNS.md P1
- **Same cause as:** KIT-64
- **Resolution:** Came with tenant kit v1.7.0: the alert stays in sight at the top of a long sheet, and Save stays under the finger.
- **Screens:** [Record a vaccination, no connection, seen from Save](screens/vaccines-err-offline/README.md) (desktop-1280-light, landscape-844-light, phone-390-light), [Add a visit, no connection, seen from Save](screens/visits-err-save-offline/README.md) (desktop-1280-light, landscape-844-light, phone-390-light), [Log nursing, no connection, seen from Save](screens/log-err-save-offline/README.md) (landscape-844-light)

### HB-85

**A bottle whose answer was lost is told as not saved** · state · this repository · **fixed**

- **Seen:** A bottle was filled in and saved, the server stored it, and the connection dropped before the answer arrived. The sheet says "Couldn't save. Something went wrong on our side and this wasn't saved. Try again in a moment." The bottle is in the list of the API. Log dose now in the same case opens the error page, "Something went wrong", "Try again in a moment.", and the dose is stored. When the API takes longer than its limit of 5 s, the form says "The app cannot reach its server, try again soon" (read in the code).
- **Why it matters:** The parent does what the app says and saves again, and the day has two bottles or two doses.
- **Fix:** savedAs, takeBack and the handler of HB-04 ask the kit's saveFailure(result, online) (KIT-67), with navigator.onLine read as the button is pressed. The words for its outcome "no answer" stand in the table of HB-84. Until the owner answers question 14: "The app can’t reach its server right now", the 503 title of Error.dc.html, without "Couldn't save." and without "Try again in a moment.". With a yes: "No answer. We can't tell whether it worked. Check before you try again." The API's time limit is this app's own part, because hbt-api.ts maps the API's answers itself: DeadlineExceeded gets the code "no_answer" and keeps its reason, and failAction answers that code with fail(504) and the same words. Then the list must show what is stored. The rule is KIT-67's: a lost answer loads what a stored one would have loaded, through the kit's loadAgain(). So Log dose now loads its page at once, also with an amount filled in, and so do the actions of Notifications, except its two Save forms, and those of the admin's Parents. The page under a sheet loads when the sheet closes. A page of formRoutes that is open as a page does not load, and neither do the Details card and the two Save forms of Notifications (a device, and Reminders through ntfy for), whose second Save sets the same values. Access gives loadAgain its own load, because its list is in the sheet or on the form page itself: refreshDrawer in the sheet, refreshAll as a page (HB-86). It then loads at once, but like every other load only after GET /api/session has answered 200: without a connection refreshAll would put an error page in the place of Access, and refreshDrawer would do nothing and not try again. If Access is closed before that, its load is dropped and the page under it loads: refreshDrawer runs only while the sheet that asked is still the open one. Where a page loads, the lost answer, the 504 included, is shown by the handler of HB-04 and not put into page.form, because the load clears that: on Account the alert of Devices would go. Accepted: the invite and reset forms answer a time-out as today. If the password was stored, the second try says "This link is no longer valid.", and the button under it, "Go to sign in", is the way out. Waits for the same kit release as HB-84. A second Save can still store twice (HB-60, owner question 15). Tests: drop the answer after the entry is stored; refuse the connection; hold the API past its limit, let it go without an `online` event, close the sheet and find the entry; type an amount, drop the answer of Log dose now, and find the dose under "Recent doses" and the amount in its field; drop the answer of Remove access and find the person gone, in the sheet and on the page; keep the connection away after Remove access, find Access and the typed username still there, let it come back, and find the person gone; the same, but close Access, open Log a bottle and type a volume before the connection returns, and find that sheet and the volume still there. Owner question: may DESIGN 8.2 take the sentence?
- **Code:** ui/src/lib/drawer.ts:44, :45, takeBack and savedAs; ui/src/lib/server/hbt-api.ts:1298 to :1300; ui/src/lib/server/outcome.ts:26; ui/src/lib/server/set-password.ts:73
- **Same cause as:** KIT-67
- **Resolution:** A lost answer is told as one: "No answer. We can’t tell whether it worked. Check before you try again." (owner, 2026-12-24). That also holds when the API takes longer than its time limit. Pressing Save again then stores nothing twice (HB-60).
- **Screens:** [Log a bottle, stored, the answer lost on the way](screens/log-err-lost-answer/README.md)

## Minor

### HB-14

**No tab is marked on a child's Home, Access or Edit details** · consistency · this repository · **fixed**

- **Seen:** On the child's Home, which is where the app opens, neither the Home tab nor the side navigation is marked. Access and Edit details, opened as pages, leave Child profile unmarked.
- **Why it matters:** The one page that people open most does not say where they are.
- **Fix:** In slots/Layout.svelte, parentNav gets the path. Home gets match: ["/kids/*"] only when the path is /kids/{id} or /kids/{id}/log/…, because the kit's match takes everything that starts with the pattern, and Home would be marked on Medication when that module is off and has no entry. Child profile gets match: ["/kids/*/access", "/kids/*/settings"].
- **Code:** ui/src/lib/nav.ts:42; ui/src/lib/slots/Layout.svelte
- **Resolution:** Built as written: Home is marked on a child’s Home and on its log forms, Child profile on Access and Edit details.
- **Screens:** [Home, a dense day](screens/home/README.md), [Home, as a caregiver](screens/home-caregiver/README.md), [Leave this child, confirm](screens/home-leave/README.md), [Home, a 2-year-old with a long name](screens/home-sparse/README.md), [Home, two timers running](screens/home-running/README.md), [Home, a dose overdue](screens/home-overdue/README.md), [Home without JavaScript](screens/home-nojs/README.md), [Toast: Entry added](screens/log-toast-added/README.md), [Toast: Child added](screens/kid-toast-added/README.md), [Access page](screens/access/README.md), [Child settings, as a page](screens/kid-settings-page/README.md), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md), [Delete a child, the name does not match](screens/kid-err-delete-name/README.md)

### HB-15

**The current tab is marked by color alone, and More never** · consistency · kit · **fixed**

- **Seen:** On Vaccines, Medication, Visits, Milestones, Export, Child profile and Account no tab is in the primary color at 390 px. The baseline pictures show More as current on these pages. On Timeline and Growth the current tab differs from the others in color only.
- **Why it matters:** On a phone more than half of the pages say nothing about where they are.
- **Fix:** The icon of the current tab sits in a pill with the selected look of KIT-04 (56 by 28 px, --accent, 1 px --primary). More is marked in the same way when the current entry is in its sheet, and gets aria-current="true"; its name stays "More". Changes the current item of DESIGN 3.1 and the Tab bar row of COMPONENTS 10. In happybabytracker: nothing to build; the upgrade brings it in. It is part of owner question 13.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/app-shell/app-shell.svelte:187
- **Same cause as:** KIT-31
- **Resolution:** Came with tenant kit v1.7.0: the current tab has the filled and bordered mark, and More has it when the page is in its sheet.
- **Screens:** [Vaccines](screens/vaccines/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md) (phone-390-dark, phone-390-light), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md) (phone-390-light), [Medication](screens/medication/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Medication, doses of one course](screens/medication-filtered/README.md) (phone-390-light), [Medication, switched off](screens/medication-off/README.md) (phone-390-dark, phone-390-light), [Visits](screens/visits/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Visits, none yet](screens/visits-empty/README.md) (phone-390-light), [A visit to come](screens/visit-upcoming/README.md) (phone-360-light, phone-390-dark, phone-390-light), [A past visit, recorded](screens/visit-recorded/README.md) (phone-390-dark, phone-390-light), [Milestones](screens/milestones/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Milestones, a 2-year-old](screens/milestones-toddler/README.md) (phone-390-light), [Export PDF](screens/export/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Child profile](screens/kid-profile/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Modules page](screens/modules/README.md) (phone-390-dark, phone-390-light), [My account](screens/account/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Notifications](screens/account-notifications/README.md) (phone-360-light, phone-390-dark, phone-390-light)

### HB-16

**A refusal looks like a notice** · visual · this repository · **fixed**

- **Seen:** "Check the fields with a message.", "A child needs at least one guardian." and "This parent is the only guardian" have a 1 px light border on a pale fill, the same box as "Saved" and as the notes on the page. DESIGN 8.1 gives errors a 1.5 px border in the foreground color and a bold lead. "Couldn't save." has that. Of about 55 uses of role="alert" in the app, one asks for the error style.
- **Why it matters:** The box that says that nothing was saved is the quietest thing in the sheet.
- **Fix:** Take the look of DESIGN 8.1, variant="destructive", for every Alert.Root that reports a refusal or a failure. The sentence stays as it is: "Check the fields with a message." is fixed by DESIGN 4.3. Keep the plain box for notices and for "Saved".
- **Code:** ui/src/lib/components/entry/TrackerForm.svelte; ui/src/lib/components/KidForm.svelte; ui/src/routes/(app)/kids/[kid]/access/+page.svelte; ui/src/routes/(app)/admin/parents/+page.svelte:103 and :168
- **Resolution:** Every refusal and failure has the red look of an error. Notices keep the plain box.
- **Screens:** [Log a bottle, refused](screens/log-bottle-refused/README.md), [Log nursing, end before start](screens/log-err-nursing/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log pumping, blank](screens/log-err-pumping/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log a diaper, no kind](screens/log-err-diaper/README.md), [Log a meal, blank](screens/log-err-meal/README.md), [Log a symptom, blank](screens/log-err-symptom/README.md), [Log a bottle, volume and time out of range](screens/log-err-bottle-range/README.md), [Start sleep while a sleep timer runs](screens/log-err-timer-running/README.md), [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md), [Add a measurement, refused](screens/growth-add-refused/README.md), [Add a measurement, out of range and in the future](screens/growth-err-range/README.md), [Add a milestone, blank](screens/milestones-err-blank/README.md), [Mark as reached, date in the future](screens/milestones-err-date/README.md), [After the visit, blank](screens/visits-err-outcome/README.md), [Add a visit, blank](screens/visits-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Provider search, registry not reachable](screens/visits-err-provider/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Record a vaccination, nothing ticked](screens/vaccines-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md), [Edit details, name blank and born in the future](screens/kid-err-settings/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Add a child, refused](screens/kid-new-refused/README.md) (desktop-1280-light, phone-390-light), [The only guardian leaves](screens/access-err-last-guardian/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Notifications, could not be turned on](screens/account-notifications-err-failed/README.md), [Notifications, blocked by the browser](screens/account-notifications-err-blocked/README.md), [Create parent, username taken](screens/admin-err-taken/README.md), [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md)

### HB-17

**A form names one fault at a time** · usability · this repository · **fixed**

- **Seen:** Edit details with a blank name and a birth date ten days ahead marks only the name. A bottle of 99999 ml, two days ahead, marks only the volume. 900 kg on a future date marks only the weight. Add a child with no name and no birth date marks only the name. The baseline picture of Edit details shows all messages at once, and the summary says "fields".
- **Why it matters:** Two mistakes cost two saves, and the second refusal reads as if the first correction was wrong.
- **Fix:** Let the readers return every field error, { fields: Record<string, string> }, and let error(name) read from it.
- **Code:** ui/src/lib/server/entry-form.ts:96; growth-form.ts:214; kid-form.ts:158; medication-form.ts:52; visit-form.ts (Outcome.field)
- **Same cause as:** KIT-22
- **Resolution:** A refused form names every field at once.
- **Screens:** [Edit details, name blank and born in the future](screens/kid-err-settings/README.md), [Log a bottle, volume and time out of range](screens/log-err-bottle-range/README.md), [Add a measurement, out of range and in the future](screens/growth-err-range/README.md), [Add a child, refused](screens/kid-new-refused/README.md), [Add a visit, blank](screens/visits-err-blank/README.md)

### HB-18

**The medication forms have no summary when they are refused** · state · this repository · **fixed**

- **Seen:** Add a course and Edit dose mark the field and say nothing at the top. Every other form also shows "Check the fields with a message." DESIGN 4.3 asks for a summary above the fields when any field is refused.
- **Why it matters:** A screen reader hears nothing at the top of the form, and the forms differ.
- **Fix:** Add the same Alert above the first field when form?.field is set, as TrackerForm does.
- **Code:** ui/src/routes/(app)/kids/[kid]/medication/new/+page.svelte; medication/[medication]/+page.svelte; medication/doses/[dose]/+page.svelte
- **Same cause as:** KIT-50
- **Resolution:** The medication forms say "Check the fields with a message." above the first field, as the other forms do.
- **Screens:** [Add a course, blank](screens/medication-err-course/README.md), [Edit dose, time in the future](screens/medication-err-dose/README.md)

### HB-19

**Home does not say which vaccine is due** · content · this repository · **fixed**

- **Seen:** The Due list says "Birth · Due", "2-month vaccines · Overdue" and, for the 2-year-old, "Birth · Overdue". The baseline has a line for each dose, "Rotavirus, dose 2", with "Opens the Vaccines page" under it and the badge Overdue, three lines at most and then "2 more on the Vaccines page". The overdue ones come first there; here "Birth · Due" stands above "2-month vaccines · Overdue". The same names, used in other places, give "138-month vaccines" and the button "Record Birth", where the baseline has "12 weeks vaccines", "1 year vaccines" and "Record 12 weeks vaccines".
- **Why it matters:** "Birth · Due" is not a sentence, and a parent has to open a 5,699 px page to learn that one dose is missing.
- **Fix:** Build the baseline: a line for each dose with the name, the second line and the badge, overdue before due, three at most, then "{n} more on the Vaccines page". Name the groups in the baseline's form: "Birth vaccines", weeks or months in the first year as the schedule counts them, then "1 year vaccines" and "3 years 4 months vaccines". DueVaccine carries only the age, the status and a count today, so the contract gets one additive field, the names of the open doses.
- **Code:** ui/src/lib/vaccines.ts:13 and :18; ui/src/lib/components/DueList.svelte; proto/happybabytracker/v1/timeline.proto:83 (DueVaccine)
- **Resolution:** Home has a line for each open dose, "Rotavirus, dose 2", overdue ones first, at most three, then "2 more on the Vaccines page". A visit of the next 24 hours stands above overdue vaccines (owner, 2026-12-24).
- **Screens:** [Home, a dense day](screens/home/README.md), [Home, as a caregiver](screens/home-caregiver/README.md), [Leave this child, confirm](screens/home-leave/README.md), [Home, a 2-year-old with a long name](screens/home-sparse/README.md), [Home without JavaScript](screens/home-nojs/README.md), [Home, two timers running](screens/home-running/README.md), [Home, a dose overdue](screens/home-overdue/README.md), [Vaccines](screens/vaccines/README.md), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md)

### HB-20

**The Vaccines page writes its dates as code, and the app has six forms** · content · this repository · **fixed**

- **Seen:** Vaccines: "Due from 2026-07-16 · overdue from 2026-08-16". Medication: "Next due 2026-12-24 09:00". Admin: "Valid until 2026-12-26 08:41 UTC". Child profile: "September 17, 2026". Milestones: "3 December 2026". Growth and Visits: "Sun 20 Dec 2026". A visit: "Friday 1 January 2027". The Vaccines spec asks for "ages and short dates, no ISO". The baselines of Medication and Notifications draw the ISO form themselves, and DESIGN 9 fixes the one of Milestones.
- **Why it matters:** A tired parent has to work out "2026-12-24 09:00". It means tomorrow at 9.
- **Fix:** On Vaccines use the short form of its page spec: "Given Oct 7, 2026", "Usual window Oct 4, 2026 – Nov 4, 2026". Owner question: may one form replace the others, with "Today", "Yesterday" and "Tomorrow" for the near days?
- **Code:** ui/src/lib/vaccines.ts:22 (windowLabel); ui/src/lib/medication.ts:5 (whenLabel); ui/src/lib/admin-lines.ts:15
- **Resolution:** One function writes every date of the app: "09:37", "Yesterday 09:37", "22 Dec, 09:37", "22 Dec 2026"; a time of an earlier year keeps its clock for 30 days (owner, 2026-12-24 and 2026-12-25). The PDF keeps its own dates, by the same decision.
- **Screens:** [Vaccines](screens/vaccines/README.md), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md), [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md), [Dismiss older lines, no date](screens/vaccines-err-dismiss/README.md), [Medication](screens/medication/README.md), [Medication, doses of one course](screens/medication-filtered/README.md), [Medication, the same dose overdue](screens/medication-overdue/README.md), [Dose logged](screens/dose-logged/README.md), [Toast: Dose saved](screens/dose-toast-saved/README.md), [Toast: Dose deleted](screens/dose-toast-deleted/README.md), [Toast: Course added](screens/medication-toast-added/README.md), [Toast: Course saved](screens/medication-toast-saved/README.md), [Toast: Course deleted](screens/medication-toast-deleted/README.md), [Admin parents](screens/admin-parents/README.md), [Create parent, refused](screens/admin-parents-create/README.md), [One-time link shown once](screens/admin-parents-link/README.md), [Disable a parent, confirm](screens/admin-parents-disable/README.md), [Create parent, username taken](screens/admin-err-taken/README.md), [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md), [Child profile](screens/kid-profile/README.md), [Milestones](screens/milestones/README.md), [Timeline](screens/timeline/README.md)

### HB-21

**The age line of a baby born early is cut on every phone page** · content · this repository · **fixed**

- **Seen:** At 360 and 390 px the header says "Corrected age 1 month 27 days · b...". The rest, "born 34w 3d", never shows. DESIGN 2 allows one cut text only, the child's name in this button.
- **Why it matters:** Every page shows a broken third line, and the part that is cut is the reason for the corrected age.
- **Fix:** Let the third line wrap. DESIGN 3.2 gives it the corrected age and the birth week and says that the row then grows past 48 px (owner decision of 2026-12-02).
- **Code:** ui/src/lib/components/KidSwitcher.svelte (the corrected line, truncate)
- **Resolution:** The third line wraps, so that the corrected age and the week of birth can be read whole.
- **Screens:** [My account](screens/account/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Home, a dense day](screens/home/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Home, as a caregiver](screens/home-caregiver/README.md) (phone-390-dark, phone-390-light), [Leave this child, confirm](screens/home-leave/README.md) (phone-390-light), [Home, two timers running](screens/home-running/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Choose child (no-JS page)](screens/choose-child/README.md) (phone-390-dark, phone-390-light), [Log a bottle, as a page (no-JS route)](screens/log-bottle-page/README.md) (phone-390-dark, phone-390-light), [Log sleep, as a page](screens/log-sleep-page/README.md) (phone-390-light), [Entry deleted, Undo toast](screens/undo-toast/README.md) (phone-390-dark, phone-390-light), [Timeline](screens/timeline/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md) (phone-390-dark, phone-390-light), [Timeline, range refused](screens/timeline-refused/README.md) (phone-390-light), [Growth, weight](screens/growth/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Growth, head circumference](screens/growth-head/README.md) (phone-390-dark, phone-390-light), [Growth, a measurement selected](screens/growth-selected/README.md) (phone-390-dark, phone-390-light), [Vaccines](screens/vaccines/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md) (phone-390-light), [Medication](screens/medication/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Medication, doses of one course](screens/medication-filtered/README.md) (phone-390-light), [Log dose now tapped a second time](screens/dose-logged-twice/README.md) (phone-390-light), [Dose logged](screens/dose-logged/README.md) (phone-390-light), [Visits](screens/visits/README.md) (phone-360-light, phone-390-dark, phone-390-light), [A visit to come](screens/visit-upcoming/README.md) (phone-360-light, phone-390-dark, phone-390-light), [A past visit, recorded](screens/visit-recorded/README.md) (phone-390-dark, phone-390-light), [Delete a visit, confirm](screens/visit-delete/README.md) (phone-390-light), [Milestones](screens/milestones/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Export PDF](screens/export/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Export PDF, refused](screens/export-refused/README.md) (phone-390-light), [Child profile](screens/kid-profile/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md) (phone-390-dark, phone-390-light), [Child settings, as a page](screens/kid-settings-page/README.md) (phone-390-dark, phone-390-light), [Access page](screens/access/README.md) (phone-390-dark, phone-390-light), [Your details](screens/account-profile/README.md) (phone-390-dark, phone-390-light), [Signed-in devices](screens/account-sessions/README.md) (phone-390-dark, phone-390-light), [Notifications](screens/account-notifications/README.md) (phone-360-light, phone-390-dark, phone-390-light)

### HB-22

**One tracker has up to three names** · consistency · this repository · **fixed**

- **Seen:** The tile says Feeding, its sheet "Log a meal" and its Timeline rows and chip "Solids". Sickness is "Log a symptom" and "Symptom". The tile says Vaccination and the page Vaccines. The page is "Medical visits", the menu "Visits". DESIGN 9 asks for one name per action. Child profile calls the switches "Trackers", as the baseline does, while the menu, the page and Export say "Modules". The baseline itself has "Solids" on the tile and "Vaccination" on the tile for the page Vaccines. "Medical visits" with the menu entry "Visits" was approved on 2026-12-02.
- **Why it matters:** A person who logs Feeding looks for Feeding in the Timeline and does not find it.
- **Fix:** Bring back the baseline's one word: "Solids" on the tile and "Log solids" on the sheet, with the end-to-end tests. Owner question: which one name do Sickness or Symptom, Vaccination or Vaccines, and Trackers or Modules get?
- **Code:** ui/src/lib/registry.ts; ui/src/lib/constants.ts (TRACKER_TITLE); ui/src/lib/nav.ts
- **Resolution:** One name each, everywhere: "Solids", "Symptoms", "Vaccines", "Modules" (owner, 2026-12-24). The PDF uses them too; addresses stay as they were.
- **Screens:** [Home, a dense day](screens/home/README.md), [Home, as a caregiver](screens/home-caregiver/README.md), [Home, a 2-year-old with a long name](screens/home-sparse/README.md), [Log a meal sheet](screens/log-meal/README.md), [Log a symptom sheet, fever](screens/log-symptom/README.md), [Timeline](screens/timeline/README.md), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md), [Export PDF](screens/export/README.md), [Modules page](screens/modules/README.md), [Child profile](screens/kid-profile/README.md)

### HB-23

**Sickness and Medication share one icon and one color** · visual · this repository · **fixed**

- **Seen:** Both tiles have the notebook-and-pen icon on the same orange and stand side by side on Home. The design's icon table gives both the same icon.
- **Why it matters:** The icon is what the thumb goes by. Here only the word tells a symptom from a dose.
- **Fix:** Give Medication the Lucide "pill" icon and keep notebook-pen for Sickness. Owner question: may Medication get another icon? The icon table (design-system/icons/README.md:35) gives both the same.
- **Code:** ui/src/lib/registry.ts
- **Resolution:** Medication has the pill, Symptoms keeps the notebook (owner, 2026-12-24).
- **Screens:** [Home, a dense day](screens/home/README.md), [Home, as a caregiver](screens/home-caregiver/README.md), [Leave this child, confirm](screens/home-leave/README.md), [Home, two timers running](screens/home-running/README.md), [Home, a dose overdue](screens/home-overdue/README.md), [Toast: Entry added](screens/log-toast-added/README.md), [Toast: Child added](screens/kid-toast-added/README.md)

### HB-24

**Some deletes do not look like one, and most confirms have no Cancel** · consistency · this repository · **fixed**

- **Seen:** Milestone and vaccination have a bold black line at the left of a card, which reads as a heading; the milestone has no chevron. Only the visit's confirm has a Cancel, which PATTERNS P2 asks for in every confirm. The visit's consequence sentence is only "This deletes the visit." The baselines differ among themselves: Dose and Course have a red outlined button of full width, Growth and Vaccines a grey outlined one, Milestone a bordered disclosure, and Edit details red text.
- **Why it matters:** On two forms the most dangerous control does not look like a button, and a confirm without Cancel leaves only the back gesture.
- **Fix:** Vaccination gets the grey outlined button of its baseline. The milestone's disclosure gets the chevron of DESIGN 6. Every confirm starts with its consequence and ends with the same word as the trigger and Cancel side by side (P2), in one component, DeleteReveal, that takes the page's trigger. Owner question: may every page get one look for Delete, the red outlined button of Dose and Course?
- **Code:** log/[tracker=tracker]/[entry]/+page.svelte:55; growth/[entry]/+page.svelte:58; milestones/[entry]/+page.svelte:81; vaccines/[administration]/+page.svelte:69; settings/+page.svelte:53 (under ui/src/routes/(app)/kids/[kid])
- **Resolution:** Every Delete is the red outlined button, and every confirm says what is lost and has Cancel beside it (owner, 2026-12-24).
- **Screens:** [Delete an entry, confirm](screens/edit-delete-confirm/README.md), [Edit measurement sheet](screens/growth-edit/README.md), [Edit milestone sheet](screens/milestone-edit/README.md), [Edit vaccination sheet](screens/vaccines-edit/README.md), [Edit details sheet](screens/kid-settings/README.md), [Child settings, as a page](screens/kid-settings-page/README.md), [Delete a visit, confirm](screens/visit-delete/README.md), [Edit dose sheet](screens/dose-edit/README.md), [Edit course sheet](screens/medication-edit/README.md)

### HB-25

**"Note" on a vaccine does not look like something that opens** · consistency · this repository · **fixed**

- **Seen:** Most disclosures have a chevron at the right. "Note", on every vaccine line that has one, has no mark at all. DESIGN 6 asks for the same chevron everywhere. "Find a US provider" has the browser's triangle, which the owner approved on 2026-11-26, so it stays.
- **Why it matters:** "Note" looks like a label with nothing under it, so the note is never found.
- **Fix:** Give the summary of "Note" the style of the other cards: list-none, the chevron at the right, and the turn when open.
- **Code:** ui/src/lib/components/vaccines/VaccineGroup.svelte:132
- **Resolution:** "Note" has the chevron of the other cards, which turns when it is open.
- **Screens:** [Vaccines](screens/vaccines/README.md), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md), [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md)

### HB-26

**The only guardian is offered Leave, which can only fail** · usability · this repository · **fixed**

- **Seen:** The row says "You are Otis's only active guardian. Give another person guardian access before you leave" and has a Leave button right under it. A tap gives "A child needs at least one guardian." The page counts every grant with the role guardian, also one of a disabled person, so with a disabled second guardian the sentence goes away and Leave is still refused.
- **Why it matters:** A button that never works teaches people not to trust the others.
- **Fix:** Leave disabled people out of the count, as the server does, and draw no Leave for the only active guardian. The sentence stays. Owner question: may a guardian leave at all? DESIGN 8.6 says "Leave is caregiver-only", and the app and its wiki offer it to a guardian.
- **Code:** ui/src/routes/(app)/kids/[kid]/access/+page.svelte:23 and :72
- **Resolution:** The only active guardian sees no Leave but a sentence that says why; disabled people do not count. A guardian may leave while another one is active (owner, 2026-12-24; DESIGN 8.6 changed).
- **Screens:** [The only guardian leaves](screens/access-err-last-guardian/README.md), [Toast: Access added](screens/access-toast-added/README.md), [Toast: Access removed](screens/access-toast-removed/README.md), [Toast after Undo of a removed grant](screens/access-toast-undone/README.md), [Give access while the API is unreachable](screens/access-err-server/README.md)

### HB-27

**A change outside a sheet is not confirmed** · state · this repository · **fixed**

- **Seen:** End sleep, End nursing and End tummy time take the card away and say nothing. Deleting a child from the sheet says "Child deleted"; from the Edit details page, which is where the Delete button of the profile leads, it lands on Home and says nothing. Leaving a child from Home says nothing either, and "You left" exists in the sheet. Log dose now is HB-58.
- **Why it matters:** After the most serious action in the app the person has to infer that it worked.
- **Fix:** savedAs shows its toast after a followed redirect as well (the "!open" branch). The timer's forms use the words of the prototype: "Slept 47 min", "Nursing logged · 12 min". The Leave form on Home gets savedAs("You left", { follow: true }). Without JavaScript the redirect carries ?saved= with a word from a fixed list, and the page shows its sentence once as a status line (KIT-34). A post with JavaScript gets the plain redirect.
- **Code:** ui/src/lib/drawer.ts (if (!open ...) return update(...)); ui/src/lib/components/RunningTimer.svelte:60; ui/src/routes/(app)/kids/[kid]/+page.svelte:103
- **Same cause as:** KIT-34
- **Resolution:** A change outside a sheet is told in a toast as well, and without JavaScript in a status line that shows once.
- **Screens:** [Child deleted from the page the profile links to](screens/kid-deleted-from-page/README.md), [Leave a child from Home: no message](screens/access-toast-left/README.md), [Home, two timers running](screens/home-running/README.md)

### HB-28

**"Could not undo that" looks like a success** · state · this repository · **fixed**

- **Seen:** The toast has the same look, place and role as "Entry restored" and no action. DESIGN 8.1 gives a failure role="alert" and, where it can help, Try again.
- **Why it matters:** The person tapped Undo because the delete was a mistake. The entry is now gone, and the toast is easy to misread.
- **Fix:** When the kit release with KIT-38, KIT-66 and KIT-67 is in, use toast.failure with its Try again, which posts the Undo again. The sentence stays "Could not undo that": it is true for a role and a milestone as well as for an entry. Without a session the toast offers Sign in instead (HB-84). After a lost answer it says "The app can’t reach its server right now", or with a yes to owner question 14 "No answer. We can't tell whether it worked. Check before you try again." It then has no button, because the Undo of a delete adds the entry anew, and a second one would add it twice. Until then the app's own toast gets role="alert" and no button.
- **Code:** ui/src/lib/drawer.ts:106
- **Same cause as:** KIT-38
- **Resolution:** A failed Undo is told in the kit’s failure toast, with Try again, or Sign in when the session has ended.
- **Screens:** [Toast: Could not undo that](screens/log-toast-undo-failed/README.md)

### HB-29

**A refused sheet leaves its error on the page behind it** · state · this repository · **fixed**

- **Seen:** After a refused "Add a milestone" and a tap on Cancel, the Milestones page keeps the box "Enter a milestone of up to 200 characters" at its top. Growth keeps "Enter a weight from 0.2 to 250 kg" in red over the chart. Both were measured after the sheet had closed. The message is also visible behind the open sheet at 1280 px.
- **Why it matters:** The page shows an error for a form that is no longer there.
- **Fix:** Read form on these pages only when it is their own action's answer, as Medication does with form.form === "log". Or clear it when the sheet closes.
- **Code:** ui/src/routes/(app)/kids/[kid]/growth/+page.svelte:80; ui/src/routes/(app)/kids/[kid]/milestones/+page.svelte:80
- **Resolution:** A page shows a refusal only when it answers one of its own forms.
- **Screens:** [Add a measurement, out of range and in the future](screens/growth-err-range/README.md) (desktop-1280-light), [Add a measurement, refused](screens/growth-add-refused/README.md) (desktop-1280-light), [Add a milestone, blank](screens/milestones-err-blank/README.md) (desktop-1280-light), [Mark as reached, date in the future](screens/milestones-err-date/README.md) (desktop-1280-light, tablet-768-light)

### HB-30

**Restore visit stacks two toasts** · state · this repository · **fixed**

- **Seen:** Restoring a visit right after cancelling it shows "Visit restored" with "Visit cancelled" still behind it. PATTERNS P3 says one toast at a time, a new one replaces the old.
- **Why it matters:** For a moment the screen says both things.
- **Fix:** Call toast.dismiss() before toast(message), as say() does in lib/drawer.ts, or export say() and use it here.
- **Code:** ui/src/routes/(app)/kids/[kid]/visits/[visit]/+page.svelte:71
- **Resolution:** One toast at a time: the kit’s toast clears the one before.
- **Screens:** [Toast: Visit restored](screens/visits-toast-restored/README.md)

### HB-31

**The message after a log does not say what was logged** · content · this repository · **fixed**

- **Seen:** Every tracker says "Entry added". The prototype names it: "Bottle logged · 120 ml", "Pumping logged · 90 ml", "Solids logged · banana", "Sleep started".
- **Why it matters:** A wrong amount is noticed only by opening the Timeline.
- **Fix:** Build the text from the form, with the words of the prototype. What the prototype has not follows the same form: "Diaper logged · wet", "Tummy time logged · 5 min".
- **Code:** ui/src/lib/components/entry/TrackerForm.svelte:74
- **Resolution:** The toast names what was logged: "Bottle logged · 120 ml", "Slept 47 min", "Diaper logged · wet".
- **Screens:** [Toast: Entry added](screens/log-toast-added/README.md)

### HB-32

**Words from the code reach the parent** · content · this repository · **fixed**

- **Seen:** "With JavaScript on, choosing a product ticks the vaccines it covers" stands under a field, and is not in the design. "Dismiss older lines" and "Dismiss lines" stand where pages/vaccines.md says "Dismiss older vaccines" and adds "(was “lines”)".
- **Why it matters:** The first sentence means nothing to a parent, and nobody calls a vaccine a line.
- **Fix:** Drop the JavaScript sentence. Use the words of the page spec for Dismiss. "Turning on notifications needs JavaScript" and "Year-month-day" are the prototype's and stay.
- **Code:** ui/src/lib/components/vaccines/DoseFields.svelte:59; ui/src/routes/(app)/kids/[kid]/vaccines/+page.svelte:276 and :311
- **Same cause as:** KIT-46
- **Resolution:** The sentence about JavaScript is gone, and Dismiss speaks of "older vaccines" throughout.
- **Screens:** [Vaccines](screens/vaccines/README.md), [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md), [Dismiss older lines, no date](screens/vaccines-err-dismiss/README.md), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md), [Record a vaccination sheet](screens/vaccines-record/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit vaccination sheet](screens/vaccines-edit/README.md) (desktop-1280-light, phone-390-light), [Record a vaccination, nothing ticked](screens/vaccines-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light)

### HB-33

**"The server is not reachable" is said in three ways** · content · this repository · **fixed**

- **Seen:** A sheet says "Something went wrong on our side and this wasn't saved." A page says "The app cannot reach its server right now". Sign-in says "The service is not responding, try again soon". The invite page adds "Your sign-in is kept" for a person who has no account yet.
- **Why it matters:** One event looks like three different problems.
- **Fix:** Comes after HB-85. Use the DESIGN 8.2 sentences from one module for a failed save: the table of HB-84. A save that ran past the API's time limit has the words of HB-85 instead. On the error page, show "Your sign-in is kept" only when there is a session.
- **Code:** ui/src/lib/server/constants.ts:14, :26 and :27; ui/src/routes/+error.svelte:17
- **Same cause as:** KIT-11
- **Resolution:** One table holds the words for a save that failed (owner, 2026-12-24). The error page says "Your sign-in is kept" only when there is a session; the plain page that is drawn without the app cannot know, and always says it.
- **Screens:** [Open an invite link while the API is unreachable](screens/invite-err-server/README.md), [Sign in while the API is unreachable](screens/login-err-server/README.md), [End a timer while the API is unreachable](screens/home-err-timer/README.md), [Save a bottle while the API is unreachable](screens/log-err-api-down/README.md), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md), [Give access while the API is unreachable](screens/access-err-server/README.md)

### HB-34

**Section headings and empty states have two styles** · consistency · this repository · **fixed**

- **Seen:** Home, Timeline, Growth, Vaccines and Milestones use small capitals in grey (12 px, 600). Medication and Visits use 18 px headings in black ("Courses", "Upcoming"). An empty Visits page is a solid card with "No visits yet." and a button. An empty Timeline is a dashed card with a title and a sentence. The 18 px headings of Medication and Visits and the sentence "No visits yet." are the baselines' own.
- **Why it matters:** Moving from Vaccines to Medication feels like moving to another app.
- **Fix:** Use the uppercase label for a list's heading on Medication and Visits, and the dashed EmptyState card with a title, a sentence and the action on Visits. Owner question: may these two pages take the look of the others?
- **Code:** ui/src/routes/(app)/kids/[kid]/medication/+page.svelte:79 and :133; ui/src/routes/(app)/kids/[kid]/visits/+page.svelte:101
- **Resolution:** Medication and Visits have the grey headings and the dashed empty state of the other pages (owner, 2026-12-24).
- **Screens:** [Medication](screens/medication/README.md), [Medication, doses of one course](screens/medication-filtered/README.md), [Visits](screens/visits/README.md), [Visits, none yet](screens/visits-empty/README.md), [Dose logged](screens/dose-logged/README.md), [Toast: Visit deleted](screens/visits-toast-deleted/README.md)

### HB-35

**Sleep and tummy time rows have no time in the time column** · consistency · this repository · **fixed**

- **Seen:** In Latest and on the Timeline a diaper has "09:09" at the right. Sleep and tummy time have nothing there and put "08:45-08:54 (9 min)" in the second line. DESIGN 6 puts the time at the right of a row.
- **Why it matters:** The eye runs down the right column to find when something happened, and it has gaps.
- **Fix:** Put the start time at the right on these rows too, and keep the second line of the baseline as it is: "12:10–13:55 (1 h 45 min)".
- **Code:** ui/src/lib/components/TimelineRow.svelte; ui/src/lib/components/LatestList.svelte
- **Resolution:** Sleep and tummy time have their start at the right, like every other row.
- **Screens:** [Home, a dense day](screens/home/README.md), [Home, as a caregiver](screens/home-caregiver/README.md), [Home, a 2-year-old with a long name](screens/home-sparse/README.md), [Leave this child, confirm](screens/home-leave/README.md), [Timeline](screens/timeline/README.md), [Entry deleted, Undo toast](screens/undo-toast/README.md)

### HB-36

**The week strip on the Timeline is a chart with no key** · visual · this repository · **fixed**

- **Seen:** Each day is a stack of five or six colored blocks, with no key and no totals. The baseline has both. The chips below have no color, so nothing on the page says which color is which. The numbers are in the name that a screen reader reads, and nowhere else.
- **Why it matters:** A sighted parent cannot read it, so on a phone it takes about 140 px above the list for nothing.
- **Fix:** Build both things that the baseline has: the key under the strip (a dot in the tracker's color and its name, 12 px) and the total of each day.
- **Code:** ui/src/routes/(app)/kids/[kid]/timeline/+page.svelte
- **Resolution:** The strip has its key and the total of each day. The total counts symptoms and visits too, for which the contract got new fields.
- **Screens:** [Timeline](screens/timeline/README.md), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md), [Timeline, nothing in range](screens/timeline-empty/README.md)

### HB-37

**On a phone, Delete visit comes before the notes from the visit** · hierarchy · this repository · **fixed**

- **Seen:** A past visit shows Edit visit, Cancel visit, "Add more from the visit" and a red Delete visit at y 450, and only then, at y 504, "After the visit" with the doctor's words. pages/visits.md lists Delete last. Cancel visit is offered on a visit with notes or records, and there the server always refuses it (ErrHasOutcome).
- **Why it matters:** The notes are the reason to open a past visit. The page leads with the way to destroy them.
- **Fix:** On a phone: facts, After the visit, Recorded at this visit, the actions, and Delete last. At 1280 px the left column stays as it is. Owner question: may Cancel visit go away once a visit has notes or records, where it can only be refused? The page spec lists it without a condition.
- **Code:** ui/src/routes/(app)/kids/[kid]/visits/[visit]/+page.svelte:160 to :230; api/internal/store/visits.go:214
- **Resolution:** On a phone the notes and records of a visit come before its buttons, and Delete is last. Cancel visit is not there once a visit has notes or records (owner, 2026-12-24).
- **Screens:** [A past visit, recorded](screens/visit-recorded/README.md) (phone-390-dark, phone-390-light), [Delete a visit, confirm](screens/visit-delete/README.md) (phone-390-light), [Toast: Visit recorded](screens/visits-toast-recorded/README.md) (phone-390-dark, phone-390-light)

### HB-38

**The head of a log sheet takes about 100 px before the first field** · layout · this repository · **fixed**

- **Seen:** From the sheet's title to the first label there are 137 px in Log a bottle and 103 px in Log a diaper. They hold "Times are in Europe/Madrid" and the advanced link, with gaps of about 50 px. The gaps add up: 14 px from the kit's frame, 6 px from the note, 16 px from the form.
- **Why it matters:** On a small phone the last field and Save move under the fold.
- **Fix:** The layout of HB-12: drop the note's mt-1.5 and the form's mt-4 in a sheet, and keep the note right under the title, where the prototype has it. The first label is then 112 px under the top of the title with a link and 82 px without one.
- **Code:** ui/src/lib/components/entry/TrackerForm.svelte:54 and :70
- **Resolution:** The note on the time zone stands right under the title, and the gaps under it are gone.
- **Screens:** [Log a bottle sheet](screens/log-bottle/README.md), [Log a bottle, volume per source](screens/log-bottle-sources/README.md) (desktop-1280-light, phone-390-light), [Log a diaper sheet](screens/log-diaper/README.md), [Log a meal sheet](screens/log-meal/README.md), [Log nursing sheet](screens/log-nursing/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log pumping sheet](screens/log-pumping/README.md), [Log a symptom sheet, fever](screens/log-symptom/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit bottle sheet](screens/edit-bottle/README.md), [Edit sleep sheet](screens/edit-sleep/README.md), [Delete an entry, confirm](screens/edit-delete-confirm/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light)

### HB-39

**A young baby's growth points sit on top of each other** · visual · this repository · **fixed**

- **Seen:** The age axis always runs from 0 to 24 months. Mila is 3 months old. Her five points take the first 8 % of the width and overlap. The baseline draws 0 to 6 months for her.
- **Why it matters:** The chart cannot show the one thing that it is for: whether the line follows the curve.
- **Fix:** Use the prototype's rule for the first range: the oldest point on the chart up to 5 months gives 0 to 6, up to 11 months gives 0 to 12, and else 0 to 24. Reset returns to that range. The zoom buttons stay as they are.
- **Code:** ui/src/lib/growth-chart.ts:183 (xDomain)
- **Resolution:** The first range follows the oldest measurement: 0 to 6, 0 to 12 or 0 to 24 months. Reset returns to it.
- **Screens:** [Growth, weight](screens/growth/README.md), [Growth, head circumference](screens/growth-head/README.md), [Growth, a measurement selected](screens/growth-selected/README.md)

### HB-40

**Two selects cut off the value that tells the choices apart** · content · this repository · **fixed**

- **Seen:** At 390 px: "WHO Child Growth Standards (2006) and (" and "United States — Centers for Disease Contr". At 1280 px the sheet is as narrow and cuts them too.
- **Why it matters:** The person cannot read what is selected.
- **Fix:** Short option labels, "WHO (2006, 2007)", "CDC (2000)" and "United States (CDC)", and the full name in the hint under the field. The growth source has that hint. The vaccination schedule has none today, so it gets one in the same change.
- **Code:** ui/src/lib/components/KidForm.svelte (growth source and vaccination schedule)
- **Resolution:** The choices have short names, "WHO (2006, 2007)", "CDC (2000)", "United States (CDC)", and the hint under each field has the full ones. The edition of the schedule stands on Vaccines.
- **Screens:** [Edit details sheet](screens/kid-settings/README.md) (phone-390-dark, phone-390-light, tablet-768-light), [Child settings, as a page](screens/kid-settings-page/README.md) (phone-390-dark, phone-390-light, tablet-768-light), [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md) (phone-390-dark, phone-390-light, tablet-768-light), [Edit details, name blank and born in the future](screens/kid-err-settings/README.md) (phone-390-dark, phone-390-light, tablet-768-light), [Delete a child, the name does not match](screens/kid-err-delete-name/README.md) (phone-390-dark, phone-390-light, tablet-768-light), [Add a child, refused](screens/kid-new-refused/README.md) (desktop-1280-light, phone-390-light)

### HB-41

**On a wide screen the visit sheets have small buttons** · layout · this repository · **fixed**

- **Seen:** In Add a visit and Edit visit at 1280 px Save is 80 px wide and does not fill the row. In the other sheets Save and Cancel are 220 px each. COMPONENTS 9 asks for equal width side by side.
- **Why it matters:** The same sheet foot has two layouts.
- **Fix:** Apply xl:self-start only on the page, not in the sheet: class="flex gap-2 {embed ? '' : 'xl:self-start'}".
- **Code:** ui/src/routes/(app)/kids/[kid]/visits/new/+page.svelte:64; ui/src/routes/(app)/kids/[kid]/visits/[visit]/edit/+page.svelte:76
- **Resolution:** The buttons of a visit’s sheet have their full width on a wide screen too.
- **Screens:** [Add a visit, blank](screens/visits-err-blank/README.md) (desktop-1280-light)

### HB-42

**The admin's phone has a tab bar with one tab** · layout · this repository · **fixed**

- **Seen:** At 390 px the bar shows only More, in the middle of the screen. Parents, the admin's one page, is behind it.
- **Why it matters:** It takes two taps to reach the only page there is.
- **Fix:** Mark Parents as primary: { id: "admin-parents", ..., primary: true }.
- **Code:** ui/src/lib/nav.ts:54
- **Same cause as:** KIT-24
- **Resolution:** Parents is a tab of the admin’s phone, beside Account.
- **Screens:** [Admin home](screens/admin-home/README.md) (phone-390-light), [Admin parents](screens/admin-parents/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Create parent, refused](screens/admin-parents-create/README.md) (phone-390-dark, phone-390-light), [One-time link shown once](screens/admin-parents-link/README.md) (phone-390-dark, phone-390-light), [Disable a parent, confirm](screens/admin-parents-disable/README.md) (phone-390-light), [Create parent, username taken](screens/admin-err-taken/README.md) (phone-390-dark, phone-390-light), [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md) (phone-390-dark, phone-390-light)

### HB-43

**Export leaves its refusal to the browser** · consistency · this repository · **fixed**

- **Seen:** A start date before the birth date gives the browser's own bubble, "Value must be 07/16/2026 or later.", in the browser's language and font. DESIGN 4.3 asks for novalidate on forms, "never the browser's bubbles". The page has its own message for the same rule, which never shows.
- **Why it matters:** The bubble covers the chips, goes away by itself and is not in the app's words.
- **Fix:** Add novalidate to the form and let the server's field message show, as it does for no modules.
- **Code:** ui/src/routes/(app)/kids/[kid]/export/+page.svelte
- **Same cause as:** KIT-48
- **Resolution:** Export refuses a blank or wrong date itself, under the field.
- **Screens:** [Export PDF, start before birth](screens/export-err-range/README.md)

### HB-46

**The product has three names** · content · this repository · **fixed**

- **Seen:** "happybabytracker" on sign-in, in the side navigation and in every browser title. "Happy baby" on the error, invite and reset pages. "Happy Baby Tracker" on the admin's Home and on the installed app.
- **Why it matters:** A parent who opens an invite link signs in to something with another name.
- **Fix:** One constant with the display name, in a file of the tenant, for everything that is the tenant's: slots/Layout.svelte passes it to AppShell, and +error.svelte, SetPasswordPage.svelte, the admin's Home and the web manifest read it. lib/app.ts stays: it is generated, and its name also names the session cookie. The card of Sign in and the browser titles of the kit's pages keep the slug until the kit has a display name. Owner question: which name, "Happy baby" as in the prototype or "Happy Baby Tracker"?
- **Code:** ui/src/lib/slots/Layout.svelte; ui/src/routes/+error.svelte:27; ui/src/lib/components/SetPasswordPage.svelte:44; ui/src/routes/(app)/+page.svelte:27
- **Resolution:** Every screen, the browser titles, the installed app and the error pages say "Happy baby" (owner, 2026-12-24). The card of Sign in and the titles of the kit’s own pages took it from the kit’s display name, which came with tenant kit v1.9.0.
- **Screens:** [Sign in](screens/login/README.md), [Sign in, wrong password](screens/login-refused/README.md), [Invite link, set a password](screens/invite/README.md), [Invite link, refused](screens/invite-refused/README.md), [A link that no longer works](screens/invite-invalid/README.md), [Open an invite link while the API is unreachable](screens/invite-err-server/README.md), [Reset link](screens/reset/README.md), [Reset link, refused](screens/reset-err-refused/README.md), [Reset link, used already](screens/reset-err-used/README.md), [Unknown page, signed in](screens/not-found/README.md), [A child this parent cannot see](screens/kid-not-found/README.md), [Save an entry someone else deleted](screens/entry-err-gone/README.md), [End a timer while the API is unreachable](screens/home-err-timer/README.md), [Save your details while the API is unreachable](screens/account-err-server/README.md), [Log a dose while the API is unreachable](screens/medication-err-log-dose/README.md), [Tap Reached while the API is unreachable](screens/milestones-err-reached/README.md), [Dismiss a vaccine line while the API is unreachable](screens/vaccines-err-server/README.md), [Cancel a visit with no connection](screens/visits-err-offline/README.md), [Admin home](screens/admin-home/README.md), [Home, a parent with no child](screens/home-new-parent/README.md), [Save a bottle after the session has ended](screens/log-signed-out/README.md)

### HB-47

**Sign-in does not use the design's fixed sentences** · content · kit · **fixed**

- **Seen:** "The username or password is not right" where DESIGN 8.4 has "Incorrect username or password". "Too many attempts, try again later" where DESIGN 8.2 has "Too many attempts, try again in a minute".
- **Why it matters:** "Later" does not say how long to wait, and the baby is crying.
- **Fix:** The kit exports them once and the screens, the generated pages and errors.ts use them, telling offline from a server that fails as savedAs does. Where nothing was being saved (Sign in, Revoke, Disable): "No connection. Try again when you're back online." and "Something went wrong on our side. Try again in a moment." Adds these two to DESIGN 8.2. In happybabytracker: the wording of DESIGN 8.4 and 8.2 here is "Incorrect username or password" and "Too many attempts, try again in a minute"; the kit's sentences replace the two of the generated login.
- **Code:** ui/packages/tenant-kit-server/src/errors.ts:13; go/scaffold/templates/ui/kit/ui/src/routes/login/+page.server.ts.tmpl:74; ui/packages/tenant-kit-ui/src/lib/screens/AccountScreen.svelte:52
- **Same cause as:** KIT-11
- **Resolution:** Came with tenant kit v1.7.0: sign-in says its failures in the fixed sentences.
- **Screens:** [Sign in, wrong password](screens/login-refused/README.md), [Sign in, too many attempts](screens/login-err-rate-limited/README.md)

### HB-48

**The password field says its rule twice when it is broken** · content · kit · **fixed**

- **Seen:** "At least 16 characters" in grey and "Use at least 16 characters" in red, one under the other.
- **Why it matters:** Two lines for one rule push the next field down and read as two problems.
- **Fix:** The kit's password fields leave their hint out while the field has the message that says the same rule: in SetPasswordForm, in Add user, and in Change password once it has the hint of KIT-36. Field itself stays as it is, with both lines: elsewhere the hint says something that the message does not, such as a unit or a time zone (glpbuddy), and must stay while a person corrects the value. The date of the sample loses its hint with KIT-44.
- **Code:** ui/packages/tenant-kit-ui/src/lib/patterns/SetPasswordForm.svelte:63; go/scaffold/templates/ui-local/kit/ui/src/routes/(app)/admin/users/new/+page.svelte.tmpl:72
- **Same cause as:** KIT-43
- **Resolution:** Came with tenant kit v1.7.0: the hint steps aside while the message says the same rule.
- **Screens:** [Invite link, refused](screens/invite-refused/README.md), [Reset link, refused](screens/reset-err-refused/README.md)

### HB-49

**The title of a sheet and its Close button are not on one line** · layout · kit · **fixed**

- **Seen:** Close is centered about 20 px above the title in every sheet, so the head has two rows for two items.
- **Why it matters:** About 20 px are lost at the top of every sheet, and the corner looks loose.
- **Fix:** Close is centred on the 48 px header block: level with a one-line title, and between the lines of a title with a second line.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/sheet/sheet-content.svelte
- **Same cause as:** KIT-13
- **Resolution:** Came with tenant kit v1.7.0: Close stands on the line of the title.
- **Screens:** [The only guardian leaves](screens/access-err-last-guardian/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Give access while the API is unreachable](screens/access-err-server/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Give access, unknown username](screens/access-refused/README.md) (desktop-1280-light, phone-390-light), [Access sheet](screens/access-sheet/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Toast: Access added](screens/access-toast-added/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Toast: Access removed](screens/access-toast-removed/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Toast: Role changed](screens/access-toast-role/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Toast after Undo of a removed grant](screens/access-toast-undone/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit dose sheet](screens/dose-edit/README.md), [Edit bottle sheet](screens/edit-bottle/README.md), [Delete an entry, confirm](screens/edit-delete-confirm/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit nursing sheet](screens/edit-nursing-weighed/README.md), [Edit sleep sheet](screens/edit-sleep/README.md), [Add a measurement sheet](screens/growth-add/README.md), [Add a measurement, refused](screens/growth-add-refused/README.md), [Edit measurement sheet](screens/growth-edit/README.md), [Add a measurement, out of range and in the future](screens/growth-err-range/README.md), [Edit details, name blank and born in the future](screens/kid-err-settings/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Add a child sheet](screens/kid-new/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Add a child, refused](screens/kid-new-refused/README.md) (desktop-1280-light, phone-390-light), [Edit details sheet](screens/kid-settings/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Switch child sheet](screens/kid-switcher/README.md), [Log a bottle sheet](screens/log-bottle/README.md), [Log a bottle, no connection](screens/log-bottle-offline/README.md), [Log a bottle, refused](screens/log-bottle-refused/README.md), [Log a bottle, volume per source](screens/log-bottle-sources/README.md) (desktop-1280-light, phone-390-light), [Log a diaper sheet](screens/log-diaper/README.md), [Save a bottle while the API is unreachable](screens/log-err-api-down/README.md), [Log a bottle, volume and time out of range](screens/log-err-bottle-range/README.md), [Log a diaper, no kind](screens/log-err-diaper/README.md), [Log a bottle, stored, the answer lost on the way](screens/log-err-lost-answer/README.md), [Log a meal, blank](screens/log-err-meal/README.md), [Log nursing, end before start](screens/log-err-nursing/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log pumping, blank](screens/log-err-pumping/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log nursing, no connection, seen from Save](screens/log-err-save-offline/README.md) (desktop-1280-light, landscape-844-light, phone-390-light), [Log a symptom, blank](screens/log-err-symptom/README.md), [Log a meal sheet](screens/log-meal/README.md), [Log nursing sheet](screens/log-nursing/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Log pumping sheet](screens/log-pumping/README.md), [Save tapped, the answer still on its way](screens/log-saving/README.md), [Log a symptom sheet, fever](screens/log-symptom/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Add a course sheet](screens/medication-add/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit course sheet](screens/medication-edit/README.md) (desktop-1280-light, phone-390-light), [Add a course, blank](screens/medication-err-course/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit dose, time in the future](screens/medication-err-dose/README.md), [Add a milestone sheet](screens/milestone-add/README.md), [Edit milestone sheet](screens/milestone-edit/README.md), [Mark as reached sheet](screens/milestone-reached/README.md), [Add a milestone, blank](screens/milestones-err-blank/README.md), [Mark as reached, date in the future](screens/milestones-err-date/README.md), [Modules sheet](screens/modules-sheet/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [More sheet](screens/more-sheet/README.md), [Change theme sheet](screens/theme-sheet/README.md), [Undo tapped over an open sheet: what was typed is gone](screens/undo-over-sheet/README.md), [Edit vaccination sheet](screens/vaccines-edit/README.md) (desktop-1280-light, phone-390-light), [Record a vaccination, nothing ticked](screens/vaccines-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Record a vaccination, no connection, seen from Save](screens/vaccines-err-offline/README.md) (desktop-1280-light, landscape-844-light, phone-390-light), [Record a vaccination sheet](screens/vaccines-record/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Add a visit sheet](screens/visit-add/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit visit sheet](screens/visit-edit/README.md) (desktop-1280-light, phone-390-light), [After the visit sheet](screens/visit-outcome/README.md), [Add a visit, blank](screens/visits-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [After the visit, someone else saved first](screens/visits-err-conflict/README.md), [After the visit, blank](screens/visits-err-outcome/README.md), [Provider search, registry not reachable](screens/visits-err-provider/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Add a visit, no connection, seen from Save](screens/visits-err-save-offline/README.md) (desktop-1280-light, landscape-844-light, phone-390-light)

### HB-50

**Sign in and Change password leave blank fields to the browser** · state · kit · **fixed**

- **Seen:** A blank field gives the browser's bubble "Please fill out this field." over the next label. The field gets no message and no red border. DESIGN 4.3 asks for novalidate, and 8.4 for a refusal on the field.
- **Why it matters:** The words are in the browser's language and vanish after a few seconds.
- **Fix:** novalidate on the three forms, each blank field refused under itself ("Enter your username", "Enter your password", "Enter a name").
- **Code:** ui/packages/tenant-kit-ui/src/lib/screens/LoginScreen.svelte; ui/packages/tenant-kit-ui/src/lib/screens/AccountScreen.svelte; go/scaffold/templates/ui/kit/ui/src/routes/(app)/account/tokens/new/+page.svelte.tmpl
- **Same cause as:** KIT-48
- **Resolution:** Sign in, Change password and Details refuse a blank field under itself, in the app’s words.
- **Screens:** [Sign in, blank](screens/login-err-blank/README.md), [Change password, blank](screens/account-err-password-blank/README.md)

### HB-51

**A refused password change does not say which password is wrong** · content · kit · **fixed**

- **Seen:** "The current password is wrong, or the new one is not allowed." No field is marked, and the rule of at least 16 characters is not on the form.
- **Why it matters:** The person has to guess between two fields and does not know the rule.
- **Fix:** Show the hint and check the length first with passwordProblem, as Reset password does. The refusal left is then the current password: "The current password is wrong", at that field. The hint goes while the field has the message that says the same (KIT-43).
- **Code:** ui/packages/tenant-kit-ui/src/lib/screens/AccountScreen.svelte; go/scaffold/templates/ui/kit/ui/src/routes/(app)/account/+page.server.ts.tmpl:76
- **Same cause as:** KIT-36
- **Resolution:** Came with tenant kit v1.7.0: a wrong current password is said under its own field, and the rule for the new one stands on the form.
- **Screens:** [Change password, current one wrong](screens/account-err-password-wrong/README.md)

### HB-61

**Latest shows yesterday's times without the day** · content · this repository · **fixed**

- **Seen:** At 11:07 Latest says "Bottle 19:10" and "Diaper 18:20". Both are from the day before. At 10:07 they stand right under "Diaper 09:55". Home of the 2-year-old lists "Sleep 14:00–15:35" while its tile says 18 h ago.
- **Why it matters:** A parent can take the evening's bottle for one of today.
- **Fix:** Put the day before the time when it is not today: "Yesterday 19:10". Owner question: may Latest say the day? The baseline shows only the time.
- **Code:** ui/src/lib/components/TimelineRow.svelte (formatClock)
- **Resolution:** Latest says "Yesterday 19:10" (owner, 2026-12-24).
- **Screens:** [Home, a dose overdue](screens/home-overdue/README.md), [Home, a 2-year-old with a long name](screens/home-sparse/README.md), [Home, the overdue dose logged by mistake and deleted](screens/home-dose-taken-back/README.md)

### HB-62

**Reminders through ntfy can be on for no child** · state · this repository · **fixed**

- **Seen:** After ntfy is turned on, the card lists the children under "Reminders through ntfy for" and none is ticked. Save answers "Saved" with none ticked. No reminder will be sent, and nothing says so.
- **Why it matters:** The parent believes that the phone will ring for the next dose.
- **Fix:** Tick the children when ntfy is turned on, as many as the parent has, and say "No child is chosen, so no reminders are sent." when none is. Owner question: may turning ntfy on tick every child, and may the card say when none is ticked? The spec has the parent choose, and no sentence for none.
- **Code:** ui/src/routes/(app)/account/notifications/+page.svelte; its +page.server.ts
- **Resolution:** Turning ntfy on ticks every child, and with none ticked the card says "No child is chosen, so no reminders are sent." (owner, 2026-12-24).
- **Screens:** [Notifications, ntfy on and New topic open](screens/account-notifications-ntfy-on/README.md), [Notifications, ntfy children saved](screens/account-notifications-saved/README.md)

### HB-63

**A refused select keeps its grey border** · accessibility · this repository · **fixed**

- **Seen:** "Choose a symptom" stands in red under a select with the normal border. aria-invalid is set, and the native selects have no style for it. DESIGN 4.3 asks for the border.
- **Why it matters:** In a form with several fields the eye looks for the red box and finds none.
- **Fix:** Give SELECT_CLASS the aria-invalid border and ring of the kit's Input. It covers every native select.
- **Code:** ui/src/lib/components/field.ts:3
- **Resolution:** A refused select has the red border and ring of the other fields.
- **Screens:** [Log a symptom, blank](screens/log-err-symptom/README.md)

### HB-64

**The weight has four labels** · content · this repository · **fixed**

- **Seen:** Add a measurement and its edit form stack "Measurements" (12 px, grey), "Weight" (13 px), "Kilograms" (bold) and a select with "kg". Length has one label. The prototype has one: "Weight, kilograms", under the legend "Measurements · fill at least one".
- **Why it matters:** Three lines to read before the first number, and the rule that one measurement is enough is said nowhere.
- **Fix:** Take the prototype's words: the legend "Measurements · fill at least one", and one label for each field, "Weight, kilograms", "Length or height, centimeters", which follows the unit.
- **Code:** ui/src/lib/components/growth/MeasurementFields.svelte:64 to :73
- **Resolution:** Each measurement has one label with its unit, "Weight, kilograms". The tab of Growth says "Head" (owner, 2026-12-24); headings and lists keep "Head circumference".
- **Screens:** [Add a measurement sheet](screens/growth-add/README.md), [Edit measurement sheet](screens/growth-edit/README.md), [Add a measurement, refused](screens/growth-add-refused/README.md), [Add a measurement, out of range and in the future](screens/growth-err-range/README.md)

### HB-65

**Recording a vaccine starts with a list of 27** · usability · this repository · **fixed**

- **Seen:** Record a vaccination shows a card for every vaccine of the catalogue, 27 of them, cholera and rabies too. The sheet is 2,254 px long, and Save is about 2,000 px under the first field. The prototype lists only the open shots, "Vaccines given · one row per shot, ticked when open", and sends the rest to "Other vaccines".
- **Why it matters:** The two that were given today have to be found among 27, at the clinic, with one hand.
- **Fix:** Build the prototype's sheet: the open shots, each as a row that is ticked, and under them "Need a vaccine that is not listed? Open “Other vaccines” on the full form", a link to the page. The full form has the whole list, the open shots first. A vaccine that a product, a link or a refused form ticks is always in the list. A child with no schedule has no open shots, so the sheet then shows the full list. The prototype has no closed list inside the sheet, and none is added.
- **Code:** ui/src/lib/components/vaccines/DoseFields.svelte
- **Resolution:** The sheet lists the open shots, a row for each, and leads to the full form for the rest. Record on a visit ticks what is due there, but never RSV (owner, 2026-12-24); the general form ticks nothing.
- **Screens:** [Record a vaccination sheet](screens/vaccines-record/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Record a vaccination, nothing ticked](screens/vaccines-err-blank/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Record a vaccination, no connection, seen from Save](screens/vaccines-err-offline/README.md) (desktop-1280-light, landscape-844-light, phone-390-light), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md)

### HB-66

**To see one tracker on the Timeline takes eight taps** · usability · this repository · **fixed**

- **Seen:** All nine filter chips start ticked. To see only bottles a parent unticks eight and taps Show. PATTERNS P4 says "with nothing pressed, the list is unfiltered", and the baseline draws them ticked.
- **Why it matters:** The question "when did she last sleep, and for how long?" is asked every day. Nobody will take eight taps for it.
- **Fix:** Start with none pressed, which means all, so that one tap and Show give one tracker. Owner question: may the chips start unpressed, as PATTERNS P4 says, and not ticked, as the baseline draws them?
- **Code:** ui/src/routes/(app)/kids/[kid]/timeline/+page.svelte
- **Resolution:** No chip is pressed at first, which shows everything; one tap and Show give one tracker (owner, 2026-12-24).
- **Screens:** [Timeline](screens/timeline/README.md), [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md)

### HB-67

**With Milestones off, the page still shows its lists** · consistency · this repository · **fixed**

- **Seen:** For the 2-year-old the page says "Milestones are off for Maximiliana…" and then shows every list, with Reached buttons that work. Medication, when it is off, hides its content. DESIGN 8.5 asks to hide lists and add buttons. The baseline of Milestones (09-milestones-module-off) keeps them.
- **Why it matters:** Off means one thing on one page and another on the next.
- **Fix:** Hide the lists and the add buttons as DESIGN 8.5 and Medication do. Owner question: which holds for Milestones, DESIGN 8.5 or its baseline?
- **Code:** ui/src/routes/(app)/kids/[kid]/milestones/+page.svelte
- **Resolution:** With the module off the lists and their buttons are hidden, as on Medication (owner, 2026-12-24).
- **Screens:** [Milestones, a 2-year-old](screens/milestones-toddler/README.md)

### HB-69

**The admin's Home says the app's name and offers nothing** · redundancy · this repository · **fixed**

- **Seen:** The page has the title "Happy Baby Tracker" and the line "Signed in as admin". The navigation shows the name too. Nothing on it leads to Parents, the one page of the admin.
- **Why it matters:** The admin signs in and has to look for the menu.
- **Fix:** This file is this repository's own, so the kit's new home page does not reach it. Title "Home", no signed-in line, which Account has, and one button to Parents. It says nothing about children.
- **Code:** ui/src/routes/(app)/+page.svelte:27
- **Same cause as:** KIT-23
- **Resolution:** The admin’s Home has the title "Home" and one button, Parents.
- **Screens:** [Admin home](screens/admin-home/README.md)

### HB-71

**A blank 48 px row sits above every title from 768 px up** · layout · kit · **fixed**

- **Seen:** From 768 px the admin's pages and the page of a parent with no child start with an empty row of 48 px, because they have no child in the header.
- **Why it matters:** The page looks as if something failed to load at the top.
- **Fix:** Draw the header row from 768 px only when it has something in it (a header or actions snippet).
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/app-shell/app-shell.svelte:158
- **Same cause as:** KIT-14
- **Resolution:** Came with tenant kit v1.7.0: the header row is drawn only when it holds something.
- **Screens:** [Admin home](screens/admin-home/README.md) (desktop-1280-light), [Admin parents](screens/admin-parents/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light), [Create parent, refused](screens/admin-parents-create/README.md) (desktop-1280-light, tablet-768-light), [One-time link shown once](screens/admin-parents-link/README.md) (desktop-1280-light, tablet-768-light), [New reset link from a lower row, what the screen shows](screens/admin-parents-link-low/README.md) (desktop-1280-light), [A parent disabled, what the screen shows](screens/admin-parents-disabled/README.md) (desktop-1280-light), [Disable a parent, confirm](screens/admin-parents-disable/README.md) (desktop-1280-light), [Create parent, username taken](screens/admin-err-taken/README.md) (desktop-1280-light, tablet-768-light), [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md) (desktop-1280-light, tablet-768-light), [Home, a parent with no child](screens/home-new-parent/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, tablet-768-light)

### HB-72

**Page titles sit at different heights** · consistency · kit · **fixed**

- **Seen:** Title and button line up in three ways at 390 px. On the Timeline they are centered on each other. On Growth the button stands 8 px higher than the title, on Medication and Visits 8 px lower. The titles start at y 86, 93 and 84. The baselines differ as well: the Timeline has the title at 78 and the button at 88, Growth 78 and 121, Medication 90 and 90.
- **Why it matters:** The title jumps as the person moves between pages.
- **Fix:** Title and action share a row, centred on each other; the description goes under both, over the full width. The action drops below only when the two do not fit on one line (Access tokens at 360 px). In happybabytracker: the pages of a child draw their own title row, as their baselines do, each with the button in another place. Owner question 13 asks whether they take the kit's one rule. Without an answer they stay as drawn.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/page-header/page-header.svelte
- **Same cause as:** KIT-15
- **Resolution:** Timeline, Growth, Medication and Visits take the kit’s PageHeader too, so the button stands beside its title at one height everywhere (owner, 2026-12-24).
- **Screens:** [Timeline](screens/timeline/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Growth, weight](screens/growth/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Medication](screens/medication/README.md) (phone-360-light, phone-390-dark, phone-390-light), [Visits](screens/visits/README.md) (phone-360-light, phone-390-dark, phone-390-light)

### HB-73

**The space under the page header is twice the rhythm** · layout · kit · **fixed**

- **Seen:** On Account the line under the title is followed by 40 px, and the cards are 16 px apart.
- **Why it matters:** A phone loses a row of content on every page.
- **Fix:** The header gives 18 px to what follows, once: screens add no gap of their own. With a rule: 18 px above it and 18 px below.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/page-header/page-header.svelte
- **Same cause as:** KIT-16
- **Resolution:** Came with tenant kit v1.7.0: the space under the page header is that of the other parts.
- **Screens:** [My account](screens/account/README.md)

### HB-74

**Group labels look like notes beside the field labels** · consistency · kit · **fixed**

- **Seen:** The labels of groups are 12 or 13 px, grey and regular ("Contents", "Kind", "Side", "Vaccines given"), beside bold field labels. COMPONENTS 3 of this app's design asks for that look ("legend, 13 px muted").
- **Why it matters:** A group with its own label looks like a note, and the eye goes past the question.
- **Fix:** The Fieldset of KIT-35 draws every group's legend in the label style; RadioGroup uses it. ThemeSheet hides its legend, which repeats the title. Changes COMPONENTS section 3. In happybabytracker: RadioField.svelte:48, BottleFields.svelte:23 and KidForm.svelte:186 draw their own legends, and stay as they are without an answer. Owner question: may this app's design take the kit's changes to shared parts: the mark of the current page (KIT-04) and of the current tab (KIT-31), the group labels (KIT-20), one place for the button beside a title (KIT-15) and "Repeat the password" (KIT-37)?
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/radio-group/radio-group.svelte
- **Same cause as:** KIT-20
- **Resolution:** The groups of a form have the kit’s label style (owner, 2026-12-24).
- **Screens:** [Log a bottle sheet](screens/log-bottle/README.md), [Log a diaper, no kind](screens/log-err-diaper/README.md), [Log a symptom, blank](screens/log-err-symptom/README.md), [Log nursing sheet](screens/log-nursing/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Edit details sheet](screens/kid-settings/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Child settings, as a page](screens/kid-settings-page/README.md), [Access page](screens/access/README.md), [Add a visit sheet](screens/visit-add/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light), [Record a vaccination sheet](screens/vaccines-record/README.md) (desktop-1280-light, phone-390-dark, phone-390-light, tablet-768-light)

### HB-75

**One thing has several names** · consistency · kit · **fixed**

- **Seen:** The page of an invite says "Confirm password", Account says "Repeat the new password". Sign in has "Sign in with SSO", while Account says "single sign-on".
- **Why it matters:** A person learns a word on one screen and does not find it on the next.
- **Fix:** "Repeat the password" where there is one password, "Repeat the new password" where there is a current one. "Sign in with single sign-on" on the sign-in button. In happybabytracker: "Confirm password" on the invite and reset pages is fixed by pages/set-password.md, so it is part of owner question 13. Without an answer SetPasswordPage.svelte passes that label to the kit's form (labels.confirm).
- **Code:** ui/packages/tenant-kit-ui/src/lib/patterns/SetPasswordForm.svelte; ui/packages/tenant-kit-ui/src/lib/screens/LoginScreen.svelte:75
- **Same cause as:** KIT-37
- **Resolution:** "Repeat the password" on the invite and reset pages too (owner, 2026-12-24).
- **Screens:** [Sign in](screens/login/README.md), [Sign in, wrong password](screens/login-refused/README.md), [Sign in, blank](screens/login-err-blank/README.md), [Sign in, too many attempts](screens/login-err-rate-limited/README.md), [Sign in while the API is unreachable](screens/login-err-server/README.md), [Invite link, set a password](screens/invite/README.md), [Invite link, refused](screens/invite-refused/README.md), [Reset link](screens/reset/README.md), [Reset link, refused](screens/reset-err-refused/README.md), [My account](screens/account/README.md), [Change password, the two differ](screens/account-err-password-mismatch/README.md), [Save a bottle after the session has ended](screens/log-signed-out/README.md)

### HB-76

**A failed save on a page is told in a toast that leaves** · state · kit · **fixed**

- **Seen:** A failed save on the page of a form, opened without its sheet, is told in a toast that leaves after 9 s. It has no Try again. The page looks as before.
- **Why it matters:** Look away for 6 seconds and the page looks saved: the form still shows the values.
- **Fix:** FormFrame, as a page, registers itself the way FormSheet does and shows the same alert above the form, "Couldn't save." and the reason; the submit button is the retry, and the alert goes at the next submit. That is what PATTERNS P1 has for the page. A failure that has a place on the page is said there (KIT-33 for Disable); only a failed Undo has none, and it moves to toast.failure, whose "Try again" posts the Undo again. DESIGN 4.3 gets that wording in place of "only when no sheet is open". When a sheet over such a page closes, the page is registered again: registerSheet holds one value today and lets it go with the sheet. In happybabytracker: the app's own savedAs calls failedSave, so the kit's change reaches it; HB-04 covers the forms that do not use it.
- **Code:** ui/packages/tenant-kit-ui/src/lib/patterns/drawer.ts:182; ui/packages/tenant-kit-ui/src/lib/patterns/drawer.ts (registerSheet)
- **Same cause as:** KIT-38
- **Resolution:** Came with tenant kit v1.7.0: a save that failed on a page is told in an alert that stays above the form.
- **Screens:** [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md)

### HB-77

**Sign in clears the password when the connection was the problem** · state · kit · **fixed**

- **Seen:** With too many attempts, and with the API down, the username stays and the password field is empty.
- **Why it matters:** A password of 16 characters is typed again, on a phone, for nothing.
- **Fix:** LoginScreen takes keepPassword, which the generated page sets for every status but a wrong password.
- **Code:** ui/packages/tenant-kit-ui/src/lib/screens/LoginScreen.svelte; go/scaffold/templates/ui/kit/ui/src/routes/login/+page.svelte.tmpl
- **Same cause as:** KIT-49
- **Resolution:** Came with tenant kit v1.7.0: only a wrong password clears the field.
- **Screens:** [Sign in while the API is unreachable](screens/login-err-server/README.md), [Sign in, too many attempts](screens/login-err-rate-limited/README.md)

### HB-78

**Refused forms have no summary** · consistency · kit · **fixed**

- **Seen:** Change password shows its message under one field and nothing above the form.
- **Why it matters:** Without JavaScript the page comes back at its top, and nothing there says that the form was refused.
- **Fix:** FormErrorSummary above the fields of the kit's form pages and of Change password, with the wording and look of KIT-10. Focus goes to the first refused field (PATTERNS P1): the summary takes it only when none of its errors names a field, and role="alert" announces it either way. COMPONENTS 2 ("that takes focus") changes with it. The fields of these forms get an id, which the summary links to. A new refusal clears an older "Couldn't save" alert, in FormSheet and FormFrame. The summary itself moves the focus, to the first field that its errors name, so a form that uses it gets this without code of its own. In happybabytracker: HB-18 has the same for its medication forms.
- **Code:** go/scaffold/templates/ui-local/kit/ui/src/routes/(app)/admin/users/new/+page.svelte.tmpl; ui/packages/tenant-kit-ui/src/lib/patterns/SetPasswordForm.svelte; ui/packages/tenant-kit-ui/src/lib/screens/AccountScreen.svelte; ui/packages/tenant-kit-ui/src/lib/components/form-error-summary/form-error-summary.svelte
- **Same cause as:** KIT-50
- **Resolution:** Came with tenant kit v1.7.0: Change password and the invite and reset pages have a summary above the fields. The app’s own forms say "Check the fields with a message." there.
- **Screens:** [Change password, the two differ](screens/account-err-password-mismatch/README.md), [Change password, current one wrong](screens/account-err-password-wrong/README.md)

### HB-81

**Every app builds its own list of signed-in devices, or has none** · redundancy · kit · **fixed**

- **Seen:** The app draws its own list of devices on Account and a second one on /account/sessions.
- **Why it matters:** The same list is built in every app, and each one differs.
- **Fix:** A `DevicesSection` in the package, taken from happybabytracker, whose page spec fixes its words: the title "Signed-in devices"; "Each row is a device or browser where you’re signed in. Signing one out ends that session only."; a row per session with the device, the Badge "This device" with "Active now", or "Last active 3 hours ago" and Sign out; "Sign out all other devices", which opens a second step that names the number, says that this device stays signed in, and works without JavaScript; "No other devices are signed in."; the toasts "Signed out {device}" and "Signed out of all other devices". One line is added: the API moves last_seen_at only for a sliding session, so when it equals created_at the row says "Signed in 3 hours ago". When the list cannot be read the section says so and the rest of Account stays. A generated file exports it as an account section with its load and its two actions; the starter slots/account.ts lists it. An app adds one line; the two that have a list of their own replace it with that line, and for the others it stays their choice. In happybabytracker: DevicesSection replaces both lists. Its page spec fixes words that the kit has otherwise: the title "Signed-in devices", "Active now" and "Last active …" (the kit: "Last used …"), "Sign out all other devices" with a second step that names the number, "No other devices are signed in.", and the toasts "Signed out {device}" and "Signed out of all other devices". The part should take these words, or the owner accepts the kit's.
- **Code:** ui/packages/tenant-kit-ui/src/lib/patterns/ (new); go/scaffold/templates/ui/kit/ui/src/lib/devices-section.ts.tmpl (new); ui/tenant/ui/src/lib/slots/account.ts.tmpl; proto/tenantkit/identity/v1/session.proto:39,45
- **Same cause as:** KIT-63
- **Resolution:** Came with tenant kit v1.7.0: Account has its list of signed-in devices, which this app’s page became.
- **Screens:** [My account](screens/account/README.md), [Signed-in devices](screens/account-sessions/README.md)

### HB-83

**A refused form leaves its sheet when the sheet was opened with a query** · state · this repository · **fixed**

- **Seen:** "Advanced: volume per source" in Log a bottle opens the form with ?advanced=1. A refused Save then closes the sheet and shows the form as a page, with its values. Advanced in Nursing and in Pumping does the same, and so does "Record" for a group of vaccines (?antigens=…). A milestone (?item=…) stays in its sheet, because its form posts to the same address.
- **Why it matters:** Home is gone, and Back leads into the form again.
- **Fix:** In savedAs, while a sheet is open, apply a refusal with update({ reset: false, navigate: false }), which the installed SvelteKit has. The app's savedAs is its own, so the kit's fix (KIT-65) does not reach it. A test opens the advanced form of a bottle, gets a refusal and still finds the dialog.
- **Code:** ui/src/lib/drawer.ts (savedAs, return update({ reset: false }))
- **Same cause as:** KIT-65
- **Resolution:** A refusal leaves the sheet and its address as they are.
- **Screens:** [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md), [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md)

### HB-86

**Undo over an open sheet empties that sheet** · state · this repository · **fixed**

- **Seen:** A diaper was deleted, Log a bottle was opened, Formula ticked and 95 typed. Undo in the toast brings the diaper back and says "Entry restored". The sheet is still open, with no source and no volume. Access loses what is typed too: "Parent’s username" and the chosen role are empty after the Undo of a role change, and already after the role change itself (tried by hand at 390 px).
- **Why it matters:** The toast stands over the next sheet for 6 s, so the tap comes while the parent is typing. The feed has to be typed again.
- **Fix:** takeBack calls invalidateAll, which drops the sheet, and refreshDrawer puts it back with the data of the server. The kit's loadAgain() instead (KIT-67), which waits while a sheet is open, also after an Undo that worked. The page under it loads when the sheet closes, and the load is dropped when the parent goes to another page. The toast says "Entry restored" at once, as today. On a page of formRoutes that is open as a page, takeBack loads nothing, or the load would replace what is typed there. Access is the exception to both, because its list is on it: it gives loadAgain its own load, refreshDrawer in the sheet and refreshAll as a page, which starts at once when the session answers (HB-85). In both, the typed username and the chosen role are put back, except after Give access has worked. loadAgain() comes from the kit, so this waits for the same kit release as HB-85. Tests: type a volume, tap Undo over the sheet, once with an answer and once without, and find the volume still there; type a username in Access, change a role, tap Undo, and find it still there after both, in the sheet and on the page.
- **Code:** ui/src/lib/drawer.ts:54 (refreshDrawer), :92 to :99 (takeBack) and :144 (stay); ui/src/routes/(app)/kids/[kid]/access/+page.svelte:141
- **Same cause as:** KIT-67
- **Resolution:** After an Undo the page behind the sheet loads again when the sheet closes, and the sheet keeps what was typed.
- **Screens:** [Undo tapped over an open sheet: what was typed is gone](screens/undo-over-sheet/README.md)

## Polish

### HB-52

**Details and Signed-in devices exist twice** · redundancy · this repository · **fixed**

- **Seen:** /account/profile and /account/sessions show the same cards as Account. No link leads to them. They are where the cards post without JavaScript.
- **Why it matters:** Two layouts of one form have to be kept the same.
- **Fix:** /account/profile stays only as the answer to a refusal without JavaScript; a saved form goes back to /account with a 303. /account/sessions goes away with the kit's devices section (HB-81).
- **Code:** ui/src/routes/(app)/account/profile/+page.svelte; ui/src/routes/(app)/account/sessions/+page.svelte
- **Resolution:** /account/profile is only the answer to a refusal without JavaScript. /account/sessions leads to Account, which has the list.
- **Screens:** [Your details](screens/account-profile/README.md), [Signed-in devices](screens/account-sessions/README.md), [Your details, saved](screens/account-profile-saved/README.md)

### HB-53

**The sentence about signing out stands three times on Notifications** · redundancy · this repository · **fixed**

- **Seen:** Notifications ends both cards with the same sentence about signing out, and says it a third time when New topic is open. The design has the sentence nowhere. The note on every row of Modules and "Sign out of admin" are the prototype's and stay.
- **Why it matters:** A sentence that is on every row is read on none.
- **Fix:** Say the sentence once, under the two cards.
- **Code:** ui/src/routes/(app)/account/notifications/+page.svelte
- **Resolution:** The sentence is said once, under the cards.
- **Screens:** [Notifications](screens/account-notifications/README.md), [Notifications, ntfy on and New topic open](screens/account-notifications-ntfy-on/README.md), [Notifications, ntfy children saved](screens/account-notifications-saved/README.md)

### HB-54

**Small gaps in the words of cards** · content · this repository · **fixed**

- **Seen:** Tiles with nothing logged (Nursing, Sleep, Tummy time, Pumping, Feeding) have one line and are about 96 px high beside tiles of 109 px with two. The Milestones tile says "Open Milestones", where the baseline names the open list, "By 2 months". Failure sentences have straight apostrophes ("Couldn't"), the rest of the app curly ones.
- **Why it matters:** Each is small. Together they make the cards look unfinished.
- **Fix:** A second line on every tile, "None yet", the words that Today uses for the same thing. The title of the open list on the Milestones tile. Curly apostrophes in lib/drawer.ts:44 and :45. The course line "08:00, 14:00, 20:00" is the baseline's and stays.
- **Code:** ui/src/lib/components/QuickLog.svelte; ui/src/lib/home.ts; ui/src/lib/drawer.ts:44
- **Resolution:** Every tile has a second line, and Milestones names its open list. The app’s own sentences have curved apostrophes (owner, 2026-12-24); the kit’s sentences have them since tenant kit v1.9.0.
- **Screens:** [Home, a dense day](screens/home/README.md), [Home, as a caregiver](screens/home-caregiver/README.md), [Home, a dose overdue](screens/home-overdue/README.md), [Home, a 2-year-old with a long name](screens/home-sparse/README.md), [Save a bottle while the API is unreachable](screens/log-err-api-down/README.md), [Log a bottle, no connection](screens/log-bottle-offline/README.md)

### HB-55

**An odd number of figures leaves an empty half card** · visual · this repository · **fixed**

- **Seen:** Today for the 2-year-old is a card with "Sleep: None yet" at the left, a line in the middle and nothing at the right. The first card of the Timeline has "Last sleep" and two empty cells.
- **Why it matters:** It looks as if a value failed to load.
- **Fix:** A rule for each grid. "Since last" has three columns: one figure spans all three, two span one and two. Today has two columns and Tummy time spans both at its end: when the number of figures before it is odd, the last of them spans both too.
- **Code:** ui/src/lib/components/TodaySummary.svelte; ui/src/routes/(app)/kids/[kid]/timeline/+page.svelte
- **Resolution:** An odd last figure takes the full width, in Today and in Since last.
- **Screens:** [Home, a 2-year-old with a long name](screens/home-sparse/README.md) (desktop-1280-dark, desktop-1280-light, desktop-1920-light, phone-360-light, phone-390-dark, phone-390-light), [Timeline, nothing in range](screens/timeline-empty/README.md) (phone-390-dark, phone-390-light)

### HB-56

**Toasts have two heights** · visual · kit · **fixed**

- **Seen:** A toast without an action is 33 px high, one with Undo or two lines 55 to 57 px.
- **Why it matters:** The low one looks cut off, and the message moves when Undo is answered.
- **Fix:** A toast of one phrase has no full stop; the fixed failure sentences keep theirs. One minimum height, 48 px. One toast at a time: the package exports a toast that clears the one before, which the kit's own code does by hand and two tenants forget. In happybabytracker: the design has no full stop in a toast of one phrase either.
- **Code:** ui/packages/tenant-kit-ui/src/lib/screens/UsersScreen.svelte; ui/packages/tenant-kit-ui/src/lib/components/toaster/toaster.svelte
- **Same cause as:** KIT-40
- **Resolution:** Came with tenant kit v1.7.0: a toast of one phrase has one height and no full stop.
- **Screens:** [Entry deleted, Undo toast](screens/undo-toast/README.md) (phone-390-dark, phone-390-light), [Toast: Entry added](screens/log-toast-added/README.md) (phone-390-dark, phone-390-light), [Toast: Entry saved](screens/log-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Entry restored](screens/log-toast-restored/README.md) (phone-390-dark, phone-390-light), [Toast: Could not undo that](screens/log-toast-undo-failed/README.md) (phone-390-dark, phone-390-light), [Toast: Measurement added](screens/growth-toast-added/README.md) (phone-390-dark, phone-390-light), [Toast: Measurement saved](screens/growth-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Measurement deleted](screens/growth-toast-deleted/README.md) (phone-390-dark, phone-390-light), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md) (phone-390-dark, phone-390-light), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md) (phone-390-dark, phone-390-light), [Toast: Course added](screens/medication-toast-added/README.md) (phone-390-dark, phone-390-light), [Toast: Course saved](screens/medication-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Course deleted](screens/medication-toast-deleted/README.md) (phone-390-dark, phone-390-light), [Toast: Dose saved](screens/dose-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Dose deleted](screens/dose-toast-deleted/README.md) (phone-390-dark, phone-390-light), [Toast: Visit added](screens/visits-toast-added/README.md) (phone-390-dark, phone-390-light), [Toast: Visit saved](screens/visits-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Visit recorded](screens/visits-toast-recorded/README.md) (phone-390-dark, phone-390-light), [Toast: Visit cancelled](screens/visits-toast-cancelled/README.md) (phone-390-dark, phone-390-light), [Toast: Visit restored](screens/visits-toast-restored/README.md) (phone-390-dark, phone-390-light), [Toast: Visit deleted](screens/visits-toast-deleted/README.md) (phone-390-dark, phone-390-light), [Toast: Milestone saved](screens/milestones-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Milestone removed](screens/milestones-toast-removed/README.md) (phone-390-dark, phone-390-light), [Toast: Milestone restored](screens/milestones-toast-restored/README.md) (phone-390-dark, phone-390-light), [Toast: Modules saved](screens/modules-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Details saved](screens/kid-toast-saved/README.md) (phone-390-dark, phone-390-light), [Toast: Child added](screens/kid-toast-added/README.md) (phone-390-dark, phone-390-light), [Toast: Child deleted](screens/kid-toast-deleted/README.md) (phone-390-dark, phone-390-light), [Toast: Access added](screens/access-toast-added/README.md) (phone-390-dark, phone-390-light), [Toast: Role changed](screens/access-toast-role/README.md) (phone-390-dark, phone-390-light), [Toast: Access removed](screens/access-toast-removed/README.md) (phone-390-dark, phone-390-light), [Toast after Undo of a removed grant](screens/access-toast-undone/README.md) (phone-390-dark, phone-390-light), [Toast: You left](screens/access-toast-left-sheet/README.md) (phone-390-dark, phone-390-light), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md) (phone-390-dark, phone-390-light), [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md) (phone-390-light), [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md) (phone-390-light), [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md) (phone-390-light), [Undo tapped over an open sheet: what was typed is gone](screens/undo-over-sheet/README.md) (phone-390-light)

### HB-68

**The note that Milestones are off falls apart** · visual · this repository · **fixed**

- **Seen:** The two lines of the note stand far apart, because the link inside the sentence is 44 px high and stretches its line.
- **Why it matters:** It reads as two notes.
- **Fix:** Put the link on a line of its own under the sentence.
- **Code:** ui/src/routes/(app)/kids/[kid]/milestones/+page.svelte
- **Resolution:** The note is one sentence with a button of its own under it for a guardian.
- **Screens:** [Milestones, a 2-year-old](screens/milestones-toddler/README.md) (phone-390-light)

### HB-80

**From 768 px a toast is centered on the window, not on the page** · layout · kit · **fixed**

- **Seen:** At 768 px a toast runs from x 207 to 560 and crosses the border of the side navigation, at 225. At 1280 px it is centered on 640, and the column on 752.
- **Why it matters:** It looks misplaced, and on a tablet it covers the navigation.
- **Fix:** From 768 px the toaster is moved by half the width of the side navigation, to the middle of the main column. svelte-sonner fixes `left: 50%` above 600 px and ignores the offset there, so the shell sets it in CSS on the container. While a sheet or a dialog is open, with `bare` (KIT-58) and on a phone it stays in the middle of the window, where the sheet is. COMPONENTS 8 says so.
- **Code:** ui/packages/tenant-kit-ui/src/lib/components/toaster; app-shell/app-shell.svelte; ui/design-system/COMPONENTS.md 8
- **Same cause as:** KIT-62
- **Resolution:** Came with tenant kit v1.7.0: from 768 px a toast stands in the middle of the page’s column.
- **Screens:** [Entry deleted, Undo toast](screens/undo-toast/README.md) (desktop-1280-light, tablet-768-light), [Toast: Entry added](screens/log-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Entry saved](screens/log-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Entry restored](screens/log-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Could not undo that](screens/log-toast-undo-failed/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement added](screens/growth-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement saved](screens/growth-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Measurement deleted](screens/growth-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md) (desktop-1280-light, tablet-768-light), [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course added](screens/medication-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course saved](screens/medication-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Course deleted](screens/medication-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Dose saved](screens/dose-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Dose deleted](screens/dose-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit added](screens/visits-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit saved](screens/visits-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit recorded](screens/visits-toast-recorded/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit cancelled](screens/visits-toast-cancelled/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit restored](screens/visits-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Visit deleted](screens/visits-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone saved](screens/milestones-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone removed](screens/milestones-toast-removed/README.md) (desktop-1280-light, tablet-768-light), [Toast: Milestone restored](screens/milestones-toast-restored/README.md) (desktop-1280-light, tablet-768-light), [Toast: Modules saved](screens/modules-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Details saved](screens/kid-toast-saved/README.md) (desktop-1280-light, tablet-768-light), [Toast: Child added](screens/kid-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Child deleted](screens/kid-toast-deleted/README.md) (desktop-1280-light, tablet-768-light), [Toast: Access added](screens/access-toast-added/README.md) (desktop-1280-light, tablet-768-light), [Toast: Role changed](screens/access-toast-role/README.md) (desktop-1280-light, tablet-768-light), [Toast: Access removed](screens/access-toast-removed/README.md) (desktop-1280-light, tablet-768-light), [Toast after Undo of a removed grant](screens/access-toast-undone/README.md) (desktop-1280-light, tablet-768-light), [Toast: You left](screens/access-toast-left-sheet/README.md) (desktop-1280-light, tablet-768-light), [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md) (desktop-1280-light, tablet-768-light), [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md) (desktop-1280-light), [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md) (desktop-1280-light), [Undo tapped over an open sheet: what was typed is gone](screens/undo-over-sheet/README.md) (desktop-1280-light)

## Screens

| Screen | Route | Screenshots | critical | major | minor | polish |
|---|---|---|---|---|---|---|
| [Sign in](screens/login/README.md) | `/login` | 7 | 0 | 0 | 2 | 0 |
| [Sign in, wrong password](screens/login-refused/README.md) | `/login` | 7 | 0 | 0 | 3 | 0 |
| [Unknown page, signed in](screens/not-found/README.md) | `/no-such-page` | 7 | 0 | 0 | 1 | 0 |
| [My account](screens/account/README.md) | `/account` | 7 | 0 | 4 | 5 | 0 |
| [More sheet](screens/more-sheet/README.md) | `/account` | 3 | 0 | 1 | 1 | 0 |
| [Change theme sheet](screens/theme-sheet/README.md) | `/account` | 7 | 0 | 0 | 1 | 0 |
| [Home, a dense day](screens/home/README.md) | `/kids/{kid}` | 7 | 0 | 4 | 6 | 1 |
| [Home, as a caregiver](screens/home-caregiver/README.md) | `/kids/{kid}` | 5 | 0 | 4 | 6 | 1 |
| [Leave this child, confirm](screens/home-leave/README.md) | `/kids/{kid}` | 4 | 0 | 4 | 5 | 0 |
| [Home, a 2-year-old with a long name](screens/home-sparse/README.md) | `/kids/{kid}` | 7 | 0 | 4 | 5 | 2 |
| [Home, a parent with no child](screens/home-new-parent/README.md) | `/` | 7 | 0 | 2 | 2 | 0 |
| [Home, two timers running](screens/home-running/README.md) | `/kids/{kid}` | 7 | 0 | 4 | 5 | 0 |
| [Switch child sheet](screens/kid-switcher/README.md) | `/kids/{kid}` | 5 | 0 | 0 | 1 | 0 |
| [Choose child (no-JS page)](screens/choose-child/README.md) | `/kids` | 5 | 0 | 4 | 1 | 0 |
| [Log a bottle sheet](screens/log-bottle/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 1 | 3 | 0 |
| [Log a bottle, volume per source](screens/log-bottle-sources/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 1 | 2 | 0 |
| [Log a bottle, refused](screens/log-bottle-refused/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 1 | 2 | 0 |
| [Log a bottle, no connection](screens/log-bottle-offline/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 1 | 1 | 1 |
| [Log a bottle, as a page (no-JS route)](screens/log-bottle-page/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 5 | 1 | 0 |
| [Log nursing sheet](screens/log-nursing/README.md) | `/kids/{kid}/log/nursing` | 6 | 0 | 1 | 3 | 0 |
| [Log pumping sheet](screens/log-pumping/README.md) | `/kids/{kid}/log/pumping` | 5 | 0 | 1 | 2 | 0 |
| [Log a diaper sheet](screens/log-diaper/README.md) | `/kids/{kid}/log/diapers` | 5 | 0 | 0 | 2 | 0 |
| [Log a meal sheet](screens/log-meal/README.md) | `/kids/{kid}/log/meals` | 4 | 0 | 0 | 3 | 0 |
| [Log a symptom sheet, fever](screens/log-symptom/README.md) | `/kids/{kid}/log/symptoms` | 6 | 0 | 0 | 3 | 0 |
| [Log sleep, as a page](screens/log-sleep-page/README.md) | `/kids/{kid}/log/sleep` | 4 | 0 | 4 | 1 | 0 |
| [Edit bottle sheet](screens/edit-bottle/README.md) | `/kids/{kid}/log/bottles/{id}` | 5 | 0 | 1 | 2 | 0 |
| [Edit nursing sheet](screens/edit-nursing-weighed/README.md) | `/kids/{kid}/log/nursing/{id}` | 4 | 0 | 1 | 1 | 0 |
| [Edit sleep sheet](screens/edit-sleep/README.md) | `/kids/{kid}/log/sleep/{id}` | 4 | 0 | 0 | 2 | 0 |
| [Delete an entry, confirm](screens/edit-delete-confirm/README.md) | `/kids/{kid}/log/diapers/{id}` | 6 | 0 | 0 | 3 | 0 |
| [Entry deleted, Undo toast](screens/undo-toast/README.md) | `/kids/{kid}/timeline` | 5 | 0 | 5 | 2 | 2 |
| [Timeline](screens/timeline/README.md) | `/kids/{kid}/timeline` | 7 | 0 | 5 | 7 | 0 |
| [Timeline, one day, bottles and sleep only](screens/timeline-filtered/README.md) | `/kids/{kid}/timeline` | 5 | 0 | 4 | 4 | 0 |
| [Timeline, range refused](screens/timeline-refused/README.md) | `/kids/{kid}/timeline` | 4 | 0 | 4 | 1 | 0 |
| [Timeline, nothing in range](screens/timeline-empty/README.md) | `/kids/{kid}/timeline` | 5 | 0 | 4 | 1 | 1 |
| [Growth, weight](screens/growth/README.md) | `/kids/{kid}/growth` | 7 | 0 | 6 | 3 | 0 |
| [Growth, head circumference](screens/growth-head/README.md) | `/kids/{kid}/growth` | 5 | 0 | 6 | 2 | 0 |
| [Growth, a measurement selected](screens/growth-selected/README.md) | `/kids/{kid}/growth` | 5 | 0 | 6 | 2 | 0 |
| [Growth, two measurements](screens/growth-sparse/README.md) | `/kids/{kid}/growth` | 5 | 0 | 6 | 0 | 0 |
| [Add a measurement sheet](screens/growth-add/README.md) | `/kids/{kid}/growth/new` | 5 | 0 | 0 | 2 | 0 |
| [Add a measurement, refused](screens/growth-add-refused/README.md) | `/kids/{kid}/growth/new` | 4 | 0 | 0 | 4 | 0 |
| [Edit measurement sheet](screens/growth-edit/README.md) | `/kids/{kid}/growth/{id}` | 4 | 0 | 0 | 3 | 0 |
| [Vaccines](screens/vaccines/README.md) | `/kids/{kid}/vaccines` | 7 | 0 | 5 | 6 | 0 |
| [Vaccines, a 2-year-old with one record](screens/vaccines-behind/README.md) | `/kids/{kid}/vaccines` | 5 | 0 | 5 | 5 | 0 |
| [Vaccines, as a caregiver](screens/vaccines-caregiver/README.md) | `/kids/{kid}/vaccines` | 4 | 0 | 5 | 4 | 0 |
| [Record a vaccination sheet](screens/vaccines-record/README.md) | `/kids/{kid}/vaccines/new` | 6 | 0 | 0 | 4 | 0 |
| [Edit vaccination sheet](screens/vaccines-edit/README.md) | `/kids/{kid}/vaccines/{id}` | 5 | 0 | 0 | 3 | 0 |
| [Medication](screens/medication/README.md) | `/kids/{kid}/medication` | 7 | 0 | 4 | 5 | 0 |
| [Medication, doses of one course](screens/medication-filtered/README.md) | `/kids/{kid}/medication` | 4 | 0 | 5 | 4 | 0 |
| [Medication, switched off](screens/medication-off/README.md) | `/kids/{kid}/medication` | 5 | 0 | 4 | 1 | 0 |
| [Add a course sheet](screens/medication-add/README.md) | `/kids/{kid}/medication/new` | 6 | 0 | 0 | 1 | 0 |
| [Edit course sheet](screens/medication-edit/README.md) | `/kids/{kid}/medication/{id}` | 5 | 0 | 0 | 2 | 0 |
| [Edit dose sheet](screens/dose-edit/README.md) | `/kids/{kid}/medication/doses/{id}` | 4 | 0 | 0 | 2 | 0 |
| [Log dose now tapped a second time](screens/dose-logged-twice/README.md) | `/kids/{kid}/medication` | 4 | 0 | 5 | 1 | 0 |
| [Dose logged](screens/dose-logged/README.md) | `/kids/{kid}/medication` | 4 | 0 | 5 | 3 | 0 |
| [Visits](screens/visits/README.md) | `/kids/{kid}/visits` | 7 | 0 | 4 | 4 | 0 |
| [Visits, none yet](screens/visits-empty/README.md) | `/kids/{kid}/visits` | 4 | 0 | 4 | 2 | 0 |
| [A visit to come](screens/visit-upcoming/README.md) | `/kids/{kid}/visits/{id}` | 7 | 0 | 4 | 2 | 0 |
| [A past visit, recorded](screens/visit-recorded/README.md) | `/kids/{kid}/visits/{id}` | 5 | 0 | 4 | 3 | 0 |
| [Delete a visit, confirm](screens/visit-delete/README.md) | `/kids/{kid}/visits/{id}` | 4 | 0 | 4 | 3 | 0 |
| [Add a visit sheet](screens/visit-add/README.md) | `/kids/{kid}/visits/new` | 6 | 0 | 0 | 2 | 0 |
| [Edit visit sheet](screens/visit-edit/README.md) | `/kids/{kid}/visits/{id}/edit` | 5 | 0 | 0 | 1 | 0 |
| [After the visit sheet](screens/visit-outcome/README.md) | `/kids/{kid}/visits/{id}/outcome` | 5 | 0 | 0 | 1 | 0 |
| [Milestones](screens/milestones/README.md) | `/kids/{kid}/milestones` | 7 | 0 | 4 | 3 | 0 |
| [Milestones, a 2-year-old](screens/milestones-toddler/README.md) | `/kids/{kid}/milestones` | 4 | 0 | 4 | 2 | 1 |
| [Mark as reached sheet](screens/milestone-reached/README.md) | `/kids/{kid}/milestones/new` | 5 | 0 | 0 | 1 | 0 |
| [Edit milestone sheet](screens/milestone-edit/README.md) | `/kids/{kid}/milestones/{id}` | 4 | 0 | 0 | 2 | 0 |
| [Add a milestone sheet](screens/milestone-add/README.md) | `/kids/{kid}/milestones/new` | 4 | 0 | 0 | 1 | 0 |
| [Export PDF](screens/export/README.md) | `/kids/{kid}/export` | 7 | 0 | 4 | 3 | 0 |
| [Export PDF, refused](screens/export-refused/README.md) | `/kids/{kid}/export` | 4 | 0 | 4 | 1 | 0 |
| [Child profile](screens/kid-profile/README.md) | `/kids/{kid}/profile` | 7 | 0 | 4 | 4 | 0 |
| [Delete a child, reached from the profile, confirm open](screens/kid-delete/README.md) | `/kids/{kid}/settings` | 5 | 0 | 5 | 3 | 0 |
| [Edit details sheet](screens/kid-settings/README.md) | `/kids/{kid}/settings` | 6 | 0 | 0 | 4 | 0 |
| [Child settings, as a page](screens/kid-settings-page/README.md) | `/kids/{kid}/settings` | 5 | 0 | 4 | 5 | 0 |
| [Access sheet](screens/access-sheet/README.md) | `/kids/{kid}/access` | 6 | 0 | 0 | 1 | 0 |
| [Access page](screens/access/README.md) | `/kids/{kid}/access` | 5 | 0 | 4 | 3 | 0 |
| [Give access, unknown username](screens/access-refused/README.md) | `/kids/{kid}/access` | 5 | 0 | 0 | 1 | 0 |
| [Modules sheet](screens/modules-sheet/README.md) | `/kids/{kid}/modules` | 6 | 0 | 0 | 1 | 0 |
| [Modules page](screens/modules/README.md) | `/kids/{kid}/modules` | 5 | 0 | 4 | 2 | 0 |
| [Add a child sheet](screens/kid-new/README.md) | `/kids/new` | 6 | 0 | 0 | 1 | 0 |
| [Add a child, refused](screens/kid-new-refused/README.md) | `/kids/new` | 5 | 1 | 0 | 4 | 0 |
| [Your details](screens/account-profile/README.md) | `/account/profile` | 5 | 0 | 4 | 1 | 1 |
| [Signed-in devices](screens/account-sessions/README.md) | `/account/sessions` | 5 | 0 | 4 | 2 | 1 |
| [Notifications](screens/account-notifications/README.md) | `/account/notifications` | 7 | 0 | 4 | 2 | 1 |
| [Admin home](screens/admin-home/README.md) | `/` | 4 | 0 | 3 | 4 | 0 |
| [Admin parents](screens/admin-parents/README.md) | `/admin/parents` | 7 | 0 | 3 | 3 | 0 |
| [Create parent, refused](screens/admin-parents-create/README.md) | `/admin/parents` | 5 | 0 | 3 | 3 | 0 |
| [One-time link shown once](screens/admin-parents-link/README.md) | `/admin/parents` | 5 | 1 | 3 | 3 | 0 |
| [New reset link from a lower row, what the screen shows](screens/admin-parents-link-low/README.md) | `/admin/parents` | 4 | 1 | 3 | 1 | 0 |
| [A parent disabled, what the screen shows](screens/admin-parents-disabled/README.md) | `/admin/parents` | 4 | 1 | 3 | 1 | 0 |
| [Disable a parent, confirm](screens/admin-parents-disable/README.md) | `/admin/parents` | 4 | 0 | 3 | 3 | 0 |
| [Invite link, set a password](screens/invite/README.md) | `/invite/{token}` | 7 | 0 | 0 | 2 | 0 |
| [Invite link, refused](screens/invite-refused/README.md) | `/invite/{token}` | 4 | 0 | 0 | 3 | 0 |
| [Reset link](screens/reset/README.md) | `/reset/{token}` | 4 | 0 | 0 | 2 | 0 |
| [A link that no longer works](screens/invite-invalid/README.md) | `/invite/{token}` | 5 | 0 | 0 | 1 | 0 |
| [A child this parent cannot see](screens/kid-not-found/README.md) | `/kids/{kid}` | 5 | 0 | 0 | 1 | 0 |
| [Parents list, as a parent](screens/admin-refused/README.md) | `/admin/parents` | 4 | 0 | 1 | 0 | 0 |
| [Home without JavaScript](screens/home-nojs/README.md) | `/kids/{kid}` | 4 | 0 | 1 | 2 | 0 |
| [Toast: Entry added](screens/log-toast-added/README.md) | `/kids/{kid}` | 5 | 0 | 4 | 3 | 2 |
| [Toast: Entry saved](screens/log-toast-saved/README.md) | `/kids/{kid}/timeline` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Entry restored](screens/log-toast-restored/README.md) | `/kids/{kid}/timeline` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Could not undo that](screens/log-toast-undo-failed/README.md) | `/kids/{kid}/timeline` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Measurement added](screens/growth-toast-added/README.md) | `/kids/{kid}/growth` | 5 | 0 | 6 | 0 | 2 |
| [Toast: Measurement saved](screens/growth-toast-saved/README.md) | `/kids/{kid}/growth` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Measurement deleted](screens/growth-toast-deleted/README.md) | `/kids/{kid}/growth` | 5 | 0 | 5 | 0 | 2 |
| [Save tapped, the answer still on its way](screens/log-saving/README.md) | `/kids/{kid}/log/bottles` | 4 | 0 | 2 | 1 | 0 |
| [Save tapped twice while the first is on its way: two bottles](screens/log-saved-twice/README.md) | `/kids/{kid}/timeline` | 4 | 0 | 5 | 0 | 0 |
| [Toast: Vaccination recorded](screens/vaccines-toast-recorded/README.md) | `/kids/{kid}/vaccines` | 5 | 0 | 4 | 3 | 2 |
| [Toast: Vaccination saved](screens/vaccines-toast-saved/README.md) | `/kids/{kid}/vaccines` | 5 | 0 | 4 | 2 | 2 |
| [Toast: Vaccination deleted](screens/vaccines-toast-deleted/README.md) | `/kids/{kid}/vaccines` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Course added](screens/medication-toast-added/README.md) | `/kids/{kid}/medication` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Course saved](screens/medication-toast-saved/README.md) | `/kids/{kid}/medication` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Course deleted](screens/medication-toast-deleted/README.md) | `/kids/{kid}/medication` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Dose saved](screens/dose-toast-saved/README.md) | `/kids/{kid}/medication` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Dose deleted](screens/dose-toast-deleted/README.md) | `/kids/{kid}/medication` | 5 | 1 | 4 | 1 | 2 |
| [Toast: Visit added](screens/visits-toast-added/README.md) | `/kids/{kid}/visits` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Visit saved](screens/visits-toast-saved/README.md) | `/kids/{kid}/visits/{id}` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Visit recorded](screens/visits-toast-recorded/README.md) | `/kids/{kid}/visits/{id}` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Visit cancelled](screens/visits-toast-cancelled/README.md) | `/kids/{kid}/visits/{id}` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Visit restored](screens/visits-toast-restored/README.md) | `/kids/{kid}/visits/{id}` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Visit deleted](screens/visits-toast-deleted/README.md) | `/kids/{kid}/visits` | 5 | 0 | 4 | 1 | 2 |
| [Toast: Milestone saved](screens/milestones-toast-saved/README.md) | `/kids/{kid}/milestones` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Milestone removed](screens/milestones-toast-removed/README.md) | `/kids/{kid}/milestones` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Milestone restored](screens/milestones-toast-restored/README.md) | `/kids/{kid}/milestones` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Modules saved](screens/modules-toast-saved/README.md) | `/kids/{kid}/profile` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Details saved](screens/kid-toast-saved/README.md) | `/kids/{kid}/profile` | 5 | 0 | 4 | 0 | 2 |
| [Toast: Child added](screens/kid-toast-added/README.md) | `/kids/{kid}` | 5 | 0 | 4 | 2 | 2 |
| [Toast: Child deleted](screens/kid-toast-deleted/README.md) | `/` | 5 | 0 | 1 | 0 | 2 |
| [Child deleted from the page the profile links to](screens/kid-deleted-from-page/README.md) | `/` | 5 | 0 | 1 | 1 | 0 |
| [Delete a child, the name does not match](screens/kid-err-delete-name/README.md) | `/kids/{kid}/settings` | 5 | 0 | 5 | 2 | 0 |
| [Toast: Access added](screens/access-toast-added/README.md) | `/kids/{kid}/access` | 6 | 0 | 0 | 2 | 2 |
| [Toast: Role changed](screens/access-toast-role/README.md) | `/kids/{kid}/access` | 6 | 0 | 0 | 1 | 2 |
| [Toast: Access removed](screens/access-toast-removed/README.md) | `/kids/{kid}/access` | 6 | 0 | 0 | 2 | 2 |
| [Toast after Undo of a removed grant](screens/access-toast-undone/README.md) | `/kids/{kid}/access` | 6 | 0 | 0 | 2 | 2 |
| [Leave a child from Home: no message](screens/access-toast-left/README.md) | `/` | 5 | 0 | 1 | 1 | 0 |
| [Toast: You left](screens/access-toast-left-sheet/README.md) | `/` | 5 | 0 | 4 | 0 | 2 |
| [Log nursing, end before start](screens/log-err-nursing/README.md) | `/kids/{kid}/log/nursing` | 6 | 0 | 1 | 2 | 0 |
| [Log pumping, blank](screens/log-err-pumping/README.md) | `/kids/{kid}/log/pumping` | 6 | 0 | 1 | 2 | 0 |
| [Log a diaper, no kind](screens/log-err-diaper/README.md) | `/kids/{kid}/log/diapers` | 5 | 0 | 0 | 3 | 0 |
| [Log a meal, blank](screens/log-err-meal/README.md) | `/kids/{kid}/log/meals` | 5 | 0 | 0 | 2 | 0 |
| [Log a symptom, blank](screens/log-err-symptom/README.md) | `/kids/{kid}/log/symptoms` | 5 | 0 | 0 | 4 | 0 |
| [Log a bottle, volume and time out of range](screens/log-err-bottle-range/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 1 | 3 | 0 |
| [Start sleep while a sleep timer runs](screens/log-err-timer-running/README.md) | `/kids/{kid}/log/sleep` | 5 | 0 | 4 | 1 | 0 |
| [Add a measurement, out of range and in the future](screens/growth-err-range/README.md) | `/kids/{kid}/growth/new` | 5 | 0 | 0 | 5 | 0 |
| [Record a vaccination, nothing ticked](screens/vaccines-err-blank/README.md) | `/kids/{kid}/vaccines/new` | 6 | 1 | 0 | 4 | 0 |
| [Dismiss older lines, no date](screens/vaccines-err-dismiss/README.md) | `/kids/{kid}/vaccines` | 5 | 0 | 4 | 2 | 0 |
| [Add a course, blank](screens/medication-err-course/README.md) | `/kids/{kid}/medication/new` | 6 | 0 | 0 | 2 | 0 |
| [Edit dose, time in the future](screens/medication-err-dose/README.md) | `/kids/{kid}/medication/doses/{id}` | 5 | 0 | 0 | 2 | 0 |
| [Add a visit, blank](screens/visits-err-blank/README.md) | `/kids/{kid}/visits/new` | 6 | 1 | 0 | 4 | 0 |
| [After the visit, someone else saved first](screens/visits-err-conflict/README.md) | `/kids/{kid}/visits/{id}/outcome` | 5 | 0 | 0 | 1 | 0 |
| [After the visit, blank](screens/visits-err-outcome/README.md) | `/kids/{kid}/visits/{id}/outcome` | 5 | 0 | 0 | 2 | 0 |
| [Provider search, registry not reachable](screens/visits-err-provider/README.md) | `/kids/{kid}/visits/new` | 6 | 0 | 0 | 2 | 0 |
| [Record a vaccination, no connection, seen from Save](screens/vaccines-err-offline/README.md) | `/kids/{kid}/vaccines/new` | 6 | 0 | 1 | 2 | 0 |
| [Add a visit, no connection, seen from Save](screens/visits-err-save-offline/README.md) | `/kids/{kid}/visits/new` | 6 | 0 | 1 | 1 | 0 |
| [Log nursing, no connection, seen from Save](screens/log-err-save-offline/README.md) | `/kids/{kid}/log/nursing` | 6 | 0 | 2 | 1 | 0 |
| [Log a bottle, advanced, refused: the sheet is gone](screens/log-err-query/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 5 | 2 | 0 |
| [Record a group of vaccines, refused: the sheet is gone](screens/vaccines-err-query/README.md) | `/kids/{kid}/vaccines/new` | 5 | 0 | 4 | 4 | 0 |
| [Save a bottle after the session has ended](screens/log-signed-out/README.md) | `/login` | 4 | 1 | 0 | 2 | 0 |
| [Signed in again: Entry added, and no entry](screens/log-signed-out-after/README.md) | `/kids/{kid}` | 4 | 1 | 4 | 0 | 2 |
| [Signed in again after Undo: Entry restored, and no entry](screens/undo-signed-out-after/README.md) | `/kids/{kid}/timeline` | 4 | 1 | 4 | 0 | 2 |
| [Log a bottle, stored, the answer lost on the way](screens/log-err-lost-answer/README.md) | `/kids/{kid}/log/bottles` | 4 | 0 | 2 | 1 | 0 |
| [Signed in again after Cancel visit: Visit cancelled, and it is not](screens/visits-signed-out-after/README.md) | `/kids/{kid}` | 4 | 1 | 4 | 0 | 2 |
| [Undo tapped over an open sheet: what was typed is gone](screens/undo-over-sheet/README.md) | `/kids/{kid}/log/bottles` | 4 | 0 | 1 | 2 | 2 |
| [Home, the overdue dose logged by mistake and deleted](screens/home-dose-taken-back/README.md) | `/kids/{kid}` | 4 | 1 | 4 | 1 | 0 |
| [Medication, the overdue dose logged by mistake and deleted](screens/medication-dose-taken-back/README.md) | `/kids/{kid}/medication` | 4 | 2 | 4 | 0 | 0 |
| [Home, a dose overdue](screens/home-overdue/README.md) | `/kids/{kid}` | 5 | 1 | 4 | 4 | 1 |
| [Medication, the same dose overdue](screens/medication-overdue/README.md) | `/kids/{kid}/medication` | 5 | 1 | 4 | 1 | 0 |
| [Add a milestone, blank](screens/milestones-err-blank/README.md) | `/kids/{kid}/milestones/new` | 5 | 0 | 0 | 3 | 0 |
| [Mark as reached, date in the future](screens/milestones-err-date/README.md) | `/kids/{kid}/milestones/new` | 5 | 0 | 0 | 3 | 0 |
| [Export PDF, start before birth](screens/export-err-range/README.md) | `/kids/{kid}/export` | 5 | 0 | 4 | 1 | 0 |
| [Edit details, name blank and born in the future](screens/kid-err-settings/README.md) | `/kids/{kid}/settings` | 6 | 1 | 0 | 4 | 0 |
| [The only guardian leaves](screens/access-err-last-guardian/README.md) | `/kids/{kid}/access` | 6 | 0 | 0 | 3 | 0 |
| [Save an entry someone else deleted](screens/entry-err-gone/README.md) | `/kids/{kid}/log/diapers/{id}` | 5 | 0 | 1 | 1 | 0 |
| [Change password, current one wrong](screens/account-err-password-wrong/README.md) | `/account` | 5 | 0 | 4 | 2 | 0 |
| [Change password, the two differ](screens/account-err-password-mismatch/README.md) | `/account` | 5 | 0 | 4 | 2 | 0 |
| [Change password, blank](screens/account-err-password-blank/README.md) | `/account` | 5 | 0 | 4 | 1 | 0 |
| [Your details, saved](screens/account-profile-saved/README.md) | `/account/profile` | 5 | 0 | 4 | 0 | 1 |
| [Notifications, blocked by the browser](screens/account-notifications-err-blocked/README.md) | `/account/notifications` | 5 | 0 | 4 | 1 | 0 |
| [Notifications, could not be turned on](screens/account-notifications-err-failed/README.md) | `/account/notifications` | 5 | 0 | 4 | 1 | 0 |
| [Notifications, ntfy on and New topic open](screens/account-notifications-ntfy-on/README.md) | `/account/notifications` | 5 | 0 | 4 | 1 | 1 |
| [Notifications, ntfy children saved](screens/account-notifications-saved/README.md) | `/account/notifications` | 5 | 0 | 4 | 1 | 1 |
| [Create parent, username taken](screens/admin-err-taken/README.md) | `/admin/parents` | 5 | 0 | 3 | 4 | 0 |
| [Disable the only guardian of a child](screens/admin-err-sole-guardian/README.md) | `/admin/parents` | 5 | 1 | 3 | 4 | 0 |
| [Reset link, refused](screens/reset-err-refused/README.md) | `/reset/{token}` | 5 | 0 | 0 | 3 | 0 |
| [Reset link, used already](screens/reset-err-used/README.md) | `/reset/{token}` | 5 | 0 | 0 | 1 | 0 |
| [Sign in, blank](screens/login-err-blank/README.md) | `/login` | 5 | 0 | 0 | 2 | 0 |
| [Sign in, too many attempts](screens/login-err-rate-limited/README.md) | `/login` | 5 | 0 | 0 | 3 | 0 |
| [Tap Timeline with no connection](screens/nav-err-offline/README.md) | `/timeline` | 5 | 0 | 0 | 0 | 0 |
| [Cancel a visit with no connection](screens/visits-err-offline/README.md) | `/kids/{kid}/visits/{id}` | 5 | 0 | 1 | 1 | 0 |
| [Open the app while the API is unreachable](screens/home-err-api-down/README.md) | `/` | 5 | 0 | 1 | 0 | 0 |
| [Tap Timeline while the API is unreachable](screens/timeline-err-api-down/README.md) | `/timeline` | 5 | 0 | 1 | 0 | 0 |
| [Open the app while the API answers 500](screens/home-err-api-500/README.md) | `/` | 5 | 0 | 1 | 0 | 0 |
| [Save a bottle while the API is unreachable](screens/log-err-api-down/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 1 | 2 | 1 |
| [Save a bottle on the page while the API is unreachable](screens/log-err-page-api-down/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 5 | 2 | 2 |
| [Open a log sheet while the API is unreachable](screens/log-err-sheet-api-down/README.md) | `/kids/{kid}/log/bottles` | 5 | 0 | 1 | 0 | 0 |
| [End a timer while the API is unreachable](screens/home-err-timer/README.md) | `/kids/{kid}` | 5 | 0 | 1 | 2 | 0 |
| [Log a dose while the API is unreachable](screens/medication-err-log-dose/README.md) | `/kids/{kid}/medication` | 5 | 0 | 1 | 1 | 0 |
| [Download the PDF while the API is unreachable](screens/export-err-server/README.md) | `/kids/{kid}/export/pdf` | 5 | 0 | 1 | 0 | 0 |
| [Give access while the API is unreachable](screens/access-err-server/README.md) | `/kids/{kid}/access` | 6 | 0 | 0 | 3 | 0 |
| [Tap Reached while the API is unreachable](screens/milestones-err-reached/README.md) | `/kids/{kid}/milestones` | 5 | 0 | 1 | 1 | 0 |
| [Dismiss a vaccine line while the API is unreachable](screens/vaccines-err-server/README.md) | `/kids/{kid}/vaccines` | 5 | 0 | 1 | 1 | 0 |
| [Save your details while the API is unreachable](screens/account-err-server/README.md) | `/account` | 5 | 0 | 1 | 1 | 0 |
| [Sign in while the API is unreachable](screens/login-err-server/README.md) | `/login` | 5 | 0 | 0 | 3 | 0 |
| [Open an invite link while the API is unreachable](screens/invite-err-server/README.md) | `/invite/{token}` | 5 | 0 | 0 | 2 | 0 |
