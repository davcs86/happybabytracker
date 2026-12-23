The app is usable with one thumb, holds up in light and dark, and no page scrolls sideways at any width measured. It is weak at the moments when something is missed, refused, fails or is tapped twice.

**What matters most**

1. After the session has ended, a save that was lost is announced as "Entry added". When only the answer is lost, a stored entry is told as not saved (HB-84, HB-85).
2. The Medication page does not show a missed dose, and a dose that is taken back leaves nothing due (HB-01, HB-59).
3. A refusal is out of sight, in long sheets and for the admin's Disable. So are a failed save and a new reset link (HB-02, HB-03, HB-82).
4. Nothing confirms a logged dose, so a second one follows. A second tap on Save stores a feed twice (HB-58, HB-60).
5. One failed tap on a page, such as End sleep, replaces the page. With the server down every page is bare text (HB-04, HB-57).
6. The one overdue vaccine sits 2,083 px down on a phone, under the ones already given (HB-06).
7. The growth chart has no axis title, and its key gives the child the median line (HB-07, HB-08).

**Order of work**

HB-59 comes before HB-58, because Undo needs it. HB-60, HB-84, HB-85, HB-86, the handler of HB-04 and the toast of HB-28 wait for the kit release with KIT-38, KIT-61, KIT-66 and KIT-67, and for the upgrade here. HB-33 comes after HB-85. Everything else that is open can start now, except the kit's own findings, which come with the upgrade.

**Keep**

- A failed save in a sheet keeps every value.
- Toasts are clear of the tab bar, and Undo is answered in its own words.
- The visit conflict message, the used-link page and the two steps to delete a child.
- The order of Home, the age-based tiles and the two columns at 1280 px.

**Questions for the owner**

The design is a contract, so what goes beyond it waits for a yes. Each line says what happens without an answer. Where the design contradicts itself, that is what the app does today.

1. Missed dose: may the Medication page keep it after Home has dropped it, until a dose is logged or the next one is due? Recommended: yes. Without an answer it goes when Home's line goes, 60 minutes after the due time by default. (HB-01)
2. Vaccines: may open doses come first, given ones fold into "6 given", and the group's header name the open dose? Recommended: yes. Without an answer: one card for each group, dose and state, in the order of the baseline. (HB-06)
3. Growth: may the key show the child as the chart draws it, and may the vertical axis get a title? Recommended: yes to both, since the baseline's key is wrong. Without an answer the key stays wrong and only the horizontal axis gets its title. (HB-08, HB-07)
4. Timeline: may the filter fold on a phone, and may its chips start unpressed? Recommended: yes to both. Without an answer the filter stays open. On the chips PATTERNS P4 and the baseline contradict each other, so they stay ticked, as today. (HB-10, HB-66)
5. Names: one name for Sickness or Symptom, Vaccination or Vaccines, Trackers or Modules, and for the product? Recommended: Symptoms, Vaccines, Modules, "Happy baby". Without an answer the first three stay as today, Feeding becomes "Solids" again as in the prototype, and the product is "Happy baby", the prototype's name, wherever this app writes it. (HB-22, HB-46)
6. Icons: may Medication get the pill icon, so that it differs from Sickness? Recommended: yes. Without an answer both keep the one icon. (HB-23)
7. Dates: may one form with "Today", "Yesterday" and "Tomorrow" replace the six, and may Latest say "Yesterday 19:10"? Recommended: yes. Without an answer only Vaccines changes, to the short dates of its page spec, and Latest shows the time alone. (HB-20, HB-61)
8. Access: may a guardian leave a child? DESIGN 8.6 says that only a caregiver can; the app and its wiki offer it to guardians. Recommended: yes, when another guardian is active, and change 8.6. Without an answer guardians keep Leave, as today, except the only active one. (HB-26)
9. Visits: may Cancel visit go away once a visit has notes or records? Recommended: yes, the server always refuses it there. Without an answer the button stays and is refused. (HB-37)
10. One look: may Medication and Visits take the headings and the empty state of the other pages, and every Delete the red outlined button? Recommended: yes. Without an answer each page keeps the look of its own baseline. (HB-34, HB-24)
11. Reminders: may turning ntfy on tick every child, and may the card say when none is ticked? Recommended: yes to both. Without an answer no child is ticked and the card says nothing. (HB-62)
12. Milestones off: hide the lists, or keep them? DESIGN 8.5 and the baseline contradict each other. Recommended: hide, as Medication does. Without an answer the lists stay, as today. (HB-67)
13. Shared parts: may this app's design take the kit's changes? Recommended: yes. The marks of the current page and the current tab come with the kit's upgrade, with or without an answer (HB-70, HB-15). The group labels, one place for the button beside a title, and "Repeat the password" in place of "Confirm password" are in this app's own pages. Without an answer those stay as drawn. (HB-74, HB-72, HB-75)
14. Words for a lost save: may DESIGN 8.2 take these three sentences? Recommended: yes, best before HB-84 and HB-85 are built. (HB-84, HB-85, HB-28, HB-33)
    - Signed out: "You've been signed out, so this wasn't saved. Sign in, then save again."
    - Somebody else is signed in: "Someone else is signed in on this device." with the button Reload.
    - No answer: "No answer. We can't tell whether it worked. Check before you try again."

    Without an answer the app uses approved words only, and behaves the same. Signed out: "Couldn't save." with the link Sign in. Somebody else: "Couldn't save.", without a reason. No answer: "The app can’t reach its server right now", which does not say whether the entry was saved.
15. Doubles after a lost answer: may the methods that add an entry take a request key, medicine doses first? Recommended: yes, as work of its own. The kit only passes the key on. The app has to store it with each entry, with a hash of what was sent, a migration with a unique index in 14 tables, and the lookup. No request of the contract changes, but there is one new sentence, for a second save with changed values: "This was already saved, with the values from before your change. You can change it in the list." The kit's `replay` is less work and keeps every answer for 90 days. Without an answer neither is built, and a second Save after a lost answer can store the entry twice. (HB-60, HB-85)

**Not covered:** expired links (they need time to pass; used and unknown links were captured), single sign-on refusals and Web Push that really fails (no provider here; blocked and failed were made in the browser), and the caps on children and entries. An ended session was made by dropping the cookie, and a lost answer in the browser. The API's time limit was only read in the code. The app has no offline page, so that view is the browser's. No real phone, Safari or screen reader was used.
