# How these screenshots are made

Every picture in this wiki is a photograph of the running app, taken by a program and not by hand. No real person or child appears.

## What is captured

- **268 screens and states**, each at two sizes: **mobile** 390 × 844 and **desktop** 1280 × 800 (536 images). Light theme, JavaScript on (except `visits/24-provider-no-js`, captured without it), full-page captures.
- A form that opens in a sheet is captured as the open sheet over the page it is opened from, as a person with JavaScript sees it. Only a form that no link opens in a sheet (Log sleep) is captured as a page.
- The app is the real one: the user interface and its API, both built from this repository, with a new database for the run. The people, children and entries are made up and were written through the API. The vaccine schedules and the milestone lists are the ones the app ships.
- The images are in `docs/screenshots/<area>/<NN-name>-<mobile|desktop>.png`, and `docs/screenshots/README.md` is the catalogue: every shot, its caption, the route it shows, and what is not captured.

## One frozen day

The API, the UI server and the browser all read one instant, **2026-11-24T10:30:00Z**, in the UTC time zone. Ages, dates, "today" and every relative time belong to that day. Animations are off, the text caret is hidden, the pointer is parked and the page waits for the network and the fonts before each capture. A page taller than the screen is captured whole: the capture grows the window until the page fits, so the fixed tab bar sits at the bottom of the picture.

## The single sign-on pictures

The single sign-on shots (`sso/*`) need an identity provider. The run uses the stub issuer of the end-to-end tests, with one made-up user; no real provider is contacted.

## The people and children on the screens

The catalogue's "Fixtures" section lists them. In short: Ana (guardian of Mia and Ivy, caregiver of Leo), Cleo (guardian of Leo, Nell, Otto, Pia, Remy and Sami), Dan (no children), Bo (invited, no password yet), Dee (disabled) and the admin. Children range from a 10-day-old to a 7-year-old, so every age band, a preterm child and a child with Milestones switched off are all on screen.

## Taking them again

The programs that take the pictures are not in the repository since the user interface moved onto the tenant kit, so no command here takes them again. When a screen changes, its pictures, its row in the catalogue and its wiki page have to follow by hand.

A caption describes what the picture shows. Where a shot still shows an earlier error message because the flow typed over it without saving, the caption says so.

## The first-pass set

The screenshots of the design before the redesign are kept unchanged in `docs/screenshots-legacy`. See [Before and after](Before-and-after.md).

Back to the [wiki home](Home.md).
