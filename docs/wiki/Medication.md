# Medication

Medication keeps a list of **courses** (a medicine, its dose and when it is given) and a log of the **doses** given. Every example below uses fake data: Mia, 4 months, and her courses Calpol, Amoxil and Vitamin D.

The Add a course, Edit course and Edit dose forms open in a sheet over the Medication page: the form's title, a **Close** button (the ×), the fields, **Save** and **Cancel**. Saving closes the sheet, the courses and doses underneath show the change and a short message appears ([Forms in sheets](Forms-in-sheets.md)). Every form screenshot below is the open sheet. Without JavaScript, in a new tab or when you open the address directly, the same form is a page with the same steps; after a save there you land where the steps say.

## Guide

### How do I open the Medication page?

- On a phone: open **More** in the bottom bar, then **Medication**.
- On a desktop: choose **Medication** in the left menu.

Medication does not appear in either menu while the module is switched off for the child (see [the module is off](#what-do-i-see-if-medication-is-switched-off)). A guardian and a caregiver both see the page and can use everything on it.

The page shows the line "Times are in" followed by the child's time zone (every time on these pages is on the child's clock, not yours), the **Courses** and the **Recent doses**.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/medication/02-courses-mobile.png" alt="Medication page for Mia on a phone: three course cards (Vitamin D, Calpol, Amoxil), each with a pencil button, the last logged dose, an Amount field, Log dose now and Show doses, then Ended and inactive courses (2) and the list of recent doses" width="260"> | <img src="../screenshots/medication/02-courses-desktop.png" alt="Medication page for Mia on a desktop: the three course cards on the left, the Recent doses list on the right" width="460"> |

On the phone the courses come first and the recent doses below. On the desktop they sit side by side.

### How do I read a course?

Each course card shows:

- the name and the dose, for example "Calpol" and "2.5 ml";
- the schedule: "As needed", the times such as "08:00, 20:00", or "Every 8 hours from 06:00";
- "Last dose logged at 08:10", or "Last dose logged yesterday 20:05" for an earlier day, or "No dose logged yet";
- "10:06 · overdue" with the badge "Overdue" for a missed dose, until a dose is logged or the next one is due, so also after Home's Due list has dropped it. That course's card comes first;
- "Next due 20:00" for a course that has a schedule. An "As needed" course never shows a next due.

A time that is not today names its day first, for example "Yesterday 20:05" or "19 Nov, 09:00", so a time is never read as today's. A dose that is due in the night to come, before 05:00, says "Next due tonight 00:00"; from 05:00 on it says "Next due tomorrow 05:00". Between 00:00 and 05:00 "tonight" is not used: at 03:46 a dose for 04:00 of the next day says "Next due tomorrow 04:00". Home's Due list writes "Tonight 00:00" too.

### Which time does a dose count for?

Each dose counts for one due time. That time is then on neither Home nor this page any more, and no reminder comes for it. With 08:00, 14:00 and 22:00:

- **On time or late**: a dose at 08:20 or 10:00 is the 08:00 one.
- **Early, with the time before given**: it counts for the nearer time. With 08:00 given, a dose at 11:30 is an early 14:00 one.
- **With the time before missed**: it is the late one until the next time is nearly due. With 08:00 missed, a dose at 11:30 is the late 08:00 one and 14:00 stays due; a dose after 12:30, in the last quarter of the time between, is an early 14:00 one.
- **Logged twice**: when both of you log the same dose, the second entry counts for no time of its own. The app takes every dose less than 30 minutes after another as the same one, unless the course has two times an hour or less apart. If one of the entries is at most 30 minutes before the next time, that time is not asked for either, as long as the first entry is nearer to it than to the time before.
- **Pressed again after "No answer"**: for half an hour, and while the page stays open, **Log dose now** in the same card is the same dose, and the app logs it once.

Once a dose was given after a missed time, that time is not asked for any more. Nothing says that it was given. When you move or delete a dose, or give the course other times, the app works out again from the doses which of the times ahead is asked for next. With 20:00 alone, a dose at 09:00 is an early 20:00 one; add 08:00 to the course, and it is the 08:00 one and 20:00 is due again.

### How do I add a course?

1. On the Medication page choose **Add a course**.
2. Type a **Name** and a **Dose**. Each can be up to 80 characters.
3. Under **Schedule** pick one of three ways to give it:
   - **As needed** (the default): no times, no next due.
   - **At fixed times**: twelve time fields appear (Time 1 to Time 12). Fill the ones you want; each time of day can be used once.
   - **Every few hours**: an **Hours between doses** field appears. Enter a whole number from 1 to 168. The hours are counted from **Start**.
4. Optional: **Start** (leave it blank to start now), **Last day (optional)**, **Active** (ticked by default) and a **Note**.
5. Choose **Save**. The sheet closes, the course is on the page and the message "Course added" appears. Without JavaScript you land back on the Medication page.

| Phone, the sheet |
|---|
| <img src="../screenshots/sheets/05-course-add-mobile.png" alt="Medication page dimmed behind a sheet titled Add a course, with Name, Dose and the Schedule choices" width="260"> |

A course prescribed at a medical visit can also be added from the visit, with **Record the visit** ([Medical visits](Medical-visits.md)); its edit sheet then has a **Recorded at a visit** link that opens it.

Choosing another schedule kind keeps what you typed in the other kind, so you can switch back.

Shot `14-new-course-fixed-times` shows this with 08:00 AM, 02:00 PM and 08:00 PM filled in. The Name and Dose fields in it still show their messages from the earlier refused save: a message stays until the next save.

For every few hours, the form shows the field "Hours between doses" with the hint "A whole number from 1 to 168, counted from the start below" (shot `15-new-course-every-hours`).

A child can have at most 50 courses. Past that, Save is refused with "This child has the maximum number of medication courses" and what you typed is kept.

### What does a refused course look like?

The form does not save and keeps everything you typed; in a sheet, the sheet stays open. A box at the top says "Check the fields with a message.", and every field that failed has its message under it. For an empty form these are "Enter a name of up to 80 characters" under Name and "Enter a dose of up to 80 characters" under Dose.

| Phone |
|---|
| <img src="../screenshots/medication/13-new-course-errors-mobile.png" alt="The Add a course sheet on a phone over the dimmed Medication page after Save with nothing typed: a box Check the fields with a message, Enter a name of up to 80 characters under Name and Enter a dose of up to 80 characters under Dose" width="260"> |

The other messages are:

- Dose: "Enter a dose of up to 80 characters"
- Schedule: "Choose as needed, up to 12 different times of day, or a whole number of hours from 1 to 168"
- Times too close to each other: "Leave at least 30 minutes between two times."
- Start: "Enter a start that is not before the birth date"
- Last day: "Enter a last day that is a real date and not before the start"
- Note: up to 500 characters

### How do I log a dose now?

1. On the course card, optionally type an **Amount (optional)**, up to 80 characters.
2. Choose **Log dose now**.

The dose is recorded at the current time. The card then shows "Last dose logged at" with that time, and the dose appears first in **Recent doses**, with the amount if you typed one. The field is emptied for the next dose. A message says "Dose logged" with **Undo**, which takes the dose back and makes the next due what it was; without JavaScript it is a line at the top of the page. In the picture, Vitamin D was logged with "2 drops" at 10:30.

| Phone |
|---|
| <img src="../screenshots/medication/05-dose-logged-now-mobile.png" alt="Medication page on a phone after logging Vitamin D with 2 drops: the Vitamin D card says Last dose logged at 10:30, the first recent dose is Vitamin D, 10:30, 2 drops, and a message Dose logged with Undo is at the bottom" width="260"> |

If the amount is longer than 80 characters, the message "Enter an amount of up to 80 characters" appears on that course's card only and the other cards are untouched. A course that was deleted from another device gives "This course is no longer in the list" above the list. At 5000 logged doses for a child, the message is "This child has the maximum number of logged doses".

### How do I see the doses of one course?

Choose **Show doses** on its card. The page goes to the list below, which becomes "Doses of Calpol" (the course's name), with a **Show all doses** link above it. The button on that course's card stays filled while the list shows its doses only. Log dose now keeps the filter. Choose **Show all doses** to go back to **Recent doses**.

| Phone |
|---|
| <img src="../screenshots/medication/04-doses-filtered-by-course-mobile.png" alt="Medication page on a phone filtered to Calpol: the heading Doses of Calpol, a Show all doses link and two Calpol doses, 08:10 with the note Spat a little out and Yesterday 20:05 with 2.5 ml" width="260"> |

### Where are paused and ended courses?

Below the active courses, a collapsed row reads "Ended and inactive courses (2)", where the number is how many there are. Open it to see them. A course is listed there when it is not **Active**, or when its **Last day** is before today (the last day itself still counts as running). A course with an overdue dose is never listed there: one whose last dose was missed stays above, with "overdue", until a dose is logged, the time comes at which its next dose would have been due, or **Active** is unticked. These courses keep **Log dose now** and **Show doses** but show no "Next due".

Shot `03-ended-courses-open` shows it open with "Paused cream" (an inactive course) and "Old antibiotic" (an every-12-hours course).

### How do I change or delete a course?

1. On the course card choose the pencil button (named "Edit" followed by the course name).
2. Change the fields. The **Edit course** sheet opens with the stored values, and the Start hint reads "Leave blank to keep the current start".
3. Choose **Save** (the sheet closes and the message "Course saved" appears), or **Cancel** or **Close** to leave.

To delete it, choose **Delete this course**. This opens a second step that says "This removes the course for everyone with access to Mia." and, for example, "This also deletes the 2 doses logged for this course." Choose **Yes, delete this course** to confirm. The doses of the course go with it. To keep the history but stop the course, untick **Active** instead.

| Phone | Phone, delete opened |
|---|---|
| <img src="../screenshots/medication/09-course-edit-mobile.png" alt="The Edit course sheet for Calpol on a phone over the dimmed Medication page: Name Calpol, Dose 2.5 ml, At fixed times chosen with Time 1 08:00 AM and Time 2 08:00 PM, Start, Last day, Active ticked, the note With food, Save, Cancel and Delete this course" width="260"> | <img src="../screenshots/medication/10-course-delete-confirm-mobile.png" alt="The same Edit course sheet with Delete this course opened under Save and Cancel: the two sentences about removing the course and its 2 doses, the red outlined button Yes, delete this course and Cancel" width="260"> |

### How do I change or delete a dose?

1. In **Recent doses**, choose the dose.
2. In the **Edit dose** sheet, change **Given at**, **Amount** or **Note**, then choose **Save**. The sheet closes and the message "Dose saved" appears.
3. To delete it, choose **Delete this dose**, then **Yes, delete this dose** ("This removes the dose for everyone with access to Mia."). The dose is removed and the course's "Last dose" follows. If no other dose was logged for that time, the time is due again, on Home and for the reminders. Moving a dose to another time does the same for the time it leaves.

A refused edit keeps the sheet open with what you typed and shows the message under the field: "Enter an amount of up to 80 characters" for the amount.

| Phone |
|---|
| <img src="../screenshots/medication/07-dose-edit-error-mobile.png" alt="The Edit dose sheet on a phone over the dimmed Medication page: Given at 11/24/2026 08:10 AM, an Amount field holding a long run of the letter a with the red message Enter an amount of up to 80 characters, the note Spat a little out, Save, Cancel and Delete this dose" width="260"> |

### What do I see if Medication is switched off?

A guardian can switch Medication off for a child on [Children and access](Children-and-access.md#how-do-i-turn-a-module-on-or-off). The courses and doses are kept; nothing is deleted. The Medication page then shows a card instead of the courses:

- Heading: "Medication is switched off for Mia" (the child's name).
- "Courses and doses are kept. Nothing is deleted."
- A **guardian** also sees an **Open modules** button.
- A **caregiver** sees "A guardian can switch it on." and no button.

| Guardian (phone) | Guardian (desktop) | Caregiver (phone) |
|---|---|---|
| <img src="../screenshots/medication/16-module-off-guardian-mobile.png" alt="Medication page for Mia on a phone: a card headed Medication is switched off for Mia, the line Courses and doses are kept. Nothing is deleted. and an Open modules button" width="200"> | <img src="../screenshots/medication/16-module-off-guardian-desktop.png" alt="The same card on a desktop with the left menu; the menu has no Medication entry" width="340"> | <img src="../screenshots/medication/17-module-off-caregiver-long-name-mobile.png" alt="Medication page for Leo, caregiver, on a phone: the card Medication is switched off for Leo, the line Courses and doses are kept. Nothing is deleted. and the line A guardian can switch it on., with no button" width="200"> |

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Medication | `/kids/[kid]/medication` | guardian, caregiver | `01-no-courses`, `02-courses`, `03-ended-courses-open`, `04-doses-filtered-by-course`, `05-dose-logged-now`, `16-module-off-guardian`, `17-module-off-caregiver-long-name` |
| Add a course (sheet over Medication; a page without JavaScript) | `/kids/[kid]/medication/new` | guardian, caregiver | `12-new-course-empty`, `13-new-course-errors`, `14-new-course-fixed-times`, `15-new-course-every-hours` |
| Edit course (sheet over Medication; a page without JavaScript) | `/kids/[kid]/medication/[medication]` | guardian, caregiver | `09-course-edit`, `10-course-delete-confirm`, `11-course-edit-every` |
| Edit dose (sheet over Medication; a page without JavaScript) | `/kids/[kid]/medication/doses/[dose]` | guardian, caregiver | `06-dose-edit`, `07-dose-edit-error`, `08-dose-delete-confirm` |

Nobody else can open these pages: a parent with no grant on the child, an unknown child, and a course or dose that is not the child's all get the same 404 page (see [Error pages](Error-pages.md)). The admin never sees a child. All the shots are in the [screenshot catalogue](../screenshots/README.md#medication).

### Rules the screens show

- Name, dose and a dose's amount: 1 to 80 characters (the dose's amount is optional). Note: up to 500 characters.
- Schedule: as needed, 1 to 12 different times of day (HH:MM) at least 30 minutes apart, over midnight too, or every 1 to 168 whole hours counted from the start.
- Start must not be before the child's birth date. Last day must be a real date, not before the start, and is inclusive.
- Limits per child: 50 courses and 5000 doses.
- An edit sends only the fields that changed. A blank Start on edit keeps the stored start.
- Courses and doses are editable and deletable by a guardian and a caregiver alike. Deleting needs two steps (open the delete section, then the confirm button), and works without JavaScript.
- "Next due" is read from the schedule; the app shows the schedule and never suggests one.
- With the module off, the nav hides Medication; the page itself answers with the switched-off card, the Add a course button is not shown, and data is kept.
- Every time is on the child's clock (the line "Times are in Europe/Madrid" for Leo, "Times are in UTC" for Mia).

Back to the [wiki home](Home.md).
