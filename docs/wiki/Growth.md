# Growth

The Growth page plots a child's weight, length, head circumference and BMI against a reference chart (WHO or CDC) and lists every measurement with its score. The page states numbers and does not interpret them. All screenshots show fake data (for example Ivy, 1 year 1 month, or Uma, born at 30 weeks) on a frozen day, 24 November 2026. The full list of captured screens is in the [screenshot catalogue](../screenshots/README.md).

The Add a measurement and Edit measurement forms open in a sheet over the Growth page: the form's title, a **Close** button (the ×), the fields, **Save** and **Cancel**. Saving closes the sheet, the list underneath shows the change and a short message appears ([Forms in sheets](Forms-in-sheets.md)). Every form screenshot below is the open sheet. Without JavaScript, in a new tab or when you open the address directly, the same form is a page with the same steps; after a save there you land where the steps say.

## Guide

### How do I read the Growth page?

1. Open **Growth** in the tab bar (phone) or the side navigation (wide screens).
2. The child's age is in the switcher at the top, for example "1 year 1 month".
3. Pick a measure with the tabs: **Weight**, **Length**, **Head** (head circumference) or **BMI**. The chart changes; the list of measurements stays.
4. The chart shows the reference percentile lines (dashed and dotted, labelled 3rd to 97th for WHO) and your child's measurements as a coloured line with dots. Each axis has its title: the measure with its unit above the chart ("Weight (kg)"), the age under it. The legend under the chart shows your child's line as it is drawn and names the source.
5. Under **Measurements**, each card is one visit: the date, the age, and one line per measure with its z-score and percentile, for example "Weight 9.5 kg: z 0.83, percentile 80.4". The measure you are looking at is in bold. A note you typed shows at the bottom of the card.

BMI is worked out from the weight and length of the same visit. You never type it, and it has no unit setting.

| Phone | Desktop |
|---|---|
| <img src="../screenshots/growth/01-ivy-weight-who-mobile.png" alt="Growth page for Ivy, 1 year 1 month: Weight tab selected, a weight-for-age chart with three dots over the WHO percentile lines, then three measurement cards newest first" width="260"> | <img src="../screenshots/growth/01-ivy-weight-who-desktop.png" alt="The same page on a wide screen: tabs and chart on the left, the measurement cards and the growth source on the right" width="460"> |

### What do the z-score and percentile mean?

Open **What do these numbers mean?** under the chart. It says that a percentile compares one measurement with a reference group of children of the same age and sex (50 is the middle of that group), and that a z-score counts the same comparison in steps from the middle (0 is the middle). It ends with: "This page shows the numbers and does not interpret them. Questions about what they mean for Ivy are for your clinic."

### How do I zoom in and read a point?

- **First view:** while every measurement is from the first five months, the chart opens on the first 6 months; up to eleven months it opens on the first 12. Later it opens on the whole chart. **Zoom out** shows the rest.
- **Zoom:** pinch the chart, or use the three buttons above it: **Zoom in**, **Zoom out** and **Reset zoom**. Only the age axis zooms; the value axis fits what is in view. Drag to move along the ages. The mouse wheel scrolls the page, not the chart.
- **Read a point:** hover or tap the chart. A box shows the nearest measurement: its date, age, value and percentile, and each percentile line's value at that age. A tap keeps the box open; its link **Show this measurement** selects it below. Tap again to close the box.
- Every value in the box is also in **Chart data**. Without JavaScript the chart is drawn at a fixed size and does not zoom.

### Can I see the numbers behind the chart?

Open **Chart data** under the chart. It shows two tables: **Measurements plotted** (date, age in months, value) and **Percentile values** (the reference lines at 0, 5, 10, 15 and 20 months in this example). Chart data and the measure tabs work without JavaScript.

| Phone |
|---|
| <img src="../screenshots/growth/20-ivy-chart-data-table-mobile.png" alt="Growth page for Ivy with Chart data opened: a table Measurements plotted with three rows and a table Percentile values with the 3rd, 15th, 50th, 85th and 97th percentiles" width="260"> |

### How do I add a measurement?

1. On **Growth**, tap **Add measurement**.
2. Check the **Date**. It starts as the child's today. It cannot be in the future or before the birth date.
3. Type at least one of **Weight**, **Length or height** and **Head circumference**. Each has its own unit box, which starts in the unit set on your profile, and the name of the box says the unit, for example "Weight, kilograms". For pounds, a **Weight, pounds** box and an **Ounces** box appear. A decimal comma is read as a decimal point.
4. Add a **Note** if you want one.
5. Tap **Save**. The sheet closes, the measurement is in the list underneath and the message "Measurement added" appears (`sheets/03-growth-saved`). Without JavaScript you land back on the Growth page, on the chart of the first measure you typed.

| Phone, the sheet | Desktop, the sheet |
|---|---|
| <img src="../screenshots/sheets/01-growth-add-mobile.png" alt="Growth page for Ivy dimmed behind a sheet titled Add a measurement, with Date, Weight, Length or height, Head circumference and Note fields, then Save and Cancel" width="260"> | <img src="../screenshots/sheets/01-growth-add-desktop.png" alt="The same sheet centred over the Growth page on a desktop" width="460"> |

**Cancel** or **Close** closes the sheet without saving (on the page, Cancel or the "Growth for ..." link at the top returns to Growth).

If something is wrong, the sheet stays open, a box at the top says "Check the fields with a message." and the field says what to fix. Your typed values stay (`sheets/02-growth-refused`).

| Phone |
|---|
| <img src="../screenshots/growth/13-new-nothing-measured-mobile.png" alt="The Add a measurement sheet over Mia's dimmed Growth page with every measurement box empty: a box Check the fields with a message and the red text Enter at least one of weight, length or head circumference under Measurements" width="260"> |

The messages you can meet:

- "Enter at least one of weight, length or head circumference" (nothing typed, shot `13-new-nothing-measured`).
- "Enter a date that is not in the future and not before the birth date" (shot `14-new-future-date`, where the typed 7.1 kg and the note were kept).
- "Enter a weight: kilograms with up to three decimals, or pounds and 0 to 15.99 ounces".
- "Enter a length: centimetres with one decimal, or inches with up to two", and the same for head circumference.
- For metric values outside the allowed range: "Enter a weight from 0.2 to 250 kg", "Enter a length from 15 to 250 cm", "Enter a head circumference from 15 to 80 cm".
- "This child has the maximum number of measurements" when no more can be added.

### How do I change or delete a measurement?

1. On the card of the visit, tap the pencil button ("Edit the measurement of ..."). A caregiver can do this too.
2. Change the boxes and tap **Save**. A box left empty removes that measure from the visit. A measurement added from a medical visit has a **Recorded at a visit** link at the top that opens the visit ([Medical visits](Medical-visits.md)).
3. To delete the whole visit, tap **Delete this measurement**. A box opens that says "This removes the measurement for everyone with access to Ivy." Tap **Yes, delete this measurement** to confirm.

The edit sheet shows each measure in the unit it was typed in. To change the unit of a measure, pick the other unit in its box: the number is then read in the new unit. A measure the visit does not have starts in your profile's unit. In the example below (shot `08-edit-imperial`, for a parent who chose pounds and inches) the weight and length of the visit still show kg and cm because that is how they were typed, and only the empty head box shows "in".

| Phone | Desktop |
|---|---|
| <img src="../screenshots/growth/09-edit-mobile.png" alt="The Edit measurement sheet over Ivy's dimmed Growth page: Date 11/24/2026, Weight 9.5 kg, Length 76 cm, empty Head circumference, Note After the bath, Save and Cancel buttons and a red outlined Delete this measurement button" width="260"> | <img src="../screenshots/growth/09-edit-desktop.png" alt="The same sheet on a wide screen, centred over the dimmed chart and measurement cards: one column of fields, Close at the top right, Delete this measurement under Save and Cancel" width="460"> |

| Phone |
|---|
| <img src="../screenshots/growth/10-edit-delete-confirm-mobile.png" alt="The Edit measurement sheet with Delete opened: the sentence This removes the measurement for everyone with access to Ivy., a red outlined button Yes, delete this measurement and a Cancel button" width="260"> |

### Why are my values in pounds and inches?

The page shows the units chosen on your profile: kilograms or pounds and ounces for weight, centimetres or inches for length and head. The same visit shows "Weight 9.5 kg" to one parent and "Weight 20 lb 15.1 oz" to another (shot `07-ivy-imperial`). The chart axis follows the unit too.

### What do WHO and CDC mean, and which one is used?

Each child has a growth source, WHO or CDC. A new child starts with WHO. The page names it under the list ("Growth source: WHO Child Growth Standards (2006) and Growth Reference (2007)") and the legend under the chart names it too. **About the reference data** gives the version, the attribution and the licence.

A guardian changes the source with **Change the growth source**, which opens the child's settings. A caregiver sees the source name but not that link.

| Phone |
|---|
| <img src="../screenshots/growth/05-ivy-weight-cdc-mobile.png" alt="The same child on the CDC source: more percentile lines (3rd, 5th, 10th, 25th, 50th, 75th, 90th, 95th, 97th) and the source named CDC 2000 Growth Charts" width="260"> |

### What does "has no table for this age" mean?

A source does not cover every measure at every age. When it has no table for a measure at this age, the page says so above the chart: "CDC 2000 Growth Charts has no table for this measure at this age. Your measurements are listed below." The dots are still plotted and the visit's line reads "this source has no table for this age" instead of a z-score. Two examples in the captured screens: CDC has no BMI table under 24 months (shot `06-ivy-bmi-cdc-no-table`), and WHO has no head circumference table after five years (shot `18-who-head-after-5-unscored`).

| Phone |
|---|
| <img src="../screenshots/growth/06-ivy-bmi-cdc-no-table-mobile.png" alt="BMI tab on the CDC source: a message saying CDC 2000 Growth Charts has no table for this measure at this age, a chart with the points and no percentile lines, and BMI lines reading this source has no table for this age" width="260"> |

### How does the page treat a child born early?

For a child born before 37 weeks, the page shows both ages. The child switcher in the header reads, for example, "3 months" with "Corrected age 1 month 5 days · born 32w 0d" under it (shot `19-remy-preterm-guardian`), and each visit shows the age lived and the corrected age. The chart plots a preterm child at corrected age until the second birthday, and its axis says "Corrected age, months". The help text explains that the app subtracts the weeks of early birth from the age until the second birthday, and that WHO and CDC do not publish this rule: it is the app's own choice.

Until the due date the switcher reads, for example, "14 days" with "Before expected term · born 30w 0d" under it. A visit dated before the due date is drawn hatched, reads "before expected term" instead of a score, and has no dot on the chart (shot `17-before-expected-term`). The page never shows a corrected age of zero.

| Phone | Phone |
|---|---|
| <img src="../screenshots/growth/16-leo-preterm-caregiver-mobile.png" alt="Growth page for Leo seen by a caregiver: the second measurement reads 6 months 1 day (corrected 4 months 29 days) and the oldest is hatched and reads 12 days (before expected term)" width="260"> | <img src="../screenshots/growth/17-before-expected-term-mobile.png" alt="Growth page for Uma, 14 days old and before the expected term: a chart with only the percentile lines, no dots, and two hatched measurements reading before expected term" width="260"> |

The left screenshot is a caregiver's view of Leo (born at 35 weeks; his latest visit is past the second birthday, so it shows one age). The right one is Uma, born at 30 weeks, two weeks ago.

### What if there is no measurement yet?

The page says "No measurements yet. Add a weight, length or head size from a check-up or from home. The chart appears with the first one." Tabs, the source line and **About the reference data** are still there (shot `11-empty`).

## Screens

| Screen | Route | Who can open it | States captured |
|---|---|---|---|
| Growth | `/kids/[kid]/growth` (`?measure=weight`, `length`, `head` or `bmi`) | Guardian, caregiver. Admin: sent to `/admin/parents`. Signed out: sent to the sign-in page. No grant: the 404 page, identical to an unknown child | `01-ivy-weight-who`, `02-ivy-length-who`, `03-ivy-head-who`, `04-ivy-bmi-who`, `05-ivy-weight-cdc`, `06-ivy-bmi-cdc-no-table`, `07-ivy-imperial`, `11-empty`, `16-leo-preterm-caregiver`, `17-before-expected-term`, `18-who-head-after-5-unscored`, `19-remy-preterm-guardian`, `20-ivy-chart-data-table` |
| Add a measurement (sheet over Growth; a page without JavaScript) | `/kids/[kid]/growth/new` | Guardian, caregiver (same access rules) | `12-new-empty`, `13-new-nothing-measured`, `14-new-future-date`, `15-new-filled` |
| Edit measurement (sheet over Growth; a page without JavaScript) | `/kids/[kid]/growth/[entry]` | Guardian, caregiver. No grant, an unknown entry and another child's entry are the same 404 page | `08-edit-imperial`, `09-edit`, `10-edit-delete-confirm` |

### Rules the screens show

- **Measures**: weight, length, head circumference and BMI. An unknown `?measure=` shows the weight chart.
- **Add and edit**: a visit needs at least one of weight, length and head circumference. The date has to fall between the birth date and the child's today.
- **Limits** (metric entries): weight 0.2 to 250 kg, length 15 to 250 cm, head circumference 15 to 80 cm. Imperial entries are converted and checked by the API. The messages are listed in the Guide above and never repeat what was typed.
- **Units**: kg or lb with oz, cm or in, from the viewer's profile. An existing visit keeps the unit it was typed in on the edit form. Changing a unit in the edit form reads the typed number in the new unit.
- **Scores**: z-score and percentile per measure and visit. A score is replaced by "this source has no table for this age" or "before expected term". Percentiles beyond the shown range read as a bound (for example "<0.1" in shot `18-who-head-after-5-unscored`).
- **Corrected age**: shown for children born before 37 weeks, until the second birthday; both ages wherever it applies.
- **Source**: WHO or CDC, set per child in the child's settings by a guardian. The page names the source and, in **About the reference data**, its version, attribution and licence.
- **Role difference**: a caregiver can add, edit and delete measurements, and sees the source name without the "Change the growth source" link (shot `16-leo-preterm-caregiver`).
- **Growth module switched off**: the Growth page still opens (checked by the end-to-end test "the page stays with the growth module switched off").
- **Without JavaScript**: measure tabs are links, the chart is built on the server, and the unit boxes follow the unit select.
- **Long text**: a long unbroken note wraps inside its card (shot `18-who-head-after-5-unscored`).

### Not built yet

The design also shows a segmented units control and selecting a chart point to highlight its row. The app has neither: units are plain selects and the chart points are not selectable. See [Not built yet](Not-built-yet.md).

Back to the [wiki home](Home.md).
