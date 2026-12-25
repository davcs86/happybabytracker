# Forms in sheets

Most forms in the app open in a sheet that slides up over the page you were on. This page explains how a sheet behaves and lists every form that uses one. The screenshots show fake data (for example Ivy, 1 year 1 month) and the frozen day 2026-11-24.

## Guide

### How does a form open?

1. Tap the link or button that starts the form, for example **Add measurement** on Growth.
2. A sheet opens from the bottom of the screen with the form's title, a **Close** button (the ×), the fields, **Save** and **Cancel**. The page you came from stays behind it, dimmed.
3. Fill in the fields and tap **Save**.

On a wide screen the sheet is centred and at most 480 pixels wide. If a form is taller than the screen, the sheet scrolls.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/sheets/01-growth-add-mobile.png" alt="Growth page for Ivy dimmed behind a sheet titled Add a measurement, with Date, Weight, Length or height, Head circumference and Note fields, then Save and Cancel" width="260"> | <img src="../screenshots/sheets/01-growth-add-desktop.png" alt="The same sheet on a desktop: the side navigation and the Growth page dimmed, and the Add a measurement sheet centred over them" width="460"> |

### What happens when I save?

If the save works, the sheet closes, the page behind it shows the change and a short message appears at the bottom of the screen for about six seconds, above the tab bar. For example "Measurement added".

| Phone |
|---|
| <img src="../screenshots/sheets/03-growth-saved-mobile.png" alt="Growth page for Ivy after a save: the weight as a point on the chart, the new measurement card with the note kept, and a dark message Measurement added above the tab bar" width="260"> |

If the save is refused, the sheet stays open. A box at the top says "Check the fields with a message.", the field that needs attention shows its own message in red, and everything you typed is still there. Fix the field and tap **Save** again.

| Phone |
|---|
| <img src="../screenshots/sheets/02-growth-refused-mobile.png" alt="The Add a measurement sheet with a box reading Check the fields with a message, the red text Enter at least one of weight, length or head circumference, and the Note field still holding the word kept" width="260"> |

### How do I close a sheet without saving?

Tap **Cancel** or **Close**, press Escape, tap the dimmed page outside the sheet, or use the browser's Back button. The sheet closes, nothing is saved and no message appears. Focus returns to the link you opened it from.

### Do the sheets that change a list leave it open?

The **Access** sheet does. Giving access, changing a role or removing a person updates the list inside the open sheet and shows a message ("Access added", "Role changed", "Access removed"). Close it when you are done.

| Phone |
|---|
| <img src="../screenshots/sheets/14-access-added-mobile.png" alt="The Access sheet over the Child profile after Give access: Ana, Guardian, You and Dan, Caregiver, with Make guardian and Remove access, the Add a person card below, and a message Access added with Undo" width="260"> |

### What does Add a child do?

**Add a child** (from the Switch child sheet, the Choose a child page or Home when you have no child yet) opens in a sheet. When you tap **Add child** the sheet closes and you land on the new child's Home, with the message "Child added".

| Phone |
|---|
| <img src="../screenshots/sheets/15-add-child-mobile.png" alt="Mia's Home dimmed behind a sheet titled Add a child, with Name, Birth date, Time zone, Sex, Born early, Growth chart source and Vaccination schedule, then Add child and Cancel" width="260"> |

### What if the sheet does not open?

Every sheet is also an ordinary page, so nothing depends on it. Without JavaScript, when you open the link in a new tab or with Ctrl or Cmd held, or when you reload while a sheet is open, you get the page instead, with the same form. The steps are the same. After a save on the page you land where the page sends you, with the same message at the bottom of the screen. **Edit details**, **Modules** and **Dismiss vaccine** say it at the top of the page instead. Without JavaScript there is no message at the bottom.

## Screens

| Form | Opened from | Page it is also at | Who can open it | Shots |
|---|---|---|---|---|
| Add a measurement, Edit measurement | Growth, a measurement's edit button | `/kids/[kid]/growth/new`, `/kids/[kid]/growth/[entry]` | guardian, caregiver | `sheets/01-growth-add`, `02-growth-refused`, `03-growth-saved`; `growth/08-edit-imperial` to `10-edit-delete-confirm`, `12-new-empty` to `15-new-filled` |
| Record a vaccination, Edit vaccination | Vaccines, a Record link, a "Given" link | `/kids/[kid]/vaccines/new`, `/kids/[kid]/vaccines/[administration]` | guardian, caregiver | `sheets/04-vaccine-record`; `vaccines/10-new-dose-empty` to `14-edit-delete-confirm`, `16-long-note-edit` |
| Dismiss vaccine | Vaccines, a card's Dismiss button | `/kids/[kid]/vaccines/dismiss` | guardian | none yet |
| Add a course, Edit course, Edit dose | Medication, a course's edit button, a dose | `/kids/[kid]/medication/new`, `/kids/[kid]/medication/[medication]`, `/kids/[kid]/medication/doses/[dose]` | guardian, caregiver | `sheets/05-course-add`, `06-course-edit`; `medication/06-dose-edit` to `15-new-course-every-hours` |
| Add a visit, Edit visit, After the visit | Medical visits, a visit's page (Edit visit, Record the visit) | `/kids/[kid]/visits/new`, `/kids/[kid]/visits/[visit]/edit`, `/kids/[kid]/visits/[visit]/outcome` | guardian, caregiver | `visits/09-add-sheet`, `10-edit-sheet`, `11-outcome-sheet`, `12-outcome-refused` |
| Log and edit a tracker entry, including a symptom | Home quick-log tiles, Timeline rows, a running timer's "set the end time" link | `/kids/[kid]/log/[tracker]`, `/kids/[kid]/log/[tracker]/[entry]` | guardian, caregiver | `sheets/07-bottle-log`, `08-symptom-log`; every `trackers/` shot except `25-sleep-new-empty` and `28-sleep-second-timer` (Log sleep, which no link opens, is only a page) |
| Mark as reached, Add a milestone, Edit milestone | Milestones | `/kids/[kid]/milestones/new`, `/kids/[kid]/milestones/[entry]` | guardian, caregiver | `sheets/09-milestone-mark`, `10-milestone-add`; `milestones/11-mark-with-date` to `17-edit-custom-delete-confirm` |
| Edit details | Child profile: Edit details and the settings rows | `/kids/[kid]/settings` | guardian | `sheets/11-edit-details` |
| Modules for a child | Child profile: Modules | `/kids/[kid]/modules` | guardian | `sheets/12-modules` |
| Access | Child profile: Manage access | `/kids/[kid]/access` | guardian | `sheets/13-access`, `14-access-added` |
| Add a child | Switch child sheet, Choose a child, Home with no child | `/kids/new` | guardian | `sheets/15-add-child` |

A caregiver gets the same "We can’t find that page" page as for an unknown child on the guardian pages, as before ([Error pages](Error-pages.md)).

The rules the sheets show:

- Title, **Close**, **Save** and **Cancel** are in every sheet. The sheet's name is the title of the page it also is (for example "Add a measurement").
- A refused save shows "Check the fields with a message." and a message at every field that has a fault, keeps the values, and puts you in the first of those fields.
- A save that did not work keeps the sheet or the page and what you typed. The message says "Couldn’t save." and why: no connection, or something went wrong on the server. If your session has ended, it says "You’ve been signed out, so this wasn’t saved. Sign in, then save again." with a **Sign in** link, which opens in a new tab; sign in there and press Save again. If somebody else has signed in on the device, nothing is sent, and it says "Someone else is signed in on this device." with a **Reload** button. If no answer came, it says "No answer. We can’t tell whether it worked. Check before you try again.", because the entry may have been stored: close the sheet and the list shows it if it was. Or press Save again: an entry that was stored is not added a second time, and neither is what **After the visit** recorded. If you changed something in between, it says "This was already saved, with the values from before your change. You can change it in the list."
- While a save is on its way a second tap on its button sends nothing. On a page that keeps its place (a dose, a timer, a role), the button stays busy until the list shows the change, and the list moves a second after the tap at the earliest, so a double tap never meets the next row.
- Deleting asks first: the button opens a second step in the sheet, with the red confirm button and **Cancel**.
- Saving a record that another person has deleted closes the sheet, reloads the list and says: "Someone deleted this entry, so it can’t be saved. It’s been removed from your list." If the child or the access is gone too, the page "We can’t find that page" opens.
- A save that works shows one of these messages for a few seconds: Measurement added, saved or deleted; Vaccination recorded, saved or deleted; Dismissed; Course added, saved or deleted; Dose saved or deleted; Visit added, saved, recorded, cancelled, restored or deleted; Entry saved or deleted, and for a new entry what was logged, for example "Bottle logged · 120 ml"; Milestone saved or removed; Details saved; Modules saved; Access added; Role changed; Access removed; Child added; Child deleted; You left.
- Not every message is captured: the screenshots show Measurement added, Access added and the refused save.
- The Edit details sheet carries the delete-all-data section at its foot, as the page does. Deleting a child from the sheet has not been captured in a screenshot.
- The **Modules** entry in More and in the side navigation, and **Child profile**, open their pages, not sheets.

Deleting a tracker entry, removing a milestone, dismissing a vaccine and changing or removing an access offer **Undo** in the message. Without JavaScript the page that the save leads to shows the message once as a line at its top; loading it again does not repeat it.

The full list of captures is in the [screenshot catalogue](../screenshots/README.md).

Back to the [wiki home](Home.md).
