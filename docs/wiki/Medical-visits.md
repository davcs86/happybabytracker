# Medical visits

Medical visits keeps a child's appointments: the ones coming up, with a calendar file for your phone, and the ones that happened, with what was said and what was measured, given or prescribed there. Every example below uses fake data: Mia, 4 months, on the frozen day 24 November 2026, with a well-child visit in three days, a dental visit, a cancelled specialist visit and two past visits.

With JavaScript, Add a visit, Edit visit and After the visit open in a sheet over the page you were on, and saving closes the sheet and shows a short message ([Forms in sheets](Forms-in-sheets.md)). The visit itself is a page, not a sheet: it is the visit's home, as the Medication page is for courses.

## Guide

### How do I open Medical visits?

- On a phone: open **More** in the bottom bar, then **Visits**.
- On a desktop: choose **Visits** in the left menu, under Medication.

Visits does not appear in either menu while the module is switched off for the child (see [the module is off](#what-do-i-see-if-medical-visits-is-switched-off)). A guardian and a caregiver both see the pages and can use everything on them.

The page is titled **Medical visits** and shows the line "Times are in" followed by the child's time zone: every date and time on these pages is on the child's clock, not yours.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/visits/02-list-mobile.png" alt="Medical visits for Mia on a phone: Add a visit at the top right, then Upcoming with a Well-child visit on 27 Nov at 09:15 with Dr Rivera, a Specialist visit on 3 Dec with a Cancelled badge and a Dental visit on 14 Dec, then Past with a Sick visit on 19 Nov and an Other visit on 12 Nov" width="260"> | <img src="../screenshots/visits/02-list-desktop.png" alt="The same list on a desktop, with Visits highlighted in the left menu" width="460"> |

### How do I read the list?

The list has two groups:

- **Upcoming**: the visits still to come, soonest first.
- **Past**: the visits that have happened, newest first.

Each row shows the kind of visit ("Well-child visit", "Sick visit", "Specialist visit", "Dental visit", "Emergency visit" or "Other visit"), the date and time, for example "27 Nov, 09:15" (a near one says "Tomorrow 09:15"), and the doctor or clinic when one was typed. A cancelled visit keeps its place in the list with a **Cancelled** badge. Tap a row to open the visit.

With no visit yet, the page says "No visits yet", what a visit holds, and has an **Add a visit** button (shot `01-no-visits`).

### How do I add a visit?

1. On Medical visits choose **Add a visit**.
2. Fill in:
   - **Date and time**: it starts at now. A visit can be from the child's birth date up to 731 days ahead.
   - **Length (minutes)**: 30 to begin with, from 5 to 720.
   - **Kind**: one of the six kinds above. You must choose one.
   - **Doctor or clinic (optional)**, up to 120 characters.
   - **Place (optional)**, up to 200 characters.
   - **Reason (optional)**, up to 500 characters.
3. Choose **Save**. The sheet closes, the visit is in the list and the message "Visit added" appears. Without JavaScript you land on the list.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/visits/09-add-sheet-mobile.png" alt="The Add a visit sheet over the list on a phone: Times are in UTC, Date and time 11/24/2026 10:30 AM, Length (minutes) 30, Kind with six choices from Well-child visit to Other visit, then Doctor or clinic (optional) and Place (optional)" width="260"> | <img src="../screenshots/visits/09-add-sheet-desktop.png" alt="The same sheet centred over the list on a desktop" width="460"> |

A refused save keeps what you typed, shows "Check the fields with a message." and puts the message under the field:

- "Enter a date and time from the birth date to 731 days from now"
- "Enter a length from 5 to 720 minutes"
- "Choose a kind"
- "Enter a doctor or clinic of up to 120 characters"
- "Enter a place of up to 200 characters"
- "Enter a reason of up to 500 characters"

A child can have at most 2,000 visits. Past that, Save is refused with "This child has the most visits the app keeps (2,000)."

### How do I find a US provider?

While you add or edit a visit you can look the doctor or clinic up in the US national provider registry (NPPES) instead of typing it. The registry lists only providers in the United States, so this helps only for a US doctor or clinic; anyone else, you type yourself.

The panel appears only while the server's provider search is switched on. When it is off, the Add a visit and Edit visit sheets are exactly as above: no panel and no hint, and you type **Doctor or clinic** and **Place** by hand.

1. In **Add a visit** or **Edit visit**, open **Find a US provider**, right above **Doctor or clinic (optional)**. It reads "Only US doctors and clinics are listed. Your search is sent to the US national provider registry (NPPES)."
2. Under **Search for** choose **A doctor** (the default) or **A clinic or practice**.
   - A doctor: **Last name**, and **First name (optional)**.
   - A clinic or practice: **Clinic or practice name**.
3. Choose the **State**, and if you like **City (optional)** and **ZIP code (optional)**, then choose **Search**.
4. Under **Choose a provider** pick one row (the name, then the specialty, the practice address and the phone), and choose **Use this provider**.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/visits/19-provider-results-mobile.png" alt="The Add a visit sheet on a phone scrolled to the open Find a US provider panel: State Washington, the Search button, then Choose a provider with AVERY QUILL, MD (Pediatrics · 12 PINE ST, SUITE 4, SEATTLE, WA 98101 · 206-555-0100) and BLAIR QUILLAN (Family Medicine · 300 CEDAR AVE, TACOMA, WA 98402), and Use this provider" width="260"> | <img src="../screenshots/visits/19-provider-results-desktop.png" alt="The same results in the sheet centred over the list on a desktop" width="460"> |

**Doctor or clinic** is filled with the name (with the credential, such as ", MD", when it fits), **Place** with the practice address, and the line "From the US provider registry, NPI ..." shows under the name. The panel closes. Nothing is saved until you choose **Save**, and both fields stay editable: if you change the name, the registry link (the NPI) is dropped when you save. The names and addresses are kept as the registry sends them, in capitals.

| Phone |
|---|
| <img src="../screenshots/visits/20-provider-picked-mobile.png" alt="The Add a visit sheet on a phone after a pick: Find a US provider closed, Doctor or clinic (optional) AVERY QUILL, MD with the line From the US provider registry, NPI 9000000015 under it" width="260"> |

What the search shows and refuses:

- Only providers who practise in the state you chose (and the city and ZIP code, when given) are listed, even if the registry has their mail address there. At most 20 are listed in the registry's order; when the registry sent its full 20 you see "There may be more. Add a first name, a city or a ZIP code to narrow the search."
- No match: "No US providers match. Check the spelling, or type the doctor or clinic yourself."
- A refused field keeps its message on the field, without the "Check the fields with a message." alert: "Enter a last name of 2 to 60 letters", "Enter a name of 2 to 60 letters", "Choose a state", "Enter a city of 2 to 60 letters", "Enter a 5-digit ZIP code", and "Choose a provider" when you choose **Use this provider** with no row picked. Names and cities are letters, spaces, hyphens, apostrophes and periods; a clinic name may also hold digits and "&". A `*` is refused.
- If the registry does not answer: "The provider search isn’t available right now. You can type the doctor or clinic yourself." Too many searches in a minute (20): "Too many searches, try again in a minute. You can type the doctor or clinic yourself." In both cases the visit still saves.
- A saved registry number that is not valid is refused on **Save**, on the **Doctor or clinic** field: "Search for the provider again, or type it yourself."

| Phone | Phone |
|---|---|
| <img src="../screenshots/visits/21-provider-refused-mobile.png" alt="The open panel on a phone after Search with no last name: the red message Enter a last name of 2 to 60 letters under Last name, State still Choose a state" width="260"> | <img src="../screenshots/visits/22-provider-unavailable-mobile.png" alt="The open panel on a phone after a search: under the Search button the alert The provider search isn’t available right now. You can type the doctor or clinic yourself." width="260"> |

Without JavaScript, **Search** and **Use this provider** post the whole visit form: the Add a visit (or Edit visit) page comes back with what you typed kept and the results in the open panel. Pressing Enter in a field saves the visit, so press **Search** yourself. With JavaScript, Enter in a panel field searches.

| Phone, without JavaScript |
|---|
| <img src="../screenshots/visits/24-provider-no-js-mobile.png" alt="The Add a visit page on a phone without JavaScript after Search: the visit fields, Find a US provider open with Last name Quill and State Washington, the two results and Use this provider, then Doctor or clinic, Place, Reason, Save and Cancel" width="260"> |

### How do I read a visit?

The visit's page shows the kind as its title with a badge (**Upcoming**, **Past** or **Cancelled**), then:

- the day, the time and the length, for example "27 Nov, 09:15 · 30 min";
- the doctor or clinic and the place, for example "Dr Rivera · Northside Clinic, room 4";
- "Reason:" and the reason;
- "Times are in UTC" (the child's zone).

Below are **Edit visit**, **Cancel visit** (or **Restore visit** on a cancelled visit) and, at the foot, **Delete visit**.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/visits/03-visit-upcoming-mobile.png" alt="A Well-child visit on a phone with an Upcoming badge: 27 Nov, 09:15 · 30 min, Dr Rivera · Northside Clinic, room 4, Reason: Six-month check, Times are in UTC, Edit visit and Cancel visit, Add to calendar with Without details chosen and With details, a Download .ics button, then Delete visit" width="260"> | <img src="../screenshots/visits/03-visit-upcoming-desktop.png" alt="The same upcoming visit on a desktop, the details across the top and the actions below" width="460"> |

### How do I put a visit in my phone's calendar?

On an upcoming or cancelled visit, **Add to calendar** offers two choices:

- **Without details** (chosen to begin with): "Shows only “Medical visit”". The calendar entry carries no name, doctor, place or reason, so a shared or synced calendar shows nothing private.
- **With details**: "Includes the child’s name, the doctor, the place and the reason".

Choose **Download .ics** and open the file with your calendar. The file names the visit, not the download, so after a change you can download it again for the same entry; a cancelled visit's file says the entry is cancelled. How a calendar app handles a second file for the same entry is up to the app. A past visit has no calendar choice.

### How do I change or cancel a visit?

- **Edit visit** opens the same fields as Add a visit, holding the stored values. Choose **Save**; the message is "Visit saved".
- **Cancel visit** marks the visit cancelled at once ("Visit cancelled"). It stays in the list with its badge, and **Restore visit** brings it back ("Visit restored"). Once a visit has notes or records from the visit, there is no **Cancel visit**.

| Phone |
|---|
| <img src="../screenshots/visits/06-visit-cancelled-mobile.png" alt="A Specialist visit on a phone with a Cancelled badge: 3 Dec, 11:00 · 30 min, Dr Okafor · Children's Hospital, outpatients, Reason: Hip scan, Edit visit and Restore visit, Add to calendar and Download .ics, then Delete visit" width="260"> |

A visit that has notes or records from the visit cannot be moved to a date that has not come yet: the save says "This visit has notes or records from the visit. Remove them first, or delete the visit." If the visit was changed after you opened it, the save shows "This visit was changed after you opened it. It’s shown now; your entries are kept."

### How do I record what happened at the visit?

Once a visit is past, its page has a **Record the visit** link. It opens **After the visit**:

1. **Notes from the visit**: what the doctor said, up to 4,000 characters.
2. Tick **Add a growth measurement** to show the Growth fields, with the visit's date filled in.
3. Tick **Add vaccines given** to show the vaccination fields. **Add another vaccine** adds a block, up to 10.
4. Tick **Add a medication** to show the course fields. **Add another medication** adds a block, up to 5.
5. Choose **Save**. The message is "Visit recorded".

A box is offered only when its module is on for the child. What you add is saved in Growth, Vaccines and Medication as if you had added it there, and each record remembers the visit.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/visits/11-outcome-sheet-mobile.png" alt="The After the visit sheet on a phone over an Other visit: the visit's kind and date, Times are in UTC, a Notes from the visit box and three unticked boxes, Add a growth measurement, Add vaccines given and Add a medication" width="260"> | <img src="../screenshots/visits/11-outcome-sheet-desktop.png" alt="The same sheet centred over the visit's page on a desktop" width="460"> |

If a field is refused, the sheet stays open with "Check the fields with a message." and the message names the block it belongs to, for example "Vaccine 2: Enter a lot number of up to 40 characters". Nothing is saved until every block is right. A vaccine that is already recorded for that date, on the Vaccines page or at an earlier save, is refused the same way: "Vaccine 1: This vaccine is already recorded for this date, so this wasn’t saved.", or with more than one vaccine ticked in the block, "Vaccine 1: One of these vaccines is already recorded for this date, so this wasn’t saved." Saving with no notes and nothing ticked is refused with "Write notes from the visit, or tick something to add". An upcoming visit refuses the form with "This visit hasn’t happened yet."

| Phone |
|---|
| <img src="../screenshots/visits/12-outcome-refused-mobile.png" alt="The After the visit sheet on a phone scrolled to the second vaccine block: Measles ticked, a Lot number of forty-one x characters and the red message Vaccine 2: Enter a lot number of up to 40 characters, then Add another vaccine, the Add a medication box, Save and Cancel" width="260"> |

Afterwards the visit's page shows **After the visit** with the notes and **Recorded at this visit** with one row per record (Growth and its date, Vaccines and its date, Medication and the course's name), each opening that record. The link is now **Add more from the visit**.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/visits/05-visit-past-outcome-mobile.png" alt="A Sick visit on a phone with a Past badge: After the visit with the note Ear infection on the left. Back if the fever lasts past Friday., Recorded at this visit with three rows, Growth 19 Nov, Vaccines 19 Nov and Medication Amoxicillin, then Edit visit, the link Add more from the visit and Delete visit; there is no Cancel visit" width="260"> | <img src="../screenshots/visits/05-visit-past-outcome-desktop.png" alt="The same visit on a desktop: the details and actions on the left, After the visit and Recorded at this visit on the right" width="460"> |

A record made at a visit says so on its own edit sheet in Growth, Vaccines or Medication: a **Recorded at a visit** link at the top opens the visit (shot `15-recorded-at-a-visit`).

### How do I delete a visit?

1. At the foot of the visit's page choose **Delete visit**. A confirm step opens under it.
2. If the visit recorded something, the step lists it first, for example "This visit recorded: 1 growth measurement, 1 vaccine, 1 medication, with its 1 logged dose", and a box **Also delete these records**, ticked. Untick it to keep them: the line "The records stay in Growth, Vaccines and Medication." appears. A visit with nothing recorded says only "This deletes the visit."
3. Choose **Yes, delete this visit**, or **Cancel** to close the step. The message is "Visit deleted" and you are back on the list.

| With records | Nothing recorded |
|---|---|
| <img src="../screenshots/visits/07-delete-confirm-linked-mobile.png" alt="The Sick visit on a phone with Delete visit opened: This visit recorded: 1 growth measurement, 1 vaccine, 1 medication, with its 1 logged dose, the ticked box Also delete these records, Yes, delete this visit and Cancel" width="260"> | <img src="../screenshots/visits/08-delete-confirm-plain-mobile.png" alt="An Other visit on a phone with Delete visit opened: This deletes the visit. then Yes, delete this visit and Cancel" width="260"> |

### Where else do visits appear?

- **Home**: an upcoming visit in the next seven days is a line in **Due**, for example "Well-child visit, 27 Nov, 09:15", after the medication lines, and before the vaccine lines when it is within the next 24 hours, else after them; it opens the visit. When Due is full, the rest are counted as "N more on the Visits page". See [Kid home](Kid-home.md).
- **Timeline**: a **Visits** chip shows one row per visit on its day, "Cancelled" under a cancelled one; the row opens the visit. See [Timeline](Timeline.md).
- **Export PDF**: a **Medical visits** chip adds the visits of the range to the PDF. See [Export PDF](Export-PDF.md).

| Home's Due | Timeline, Visits only |
|---|---|
| <img src="../screenshots/visits/13-home-due-mobile.png" alt="Mia's home on a phone: the Due list with Amoxicillin · 15:30 and Well-child visit, 27 Nov, 09:15" width="260"> | <img src="../screenshots/visits/14-timeline-visits-mobile.png" alt="Timeline on a phone with the filter open, reading Filter: 10 Nov – 15 Dec, visits, and only the Visits chip pressed: Dental visit on 14 Dec, Specialist visit marked Cancelled on 3 Dec, Well-child visit on 27 Nov, Sick visit on 19 Nov and Other visit on 12 Nov" width="260"> |

### What do I see if Medical visits is switched off?

A guardian can switch Medical visits off on [Children and access](Children-and-access.md#how-do-i-turn-a-module-on-or-off). The visits are kept; nothing is deleted. The page then shows a card: "Medical visits is switched off for Mia" and "Visits are kept. Nothing is deleted.", with **Open modules** for a guardian and "A guardian can switch it on." for a caregiver. Home's Due list no longer shows them, and the Timeline shows them only with its **Visits** chip pressed.

| Phone |
|---|
| <img src="../screenshots/visits/16-module-off-mobile.png" alt="Medical visits for Mia on a phone: a card headed Medical visits is switched off for Mia, the line Visits are kept. Nothing is deleted. and an Open modules button" width="260"> |

### Does it work without JavaScript?

Yes. Each sheet is also a page: `/visits/new`, `/visits/[visit]/edit` and `/visits/[visit]/outcome`. Cancel, Restore and Delete are form posts; the delete confirm is a disclosure, and the line under **Also delete these records** follows the box without a script. **Add to calendar** is a plain form that downloads the file. Without JavaScript, After the visit offers one vaccine block and one medication block per save; save again to add more.

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Medical visits | `/kids/[kid]/visits` | guardian, caregiver | `01-no-visits`, `02-list`, `16-module-off`, `17-caregiver` |
| A visit | `/kids/[kid]/visits/[visit]` | guardian, caregiver | `03-visit-upcoming`, `04-visit-past-no-outcome`, `05-visit-past-outcome`, `06-visit-cancelled`, `07-delete-confirm-linked`, `08-delete-confirm-plain` |
| Add a visit (sheet) | `/kids/[kid]/visits/new` | guardian, caregiver | `09-add-sheet`; with the provider search on: `18-provider-closed`, `19-provider-results`, `20-provider-picked`, `21-provider-refused`, `22-provider-unavailable`, `23-provider-rate-limited`, `24-provider-no-js` |
| Edit visit (sheet) | `/kids/[kid]/visits/[visit]/edit` | guardian, caregiver | `10-edit-sheet` |
| After the visit (sheet) | `/kids/[kid]/visits/[visit]/outcome` | guardian, caregiver | `11-outcome-sheet`, `12-outcome-refused` |
| Calendar file | `/kids/[kid]/visits/[visit]/calendar` | guardian, caregiver | a download, not captured |
| Home, Timeline, Growth | see the pages | guardian, caregiver | `13-home-due`, `14-timeline-visits`, `15-recorded-at-a-visit` |

Nobody else can open these pages: a parent with no grant on the child, an unknown child, and a visit that is not the child's all get the same 404 page (see [Error pages](Error-pages.md)). The admin never sees a child. All the shots are in the [screenshot catalogue](../screenshots/README.md#visits).

### Rules the screens show

- Kinds: well-child, sick, specialist, dental, emergency, other. Status is worked out on every read: upcoming until the start, then past; cancelled when cancelled.
- Date and time from the birth date to 731 days ahead; length 5 to 720 minutes (30 by default); doctor or clinic up to 120 characters, place up to 200, reason up to 500, notes from the visit up to 4,000.
- Limits: 2,000 visits per child; up to 10 vaccines and 5 medications in one After the visit save.
- Notes and records can be added only once the visit is past. A visit with notes or records cannot be cancelled or moved ahead of now.
- Delete asks first, and says what the visit recorded; the records go with it only while **Also delete these records** is ticked.
- The calendar file is private by default ("Without details").
- Switching child on a visit page lands on the other child's Home, not on their visits.
- Every time is on the child's clock ("Times are in Europe/Madrid" for Leo, shot `17-caregiver`).
- Find a US provider is shown only while the server's provider search is on, on Add a visit and Edit visit, not on After the visit. It lists only providers whose practice address is in the searched state (and city and ZIP code), at most 20; a pick stores the registry number (NPI) with the name, and a changed name drops it on save.

Back to the [wiki home](Home.md).
