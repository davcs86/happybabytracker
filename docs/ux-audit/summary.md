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
