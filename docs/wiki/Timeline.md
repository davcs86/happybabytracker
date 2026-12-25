# Timeline

The Timeline lists everything logged for a child, newest first, grouped by day. All screenshots show fake data (for example Mia, or Leo, a 2-year-old) on a frozen day, 24 November 2026. The full list of captured screens is in the [screenshot catalogue](../screenshots/README.md).

With JavaScript, the edit form a row leads to open in a sheet over the page you were on, and saving closes the sheet and shows a short message ([Forms in sheets](Forms-in-sheets.md)). Without JavaScript, in a new tab or when you open the address directly, the same form is a page with the same steps.

## Guide

### How do I see what happened today?

1. Open **Timeline** in the tab bar (phone) or the side navigation (wide screens).
2. The page opens on the last seven days, ending today, with no chip pressed, which shows every tracker the child uses. On a phone the dates and the chips are folded under **Filter: 7 days, all**; tap it to open them.
3. Entries sit under a heading such as "Today", "Yesterday" or "22 Nov", newest first. Under the heading, a line of day totals sums what the day holds, for example bottles and millilitres, nursing minutes, diapers, sleep.

With nothing logged, the page says "Nothing logged in this range" and offers a **Log something** button.

| Phone |
|---|
| <img src="../screenshots/timeline/01-empty-today-mobile.png" alt="Timeline for Mia with nothing logged: the Last 7 days strip, the closed fold Filter: 7 days, all, and the card Nothing logged in this range" width="260"> |

The timeline of an empty day. The **Log something** button at the top and in the card goes to the child's Home page, where the trackers are.

### What does the Last 7 days strip show?

One column for each day, with today at the right. Each tracker has a colored block that is taller the more entries the day has, and the number under the blocks is how many entries the day has. An entry counts on the day it started, and a medical visit counts too, cancelled or not. The list under the strip says which tracker has which color. Press a day to see that day alone, and **Show all days** to go back.

### How do I read an entry?

Each entry is one card: an icon and a name (Bottle, Nursing, Pumping, Sleep, Diaper, Solids, the symptom's name, or the kind of a medical visit), a detail line, and the time on the right. A sleep or a tummy time has its start on the right and its start and end in the detail line. A sleep that ends on a later day reads, for example, "20:15–05:40 +1 day (9 h 25 min)" and stays under the day it began. A note you typed appears as a last line on the card.

Tap a card to open that entry in its edit sheet over the timeline, where you can change or delete it (without JavaScript, the edit page opens instead). A visit card opens the visit's own page.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/timeline/03-two-days-mobile.png" alt="Timeline for Mia over two days with the filter open, reading Filter: 23 Nov – 24 Nov, all: the two date fields, the chips with none pressed and Show, then Today and Yesterday, each with a totals line and entry cards newest first" width="260"> | <img src="../screenshots/timeline/03-two-days-desktop.png" alt="The same two days on a wide screen: the date fields and tracker chips on the left, the days and their entries on the right" width="460"> |

On a wide screen the filter sits on the left and the entries on the right.

### How do I look at other days?

1. On a phone, tap **Filter** under the week strip.
2. Change **From** and **To**. They are the child's calendar dates.
3. Press **Show**.

The line of the fold says what the page shows, for example "Filter: 14 Oct – 20 Oct, all". It stays open while a chip is pressed or the dates are not those of the week strip.

The range can be at most 93 days. If **To** is before **From**, the page shows "The end date is before the start date" under **To** and lists nothing. A date that is not a date shows "Enter a valid date" under the field. A range longer than 93 days shows "Pick at most 93 days".

| Phone |
|---|
| <img src="../screenshots/timeline/06-reversed-range-mobile.png" alt="The open filter with From 11/24/2026 and To 11/23/2026 and the red message The end date is before the start date under the To field; the fold reads only Filter" width="260"> |

### How do I show only some kinds of entry?

The **Show** row has one chip per tracker: Bottle, Nursing, Pumping, Sleep, Tummy time, Diaper, Solids, Symptoms and Visits. No chip is pressed at first, and the page shows everything. A pressed chip has a check mark and a coloured border.

1. Tap the chips of the kinds you want to see.
2. Press **Show**.

For example, with only Symptoms pressed the page lists the fever, cough and other symptoms of the range (shot `04-symptoms-only`), and with Bottle, Nursing and Pumping pressed it lists the feeds (shot `05-feeding-only`). The day totals follow the chips: only the trackers you show are summed.

Release every chip and press **Show** to see everything the child uses again.

### Where are medical visits?

Each medical visit is a row on its day, at its time, named by its kind ("Well-child visit", "Sick visit" and so on), with "Cancelled" under a cancelled one. Press only **Visits** to list them alone. Tapping the row opens the visit's page, not an edit form ([Medical visits](Medical-visits.md)).

| Phone |
|---|
| <img src="../screenshots/visits/14-timeline-visits-mobile.png" alt="Timeline with the filter open, reading Filter: 10 Nov – 15 Dec, visits, and only the Visits chip pressed: Dental visit on 14 Dec, Specialist visit marked Cancelled on 3 Dec, Well-child visit on 27 Nov, Sick visit on 19 Nov and Other visit on 12 Nov" width="260"> |

### What if a tracker is switched off for this child?

A guardian can switch a tracker off for a child. Its entries are then hidden. Press its chip and **Show** to see them anyway.

| Phone |
|---|
| <img src="../screenshots/timeline/12-module-off-unticked-mobile.png" alt="Timeline for Leo, seen by a caregiver, with Diaper switched off for him: the closed fold Filter: 7 days, all, then a meal and a rash and no diaper; the strip of the week still counts 3 entries today" width="260"> |

In this example Diapers has been switched off for Leo. His diaper entry from the earlier screenshot (`11-caregiver`) is gone from the list, and nothing was deleted.

### What do I do when there are many entries?

A page holds 50 entries. When there are more, the page ends with an **Older** button.

1. Tap **Older** to see the next 50.
2. Tap **Back to newest** to return to the first page.

On the example below the first page ends with Older (shot `09-first-page-older`). The second page holds the remaining six diapers and has **Back to newest**. The day totals ("Diapers 55 (55 wet)") count the whole day, not only the entries on the page.

| Phone |
|---|
| <img src="../screenshots/timeline/10-second-page-mobile.png" alt="Second page of Mia's timeline: Diapers 55 (55 wet), six diaper entries from 09:05 to 09:00 and a Back to newest link" width="260"> |

If an Older link is old or damaged, the page says "That page link no longer works" and shows **Back to newest**.

| Phone |
|---|
| <img src="../screenshots/timeline/07-invalid-cursor-mobile.png" alt="Timeline with an alert reading That page link no longer works and a Back to newest link under it, no entries listed" width="260"> |

### Why are my amounts in fluid ounces or °F?

Volumes, weights and temperatures follow the units you chose on your profile. The same two days for a parent who chose pounds, fluid ounces and °F show "3.04 fl oz", "2.19 oz" and "101.3 °F" where another parent sees "90 ml", "62 g" and "38.5 °C". Day totals follow the same units.

| Phone |
|---|
| <img src="../screenshots/timeline/08-two-days-imperial-mobile.png" alt="The two days of Mia's timeline with fluid ounces, ounces and a fever of 101.3 degrees Fahrenheit" width="260"> |

### Can a caregiver use the Timeline?

Yes. A caregiver reads and opens the entries of the children they were added to, as a guardian does. In this example a caregiver reads Leo's day.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/timeline/11-caregiver-mobile.png" alt="Timeline for Leo with the role badge Caregiver and three entries: a dirty diaper, toast and banana, a mild rash" width="260"> | <img src="../screenshots/timeline/11-caregiver-desktop.png" alt="The same caregiver view on a wide screen, filter on the left and the three entries on the right" width="460"> |

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Timeline | `/kids/[kid]/timeline` | Guardian, caregiver. Admin: sent to `/admin/parents`. Signed out: sent to the sign-in page. A parent with no grant on the child: the 404 page, identical to an unknown child | `01-empty-today`, `02-today`, `03-two-days`, `04-symptoms-only`, `05-feeding-only`, `06-reversed-range`, `07-invalid-cursor`, `08-two-days-imperial`, `09-first-page-older`, `10-second-page`, `11-caregiver`, `12-module-off-unticked` |
| Entry edit (opened from a row) | `/kids/[kid]/log/[tracker]/[entry]` | Guardian, caregiver | Not part of this area |

### Rules the screens show

- **Default range**: the seven days of the Last 7 days strip, ending on the child's today in the child's time zone, with no chip pressed. Pick a day in the strip to see that day alone. A day is the child's calendar day, so a 23-hour day (a clock change) still sits under one heading.
- **Query**: the filter is a plain form (`from`, `to`, repeated `types`) so it works without JavaScript, and **Older** and **Back to newest** are plain links.
- **Order and paging**: newest first, 50 entries per page. Totals per day come from a separate summary of the whole range and cover the trackers shown.
- **Validation messages**: "Enter a valid date" (a date that cannot be read), "The end date is before the start date" (on **To**), "Pick at most 93 days" (on **To**), "That page link no longer works" (an Older link the API refuses, with **Back to newest**). None of them is an error page.
- **Filter chips**: Bottle, Nursing, Pumping, Sleep, Tummy time, Diaper, Solids, Symptoms, Visits. With no chip pressed, the child's enabled trackers apply. The filter is folded below 1280 px and always open from there.
- **Sleep**: shows `start–end`, plus `+N day` when it ends on a later day, and "Sleep since HH:MM" while it runs. It sits under the day it started.
- **Units**: the viewer's own units for volume, weight and temperature.
- **Long text**: a 200-character meal or note wraps inside its card (shot `09-first-page-older`, phone width).
- **Access**: see [Roles, layouts and conventions](Roles-and-layouts.md).

Back to the [wiki home](Home.md).
