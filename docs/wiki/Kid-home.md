# Kid home

A child's home is the page you land on after signing in. It shows who the child is, runs the one-tap logging, lists the timers that are running, the latest entries, what is due and the totals for today. All screenshots show fake data (for example Mia, 4 months old, or Leo, a 2-year-old) on a frozen day, 24 November 2026. The full list of captured screens is in the [screenshot catalogue](../screenshots/README.md). The frame around the page (tab bar, header, sheets) is explained in [Navigation and shell](Navigation-and-shell.md).

With JavaScript, the forms the quick-log tiles lead to open in a sheet over the page you were on, and saving closes the sheet and shows a short message ([Forms in sheets](Forms-in-sheets.md)). Without JavaScript, in a new tab or when you open the address directly, the same form is a page with the same steps; after a save there you land where the steps say.

## Guide

### What is on the home page?

From the top:

1. **The child's name and age** are in the header's child switcher, for example "Mia" with "4 months 16 days" under it; Home itself shows no separate title (screen readers still hear the name as the page heading). For a baby born early a second line gives the corrected age and the weeks at birth, for example "Corrected age 1 month 5 days · born 32w 0d". The age is written in the largest units that fit: days for a newborn ("10 days"), months and days under a year ("4 months 16 days", or "9 months" on the day it is exact), years and months after that ("1 year 1 month", "4 years 11 months"), and whole years on a birthday ("5 years").
2. **Running now**, only while a sleep, nursing or tummy-time timer is running.
3. **Quick log**, a grid of tiles, one per tracker or tool that is switched on for this child.
4. **Latest**, the newest entries of the last days, each a link to its edit form, with a **See the Timeline** link. An entry of today shows its time only, an older one its day too: "Yesterday 19:10".
5. **Due**, only when a medication dose, a vaccine dose or a medical visit is due.
6. **Today**, the totals for the child's day, only when the child has a tracker that has totals.
7. For a guardian, an **Add a child** link at the bottom. For a caregiver, a **Leave this child** card instead.

On a phone these are one column. On a desktop (from 1280 px) Running now, Quick log and Latest are the left column and Due, Today and the link are the right column.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/home/01-mia-nothing-logged-mobile.png" alt="Mia's home on a phone with nothing logged: the header with Mia and 4 months 16 days, the Quick log tiles from Bottle to Medical visits with Tummy time after Sleep, a Latest card reading Nothing logged yet. Tap a tile above to add the first entry., a Today card with None yet in all four cells and a Tummy time row, and an Add a child link" width="260"> | <img src="../screenshots/home/01-mia-nothing-logged-desktop.png" alt="The same home on a desktop: the side navigation on the left, the Quick log tiles and Latest in one column and the Today card with an Add a child link in the right column" width="460"> |

Nothing logged yet: the tiles, a Latest card that says "Nothing logged yet. Tap a tile above to add the first entry." and a Today card that says "None yet" for Bottles, Nursing, Diapers and Sleep.

### How do I log something?

1. Press a tile in **Quick log**.
2. Most tiles open a form for that entry; fill it in and press **Save** ([Logging trackers](Logging-trackers.md)). **Sleep** and **Tummy time** are different: one press starts the timer at once, with no form.
3. Some tiles open a page instead of a form: **Growth** opens the form for a new measurement, **Vaccines** opens the vaccine schedule, **Medication** opens the medication page, **Milestones** opens the milestone checklist.

The small line under a tile says how long ago it was last used, for example "40 min ago". With nothing logged yet, the Bottle, Nursing, Diaper, Sleep, Tummy time, Pumping and Solids tiles say "None yet", and the others say where they go: "Add a measurement", "Open Vaccines", "Log a symptom", "Log a dose" or "Add a visit". The Milestones tile names the list that is open for the child's age, for example "By 6 months".

| Tile | Opens |
|---|---|
| Bottle, Nursing, Diaper, Pumping | the form to log that entry |
| Solids | the form "Log solids" |
| Symptoms | the form "Log a symptom" |
| Sleep, Tummy time | nothing to fill in: starts a timer now |
| Growth | the form for a new measurement ([Growth](Growth.md)) |
| Vaccines | the vaccine schedule ([Vaccines](Vaccines.md)) |
| Medication | the medication page ([Medication](Medication.md)) |
| Medical visits | the form "Add a visit" ([Medical visits](Medical-visits.md)) |
| Milestones | the milestone checklist ([Milestones](Milestones.md)) |

### Why do the tiles come in a different order for each child?

The first four tiles follow the child's age; the other tiles that are switched on follow in a fixed order.

| Age | First tiles | Then |
|---|---|---|
| Under 12 months | Bottle, Nursing, Diaper, Sleep, Tummy time | Pumping, Solids, Milestones, Growth, Vaccines, Symptoms, Medication, Medical visits |
| 12 to 23 months | Solids, Bottle, Sleep, Diaper | Nursing, Pumping, Milestones, Growth, Vaccines, Symptoms, Medication, Medical visits |
| 24 months and older | Symptoms, Medication, Growth, Vaccines | Medical visits, and Milestones when it is switched on |

For a child past two years the baby trackers (bottle, nursing, diaper, sleep and so on) start switched off, so the grid is short and there is no Today card ([Roles, layouts and conventions](Roles-and-layouts.md)). A guardian can switch modules on and off ([Children and access](Children-and-access.md)).

| Phone |
|---|
| <img src="../screenshots/home/07-due-many-mobile.png" alt="Ivy's home on a phone, 13 months old: the Quick log grid starts with Solids, Bottle, Sleep, Diaper, then the other tiles; below it Latest, a Due list of three lines with links to more, and a Today card" width="260"> |

A 13-month-old (Ivy): Solids leads the grid. The Due list under it is explained further down.

For a 10-day-old (`home/05-newborn`) and a 9-month-old (`home/12-nell-9-months`) the grid is the under-12-months one. A 4-year-11-month-old (`home/14-otto-4-years-11-months`) and a child on the 5th birthday (`home/15-pia-5th-birthday`) get Symptoms, Medication, Growth, Vaccines and then Milestones, which is on for them, and no Today card.

### What are the running timers?

A sleep, nursing or tummy-time timer that is running appears under **Running now**. A sleep reads "Asleep since 10:27" with an **End sleep** button; tummy time reads "Tummy time since 10:27" with **End tummy time**. A nursing timer reads "Nursing, left since 10:18" with the minutes of each side, **Switch side** (to the other breast) and **End nursing**. Each has a running clock. The times are on the child's own clock, and one that began yesterday says so: "Asleep since yesterday 22:10".

While a timer runs, its tile is not in Quick log (in the capture below there is no Sleep and no Nursing tile). Sleep and tummy time cannot run at once: while either runs, both tiles are gone. When you end it, the tile comes back and the minutes join Today.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/home/02-mia-busy-day-mobile.png" alt="Mia's busy day on a phone: Running now with Asleep since 10:27 and an End sleep button and Nursing, left since 10:18 with the minutes of each side, Switch side and End nursing; the Quick log without Nursing and Sleep; Latest; a Due list; a Today card with bottles, nursing, diapers and sleep" width="260"> | <img src="../screenshots/home/02-mia-busy-day-desktop.png" alt="The same day on a desktop: Running now, Quick log and Latest on the left, Due and Today on the right" width="460"> |

If you press **End sleep** or **End nursing** on a timer that has run for more than 24 hours, it does not end. The card says "This timer ran over 24 hours: set the end time" and the last words are a link to that entry, where you set the end time yourself or delete the entry ([Logging trackers](Logging-trackers.md)).

| Phone |
|---|
| <img src="../screenshots/home/04-sleep-timer-overrun-mobile.png" alt="Mia's home with a sleep timer that started at 08:30 the day before: the card says Asleep since yesterday 08:30, then a message This timer ran over 24 hours: set the end time, with the last words as a link, then an End sleep button" width="260"> |

### What does Due show?

**Due** lists the medication doses that need attention, up to 05:00 of the night to come, then a medical visit of the next 24 hours, then the vaccine doses that are due, then the other medical visits of the next seven days. A line reads, for example, "Vitamin D · 10:00 · overdue", "Iron drops · 20:00", "Calpol · Tonight 00:00", "Rotavirus, dose 2" with "Opens the Vaccines page" under it and the badge "Overdue", or "Well-child visit, 27 Nov, 09:15". Each open vaccine dose has a line of its own, the overdue ones first. Each line opens its own page. The state is in words, not only in colour.

Only three lines are shown. If more are due, a link follows for each kind that has more, for example "2 more on the Vaccines page", "2 more on the Medication page" or "2 more on the Visits page".

When the Vaccines, Medication or Medical visits module is switched off for the child, its lines are not listed. With nothing due, the Due heading is not shown.

| Phone |
|---|
| <img src="../screenshots/visits/13-home-due-mobile.png" alt="Mia's home on a phone: the Due list with Amoxicillin · 15:30 and Well-child visit, 27 Nov, 09:15" width="260"> |

A medical visit in three days, under the course another visit started ([Medical visits](Medical-visits.md)).

### What does Today show?

**Today** has one cell for each of Bottles, Nursing, Diapers and Sleep that is switched on, counted for the child's own day, and a full-width Tummy time row. When the number of cells is odd, the last one has the full width too:

- Bottles and Nursing: a count and a total, for example "2 · 210 ml" and "2 · 23 min".
- Diapers: a count and the kinds, for example "3 (1 wet, 1 dirty, 1 both)".
- Sleep: the total time, for example "6 h 28 min".
- Tummy time: today's minutes against the child's daily goal, for example "18 / 30 min", with a bar that fills up to the goal. The goal is 30 minutes unless a guardian changes it in Child settings; a running session counts up to now.
- "None yet" when nothing is logged. Otherwise a line under the figure says how long ago the last one was, for example "Last: 40 min ago".

Volumes are in your own unit. For a parent who chose fluid ounces the same day reads "2 · 7.1 fl oz" (`home/03-mia-busy-day-imperial`). Change units on [Account](My-profile.md).

### What do I see when I am a caregiver?

A caregiver logs and views like a guardian. The differences are:

- The badge in the header reads **Caregiver**.
- The More sheet and the side navigation have no **Modules** or **Child profile** ([Navigation and shell](Navigation-and-shell.md)).
- At the bottom there is a **Leave this child** card instead of the **Add a child** link.

| Phone |
|---|
| <img src="../screenshots/home/08-leo-caregiver-mobile.png" alt="Leo's home on a phone, seen by a caregiver: the badge reads Caregiver, five Quick log tiles (Symptoms, Medication, Growth, Vaccines, Medical visits), Latest and a collapsed Leave this child card with an arrow" width="260"> |

Leo is over two years old, so only five tiles show and there is no Today card.

### How do I leave a child?

You can leave a child you were added to as a caregiver. You lose access until a guardian adds you again.

1. Press **Leave this child**. The card opens.
2. Read the sentence: "You will stop seeing Leo. Entries stay for everyone else, and a guardian can invite you again."
3. Press **Yes, leave Leo**. A message says "You left" and you land on Home, which opens your next child, or the welcome page if you have none.

| Phone |
|---|
| <img src="../screenshots/home/09-leo-caregiver-leave-confirm-mobile.png" alt="The Leave this child card opened: the sentence You will stop seeing Leo. Entries stay for everyone else, and a guardian can invite you again. and a red outlined button Yes, leave Leo" width="260"> |

If the app cannot reach its server, the card stays open with the message "Couldn’t save. Something went wrong on our side and this wasn’t saved. Try again in a moment." (`home/10-leo-leave-refused`), and nothing changes.

A guardian does not see this card. A guardian cannot leave as the child's only guardian; guardians manage who has access on the Access page ([Children and access](Children-and-access.md)).

### What about a child born early?

For a child born before 37 weeks, a second line under the age gives the corrected age and the weeks at birth, for example for Remy: "3 months" and then "Corrected age 1 month 5 days · born 32w 0d". The corrected age is shown until the child's second birthday. Leo was born at 35 weeks 2 days, but at 2 years 3 months his header shows no corrected age (`home/11-leo-guardian-24-plus`).

If the due date is still ahead, the second line reads "Before expected term" with the weeks at birth.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/home/13-remy-preterm-corrected-age-mobile.png" alt="Remy's home on a phone: the child switcher reading Remy, 3 months and Corrected age 1 month 5 days · born 32w 0d, then the Quick log tiles and a Today card" width="260"> | <img src="../screenshots/home/13-remy-preterm-corrected-age-desktop.png" alt="The same home on a desktop with the corrected age line under the age" width="460"> |

### What if a module is switched off?

A switched-off module has no tile in Quick log, no entry in More or the side navigation (Vaccines, Medication, Visits, Milestones), and, for Vaccines, Medication and Medical visits, no lines in Due. Its entries are not deleted. In the capture below a guardian switched off Pumping and Solids for Mia, so the grid goes straight from Tummy time to Milestones. Sami (30 months, Milestones off by default) has no Milestones tile (`home/16-sami-30-months-milestones-off`).

| Phone |
|---|
| <img src="../screenshots/kid-admin/03-home-with-modules-off-mobile.png" alt="Mia's home on a phone with the Pumping and Solids tiles missing: Bottle, Nursing, Diaper, Sleep, Tummy time, Milestones, Growth, Vaccines, Symptoms, Medication and Medical visits, then Latest and the Today card" width="260"> |

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Kid home | `/kids/[kid]` | Guardian, caregiver. No grant, or an unknown child, is the "We can’t find that page" page (`errors/01-404-unknown-kid`). The admin cannot open it. | `home/01-mia-nothing-logged`, `home/02-mia-busy-day`, `home/03-mia-busy-day-imperial`, `home/04-sleep-timer-overrun`, `home/05-newborn`, `home/06-ivy-13-months`, `home/07-due-many`, `home/08-leo-caregiver`, `home/09-leo-caregiver-leave-confirm`, `home/10-leo-leave-refused`, `home/11-leo-guardian-24-plus`, `home/12-nell-9-months`, `home/13-remy-preterm-corrected-age`, `home/14-otto-4-years-11-months`, `home/15-pia-5th-birthday`, `home/16-sami-30-months-milestones-off`, `kid-admin/03-home-with-modules-off` |
| Home entry point | `/` | Any parent. Redirects (303) to the remembered child, else the first child; with no child it shows the welcome page ([Navigation and shell](Navigation-and-shell.md)). | `shell/01-no-kids-welcome` |

### Rules the screens show

- **Quick log** lists the modules that are switched on, in the order of the child's age band (under 12 months, 12 to 23 months, 24 months and older), the first ones by band and the rest in a fixed order. A module with neither a tracker nor a page has no tile.
- **A running timer replaces its tile.** Only one sleep, one nursing and one tummy-time timer can run for a child, and sleep and tummy time never together; a second start is refused on the form with a link to the running one ([Logging trackers](Logging-trackers.md)).
- **One tap starts sleep or tummy time:** those tiles are form posts, so they work without JavaScript. So do End sleep, End tummy time, End nursing, Switch side and Leave this child, which is a two-step form (open the card, then confirm).
- **Timer limit:** a session can last at most 24 hours. Ending a longer one sends you to its entry to set the end time.
- **Due** shows at most three lines in the order the server returns them (medication, then vaccine doses with the overdue ones first, then medical visits), then one "N more on the ... page" link for each kind that has more. The server decides what is due; the page does not.
- **Today** has a row per switched-on module among Bottles, Nursing, Diapers and Sleep, for the child's own day, with volumes in the parent's unit. "None yet" is the empty value.
- **Times** on timers and Due medication are on the child's clock, not the viewer's.
- **Seen again:** a page about a child that was out of sight for more than five minutes loads its data again when you come back to it, so it shows what others logged meanwhile. What you typed and an open sheet stay. The buttons of the page answer half a second after that, so that you do not press one that has just come under your finger.
- **Corrected age** is shown only for a child born before 37 weeks and until the second birthday.
- **Role differences:** guardian gets Add a child; caregiver gets Leave this child and no Modules or Child profile entries.
- **Failures** of Sleep, End, Switch side and Leave show their message on the page; the Leave failure reopens the card.

### Not built yet

The design's running timer also has a "Started on another phone" line. The app does not say who started an entry: see [Not built yet](Not-built-yet.md).

Back to the [wiki home](Home.md).
