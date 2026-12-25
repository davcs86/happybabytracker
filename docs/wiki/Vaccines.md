# Vaccines

The Vaccines page shows a child's vaccination schedule as visits (for example "1-year vaccines"), says what is due, overdue, upcoming or already done, and keeps the record of every dose given. A schedule is only a list of what is usually offered and when: the page does not tell you what a child should have. All screenshots show fake data (for example Ivy, 1 year 1 month) on a frozen day, 24 November 2026; the schedules are the real ones the app ships. The full list of captured screens is in the [screenshot catalogue](../screenshots/README.md).

The Record a vaccination and Edit vaccination forms open in a sheet over the Vaccines page: the form's title, a **Close** button (the ×), the fields, **Save** and **Cancel**. Saving closes the sheet, the page underneath shows the change and a short message appears ([Forms in sheets](Forms-in-sheets.md)). Every form screenshot below is the open sheet. Without JavaScript, in a new tab or when you open the address directly, the same form is a page with the same steps; after a save there you land where the steps say.

## Guide

### How do I choose a schedule?

A child has no schedule until a guardian picks one. Until then the page says "No vaccination schedule chosen yet." and "A schedule is only a list of what is usually offered and when. You can switch later; recorded doses always stay."

- A **guardian** sees a **Choose a schedule** button. It opens the child's settings, where the **Vaccination schedule** list is.
- A **caregiver** sees the sentence "Ask a guardian to choose one." and no button.

Doses you recorded stay listed under **Other recorded vaccinations** while there is no schedule. If a stored schedule is one the app no longer offers, the page treats it as no schedule (shot `07-retired-schedule`) and the recorded doses are still there.

| Guardian | Caregiver |
|---|---|
| <img src="../screenshots/vaccines/01-no-schedule-guardian-mobile.png" alt="Vaccines for Mia as a guardian: the card No vaccination schedule chosen yet with a Choose a schedule button, and Other recorded vaccinations: None" width="260"> | <img src="../screenshots/vaccines/08-no-schedule-caregiver-mobile.png" alt="Vaccines for Leo as a caregiver: the same card with the sentence Ask a guardian to choose one instead of a button" width="260"> |

### How do I read the schedule?

Under the title the page says "Ages here count from birth, not corrected age" and names the schedule used: its authority, its edition and the day it was taken over ("retrieved 22 Nov 2026").

The visits are grouped in three places:

1. **Due and overdue**: visits with a vaccine to do now.
2. **Coming up**: later visits. The first one is open, the others are folded.
3. **Completed (N)**: visits whose vaccines are all given, dismissed or available. They are folded.

Each visit is a card you open and close by tapping its title, which also names the doses that are still open ("Rotavirus · dose 1"). Inside, the open doses come first; the given ones wait under them in one row, "6 given", that you tap to open. A visit with nothing open lists all of them. One injection is one card: its name and dose ("6-in-1 · dose 2"), the vaccines it holds, a status and a sentence. If some of its vaccines are given and some are not, it is two cards, and each names its own vaccines. The sentence is:

- "Usual window 24 Oct – 24 Jan 2027" for a routine vaccine.
- "May not be needed, depending on the product. Usual window ..." for one that may not be needed.
- "Available from ..." for an optional one.
- "Given 24 Dec 2025" for a given one ("Given today" or "Given yesterday" for a new one). It links to the dose, so you can edit it.
- "Dismissed: not needed" or "Dismissed: given, date unknown" for a dismissed one.

Some cards have a **Note** you can open. It is the schedule's own note for that vaccine.

Every status has a word and an icon, and a border shape, so colour is never the only signal:

| Status | Icon | Border | Meaning |
|---|---|---|---|
| Due | circle | solid | The window has opened. |
| Overdue | clock | dashed | The window has passed. |
| Upcoming | calendar | none | The window opens later. |
| Given | check | none | A dose is recorded for it. |
| Dismissed | minus | none | A guardian dismissed it. |
| Available | plus | dotted | Optional: offered, not required by the schedule. |

On a wide screen the visits are on the left, and the notes about the schedule, the optional lines and your records are on the right.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/vaccines/02-us-schedule-mobile.png" alt="Vaccines for Ivy, 1 year 1 month, on the United States schedule: Due and overdue starting with Birth vaccines, 1-month vaccines and 2-month vaccines, all open and marked Overdue, each open dose a card with its usual window and a Dismiss button, and under each visit a Record button" width="260"> | <img src="../screenshots/vaccines/02-us-schedule-desktop.png" alt="The same page on a wide screen: the visit cards on the left; the schedule notes, Also available, Every season, Other recorded vaccinations and the Dismiss older vaccines form on the right" width="460"> |

Below the visits you find:

- **About this schedule**: the licence and the attribution.
- **What is not included**: what the schedule leaves out (shot `03-us-schedule-about-open`).
- **Also available**: optional lines with the window ("Available from 24 Jun").
- **Every season**: vaccines taken every season, such as influenza, with "None recorded yet" or a "Given ..." link per dose.
- **Other recorded vaccinations**: doses that are not part of a schedule line, each with its product. A very long product name wraps (shot `15-long-product-on-page`).

Another schedule gives another list for the same child and doses (shot `06-uk-schedule`, for example "1-year vaccines" and "3-year 4-month vaccines").

### How do I record a vaccination?

1. On **Vaccines**, tap **Record a vaccination**. Or open a visit and tap **Record 1-year vaccines**: the sheet then has that name and lists that visit's open vaccines, the due and overdue ones ticked. RSV is listed but not ticked, since it depends on what the mother was given. A dose that waits for an earlier one is listed as the earlier dose, not ticked. A combined shot is not ticked either when one of its vaccines waits for an earlier dose. A visit under **Coming up** has no such button.
2. Check **Date given**. It starts as today and cannot be in the future or before the birth date.
3. Tick every vaccine given. The sheet has one row for each injection that is open now ("6-in-1 · dose 2", with its visit and its vaccines). A dose is counted to the first open one of its kind, so a later dose is listed once the earlier one is recorded or dismissed. (Only an old date can count for a dose dismissed as "Given, date unknown", see [below](#how-do-i-dismiss-a-vaccine-i-do-not-need).) **Product shortcut** ticks the vaccines a product covers for you, for example a 6-in-1; without JavaScript, tick them yourself. For a vaccine that is not listed, tap **Open “Other vaccines” on the full form**: the page there has the open ones first and then the whole list. A child with no schedule gets the whole list in the sheet.
4. Optionally fill **Lot number**, **Product name** and **Note**. If you tick **Other (product name required)**, the product name is needed.
5. Tap **Save**. The sheet closes, the vaccines you ticked now read "Given" and the message "Vaccination recorded" appears. Without JavaScript you land back on the Vaccines page.

Vaccines given at a medical visit can also be recorded from the visit, with **Record the visit** ([Medical visits](Medical-visits.md)); their edit sheet then has a **Recorded at a visit** link that opens it.

A caregiver can record a dose.

| Phone, the sheet |
|---|
| <img src="../screenshots/sheets/04-vaccine-record-mobile.png" alt="Vaccines page for Ivy dimmed behind a sheet titled Record a vaccination: Date given, Product shortcut, one row with a checkbox per open dose, Lot number, Product name and Note, then Save and Cancel" width="260"> |

| Phone | Desktop |
|---|---|
| <img src="../screenshots/vaccines/10-new-dose-empty-mobile.png" alt="The Record a vaccination sheet over Ivy's dimmed Vaccines page: Date given 11/24/2026, a Product shortcut list, eleven unticked rows from Hepatitis B · dose 1 to Varicella · dose 1, the link Open “Other vaccines” on the full form, boxes for Lot number, Product name and Note, then Save and Cancel" width="260"> | <img src="../screenshots/vaccines/12-new-dose-from-record-link-desktop.png" alt="The sheet Record 2-month vaccines opened from that visit's button on a wide screen, centred over the dimmed Vaccines page: only the four open doses of the visit, DTaP, IPV, PCV and Rotavirus, all ticked" width="460"> |

If something is wrong, the sheet stays open, a box at the top says "Check the fields with a message." and the field says what to fix. What you typed stays. The messages are:

- "Enter a date that is not in the future and not before the birth date".
- "Choose at least one vaccine from the list".
- "Enter a lot number of up to 40 characters".
- "Enter a product name of up to 80 characters; Other needs one".
- "The note is too long" (the limit is 500 characters).
- "This child has the maximum number of recorded vaccinations".
- "Some of these vaccines were recorded or dismissed after you opened this form, so this wasn’t saved. Open it again to see what’s still open." This appears when one of the listed vaccines was recorded or dismissed meanwhile, for example on the other parent's phone. Nothing is saved, so no dose is stored twice. The page behind the sheet shows the change; close the sheet and open it again.
- "This vaccine is already recorded for this date, so this wasn’t saved." With more than one vaccine ticked: "One of these vaccines is already recorded for this date, so this wasn’t saved." Nothing is saved and what you typed stays. If dose 2 was given a few days early and still shows as due, do not record it again: see [below](#how-do-i-dismiss-a-vaccine-i-do-not-need).

| Phone |
|---|
| <img src="../screenshots/vaccines/11-new-dose-errors-mobile.png" alt="The Record a vaccination sheet after Save with no date and nothing ticked: a box Check the fields with a message, under Date given the red text Enter a date that is not in the future and not before the birth date, and above the rows Choose at least one vaccine from the list" width="260"> |

### How do I edit or delete a vaccination?

1. Tap the "Given ..." link of a card, a link under **Every season** or **Other recorded vaccinations**. The **Edit vaccination** sheet opens over the page and shows the date, the ticked vaccines, the lot, the product and the note as saved (shot `13-edit-administration`).
2. Change what you need and tap **Save**. The sheet closes and the message "Vaccination saved" appears. Emptying the lot number, product name or note clears it. A date on which another record has one of these vaccines already is refused with the message from [above](#how-do-i-record-a-vaccination), and what you typed stays.
3. To remove the record, tap **Delete this vaccination**. A box opens that says "This removes the dose for everyone with access to Ivy." Tap **Yes, delete this vaccination** to confirm.

| Phone |
|---|
| <img src="../screenshots/vaccines/14-edit-delete-confirm-mobile.png" alt="The Edit vaccination sheet for Ivy with Delete this vaccination opened under Save and Cancel: the sentence This removes the dose for everyone with access to Ivy., a red outlined button Yes, delete this vaccination and Cancel" width="260"> |

A long note or product name stays inside its single-line box and does not widen the sheet (shot `16-long-note-edit`).

### How do I dismiss a vaccine I do not need?

Only a guardian sees these controls. Every open card (due, overdue, upcoming or available) has a **Dismiss** button.

1. Tap **Dismiss**. The **Dismiss vaccine** sheet opens and names the vaccines of the card.
2. Choose **Not needed** or **Given, date unknown**.
3. Tap **Dismiss**. The sheet closes, the message "Dismissed" with **Undo** appears, and the card shows the badge "Dismissed" and "Dismissed: not needed" (or the other reason), with an **Undo** button of its own.
4. To bring it back, tap **Undo**. Every vaccine of the card comes back with it.

When the last open card of a visit is dismissed, the visit moves under **Completed**. **Undo** moves it back.

The two reasons differ when you record a dose with an old date later (owner, 2026-12-25). After **Given, date unknown** for dose 1, a dose dated before dose 2 was due counts as dose 1, and dose 2 stays due. So a dose 2 that was given a few days early counts as dose 1 as well, and dose 2 stays due. Then dismiss dose 2 as **Given, date unknown**, too: it is no longer due, and dose 3 stays. After **Not needed** for dose 1, the dose counts as dose 2.

| Phone |
|---|
| <img src="../screenshots/vaccines/04-line-dismissed-mobile.png" alt="Vaccines for Ivy after the one open birth vaccine was dismissed: Birth vaccines now stands under Completed (1), opened, with RSV · dose 1 Available and Hepatitis B · dose 1 with the badge Dismissed, the text Dismissed: not needed and an Undo button; a message Dismissed with Undo at the bottom" width="260"> |

### How do I dismiss many old vaccines at once?

At the bottom of the page (right column on a wide screen), **Dismiss older vaccines** says "Dismisses every open vaccine that was due before the date you pick. Doses you have recorded are never touched."

1. Pick a date in **Due before**.
2. Choose a **Reason**.
3. Tap **Dismiss older vaccines**. The page says how many cards it dismissed, for example "Dismissed 1 vaccine" or "Dismissed 12 vaccines" (shot `05-dismiss-before-result`).

Without a date, or with one in the future, the field says "Enter a date that is not in the future and not before the birth date". Open **Completed** to find them and undo any of them.

| Phone |
|---|
| <img src="../screenshots/vaccines/17-completed-open-mobile.png" alt="Vaccines after Dismiss older vaccines, with every visit under Completed (6) opened: each dismissed dose has the badge Dismissed, the text Dismissed: not needed, an Undo button and its Note; a message Dismissed 20 vaccines at the bottom" width="260"> |

### What does a caregiver see?

A caregiver sees the same schedule and can record doses. There is no **Dismiss**, **Undo** or **Dismiss older vaccines**.

| Phone |
|---|
| <img src="../screenshots/vaccines/09-caregiver-on-schedule-mobile.png" alt="Vaccines for Leo as a caregiver on the United Kingdom schedule: Overdue and Upcoming visit cards with Record buttons but without Dismiss buttons, and no Dismiss older vaccines form" width="260"> |

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Vaccines | `/kids/[kid]/vaccines` | Guardian, caregiver. Admin: sent to `/admin/parents`. Signed out: sent to the sign-in page. No grant: the 404 page, identical to an unknown child | `01-no-schedule-guardian`, `02-us-schedule`, `03-us-schedule-about-open`, `04-line-dismissed`, `05-dismiss-before-result`, `06-uk-schedule`, `07-retired-schedule`, `08-no-schedule-caregiver`, `09-caregiver-on-schedule`, `15-long-product-on-page`, `17-completed-open` |
| Record a vaccination (sheet over Vaccines; a page without JavaScript) | `/kids/[kid]/vaccines/new` (optional `?visit=12m` from a visit's Record button) | Guardian, caregiver | `10-new-dose-empty`, `11-new-dose-errors`, `12-new-dose-from-record-link` |
| Edit vaccination (sheet over Vaccines; a page without JavaScript) | `/kids/[kid]/vaccines/[administration]` | Guardian, caregiver. No grant, an unknown dose and another child's dose are the same 404 page | `13-edit-administration`, `14-edit-delete-confirm`, `16-long-note-edit` |

### Rules the screens show

- **Schedule**: chosen per child by a guardian in the child's settings. A stored schedule the app no longer ships counts as no schedule. Changing the schedule never deletes recorded doses.
- **Age**: counted from birth, never corrected for early birth ("from birth, not corrected age").
- **Statuses**: Given, Due, Upcoming, Overdue, Dismissed, Available, each with a word, an icon and a border shape.
- **Visit placement**: a visit with a vaccine that is due, overdue or upcoming sits under Due and overdue or Coming up. A visit whose status is Given, Dismissed or Available sits under Completed (folded).
- **Dates**: the child's calendar, written as everywhere in the app ("24 Oct", with the year when it is another year).
- **Dismissing**: guardian only. Reasons "Not needed" and "Given, date unknown". A caregiver's posted dismissal is refused with "Only a guardian can dismiss vaccines". Each dismissal can be undone on its own, including those made by Dismiss older vaccines.
- **Dismiss older vaccines messages**: "Enter a date that is not in the future and not before the birth date", "Choose a reason from the list".
- **Recording limits**: lot up to 40 characters, product up to 80 characters, note up to 500 characters; the date between the birth date and today; at least one vaccine; "Other" needs a product name.
- **Delete**: two steps, with "This removes the dose for everyone with access to {child}."
- **Vaccines module switched off**: the page, the form and the edit page still open when addressed directly; the Vaccines link is hidden from the child's home and navigation (end-to-end test "stays reachable with the module off").
- **Without JavaScript**: each visit is a disclosure, Dismiss and Undo are form posts that land on the Vaccines page with "Dismissed" or "Dismissal undone" at its top, and the product shortcut does nothing (tick the vaccines by hand).

Back to the [wiki home](Home.md).
