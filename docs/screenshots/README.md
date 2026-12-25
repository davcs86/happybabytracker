# happybabytracker UI screenshots

268 screens and states, each at two viewports: **mobile** 390×844 and **desktop** 1280×800,
light colour scheme, JavaScript on, device scale factor 1, full-page captures.
**Redesign:** these screens show the app after the redesign (`docs/plans/ui-redesign`). The first-pass design they replace is kept, unchanged, in `docs/screenshots-legacy` for a before and after. The wiki in `docs/wiki` explains each screen.
Every value shown is made up; no real person or child appears.

## How they were taken

The user interface and its API were built from this repository, filled through the API with the people and
children below, and photographed with Playwright. The flows that did it are not in the repository since the
UI moved onto the tenant kit, so there is no command that takes the pictures again.

The API, the UI server and the browser all read one instant, **2026-11-24T10:30:00Z** (browser time zone UTC,
locale en-US). Ages, dates, "today" and every relative time belong to that day. Animations are disabled,
the caret is hidden, focus is cleared and the pointer is parked before each capture.

## Fixtures

As they stand on 2026-11-24:

| User | Role and kids |
|---|---|
| `admin` | the admin |
| `ana` (Ana) | guardian of Mia and Ivy (and of Noa, Uma, Oli and a long-named kid the shots add), caregiver of Leo; of Sami in one milestone shot; the shell shots add four long-named children |
| `cleo` (Cleo) | guardian of Leo, Nell, Otto, Pia, Remy and Sami |
| `dan` (Dan) | no kids |
| `bo.hale` (Bo) | invited, no password yet (the invite link) |
| `dee` (Dee) | disabled |

| Kid | Born | Age on the frozen day | Notes |
|---|---|---|---|
| Mia | 2026-07-08 | 4 months | UTC |
| Leo | 2024-08-20 | 2 years 3 months | born at 35 weeks 2 days, Europe/Madrid |
| Ivy | 2025-10-24 | 13 months | UTC |
| Nell | 2026-02-24 | 9 months | milestones |
| Otto | 2021-12-24 | 4 years 11 months | milestones on |
| Pia | 2021-11-24 | 5th birthday | milestones on |
| Remy | 2026-08-24 | 3 months | born at 32 weeks |
| Sami | 2024-05-24 | 30 months | milestones off (the default past 24 months) |
| Noa, Uma, Oli, NNN… | added by the shots | 10 days; 14 days at 30 weeks; 7 years; 40 days | created through the API |

Entries, measurements, doses, courses and visits are made through the API for each picture. The vaccine
schedules and the milestone lists are the ones the app ships.

## Coverage by route

| Route | Kind | Shots |
|---|---|---|
| `/` | page | `auth/09-invite-success-welcome`, `shell/01-no-kids-welcome`, `errors/04-503-api-unavailable` |
| `/account` | page | `sso/10-account-linkable`, `sso/11-account-linked`, `sso/14-admin-account`, `account/01-account`, `account/02-units-imperial-saved`, `account/03-display-name-blank`, `account/04-password-mismatch`, `account/05-wrong-current-password`, `account/06-password-changed` |
| `/account/notifications` | page | `notifications/01-nothing-on`, `notifications/02-permission-blocked`, `notifications/03-ntfy-on`, `notifications/04-ntfy-new-topic-confirm`, `notifications/05-other-devices`, `notifications/06-this-device`, `notifications/07-web-push-off`, `notifications/08-ntfy-off-stale-topic`, `notifications/09-both-off`, `notifications/10-iphone-add-to-home-screen` |
| `/account/notifications/subscribe` | endpoint | not a page |
| `/account/profile` | page | **none** |
| `/admin/parents` | page | `admin/01-parents`, `admin/02-add-malformed-username`, `admin/03-add-duplicate-username`, `admin/04-invite-link`, `admin/05-reset-link`, `admin/06-disable-sole-guardian-refused`, `admin/07-parent-disabled`, `admin/08-unlink-confirm`, `admin/09-unlinked`, `errors/03-404-parent-on-admin` |
| `/api/session` | endpoint | not a page |
| `/auth/callback` | endpoint | not a page |
| `/auth/link` | endpoint | not a page |
| `/auth/login` | endpoint | not a page |
| `/healthz` | endpoint | not a page |
| `/healthz/api` | endpoint | not a page |
| `/healthz/reminders` | endpoint | not a page |
| `/invite/[token]` | page | `auth/05-invite-valid`, `auth/06-invite-mismatch`, `auth/07-invite-too-short`, `auth/08-invite-rate-limited`, `auth/10-invite-invalid`, `sso/05-invite-oidc`, `sso/06-invite-both` |
| `/invite/[token]/confirm` | page | `sso/07-confirm-invite`, `sso/09-confirm-link-no-longer-valid` |
| `/kids` | page | `shell/05-choose-a-child`, `shell/06-choose-a-child-many` |
| `/kids/[kid]` | page | `shell/02-six-kids-switcher`, `shell/03-more-sheet`, `shell/04-theme-sheet`, `home/01-mia-nothing-logged`, `home/02-mia-busy-day`, `home/03-mia-busy-day-imperial`, `home/04-sleep-timer-overrun`, `home/05-newborn`, `home/06-ivy-13-months`, `home/07-due-many`, `home/08-leo-caregiver`, `home/09-leo-caregiver-leave-confirm`, `home/10-leo-leave-refused`, `home/11-leo-guardian-24-plus`, `home/12-nell-9-months`, `home/13-remy-preterm-corrected-age`, `home/14-otto-4-years-11-months`, `home/15-pia-5th-birthday`, `home/16-sami-30-months-milestones-off`, `visits/13-home-due`, `kid-admin/03-home-with-modules-off`, `kid-admin/20-long-kid-name-home`, `errors/01-404-unknown-kid` |
| `/kids/[kid]/access` | page | `sheets/13-access`, `sheets/14-access-added`, `kid-admin/11-access-sole-guardian`, `kid-admin/12-access-last-guardian`, `kid-admin/13-access-unknown-username`, `kid-admin/14-access-caregiver-added`, `kid-admin/15-access-caregiver-404`, `kid-admin/16-access-guardian-and-caregiver` |
| `/kids/[kid]/export` | page | `export/01-default`, `export/02-module-switched-off`, `export/03-no-module-error`, `export/04-range-too-long`, `export/05-from-error`, `export/06-busy`, `export/07-caregiver`, `export/08-no-grant-404` |
| `/kids/[kid]/export/pdf` | endpoint | not a page |
| `/kids/[kid]/growth` | page | `sheets/03-growth-saved`, `growth/01-ivy-weight-who`, `growth/02-ivy-length-who`, `growth/03-ivy-head-who`, `growth/04-ivy-bmi-who`, `growth/05-ivy-weight-cdc`, `growth/06-ivy-bmi-cdc-no-table`, `growth/07-ivy-imperial`, `growth/11-empty`, `growth/16-leo-preterm-caregiver`, `growth/17-before-expected-term`, `growth/18-who-head-after-5-unscored`, `growth/19-remy-preterm-guardian`, `growth/20-ivy-chart-data-table` |
| `/kids/[kid]/growth/[entry]` | page | `growth/08-edit-imperial`, `growth/09-edit`, `growth/10-edit-delete-confirm`, `visits/15-recorded-at-a-visit` |
| `/kids/[kid]/growth/new` | page | `sheets/01-growth-add`, `sheets/02-growth-refused`, `growth/12-new-empty`, `growth/13-new-nothing-measured`, `growth/14-new-future-date`, `growth/15-new-filled` |
| `/kids/[kid]/log/[tracker=tracker]` | page | `sheets/07-bottle-log`, `sheets/08-symptom-log`, `trackers/01-bottle-new-empty`, `trackers/02-bottle-new-filled`, `trackers/03-bottle-new-no-contents`, `trackers/04-bottle-new-volume-range`, `trackers/05-bottle-new-future-time`, `trackers/06-bottle-new-advanced`, `trackers/10-bottle-new-imperial`, `trackers/12-nursing-new-empty`, `trackers/13-nursing-new-error`, `trackers/14-nursing-new-weigh-ins`, `trackers/17-nursing-second-timer`, `trackers/18-pumping-new-empty`, `trackers/19-pumping-new-error`, `trackers/20-pumping-new-advanced`, `trackers/22-diaper-new-empty`, `trackers/23-diaper-new-error`, `trackers/25-sleep-new-empty`, `trackers/28-sleep-second-timer`, `trackers/30-meal-new-empty`, `trackers/31-meal-new-error`, `trackers/34-symptom-new-empty`, `trackers/35-symptom-new-error`, `trackers/36-symptom-fever-no-temperature`, `trackers/37-symptom-fever-filled`, `trackers/38-symptom-other` |
| `/kids/[kid]/log/[tracker=tracker]/[entry]` | page | `trackers/07-bottle-edit`, `trackers/08-bottle-edit-advanced`, `trackers/09-bottle-delete-confirm`, `trackers/11-bottle-edit-imperial`, `trackers/15-nursing-edit-estimate`, `trackers/16-nursing-edit-running`, `trackers/21-pumping-edit`, `trackers/24-diaper-edit`, `trackers/26-sleep-edit-finished`, `trackers/27-sleep-edit-running`, `trackers/29-sleep-edit-overrun`, `trackers/32-meal-edit`, `trackers/33-meal-edit-long-text`, `trackers/39-symptom-edit-fever`, `trackers/40-symptom-edit-fahrenheit` |
| `/kids/[kid]/medication` | page | `medication/01-no-courses`, `medication/02-courses`, `medication/03-ended-courses-open`, `medication/04-doses-filtered-by-course`, `medication/05-dose-logged-now`, `medication/16-module-off-guardian`, `medication/17-module-off-caregiver-long-name` |
| `/kids/[kid]/medication/[medication]` | page | `sheets/06-course-edit`, `medication/09-course-edit`, `medication/10-course-delete-confirm`, `medication/11-course-edit-every` |
| `/kids/[kid]/medication/doses/[dose]` | page | `medication/06-dose-edit`, `medication/07-dose-edit-error`, `medication/08-dose-delete-confirm` |
| `/kids/[kid]/medication/new` | page | `sheets/05-course-add`, `medication/12-new-course-empty`, `medication/13-new-course-errors`, `medication/14-new-course-fixed-times`, `medication/15-new-course-every-hours` |
| `/kids/[kid]/milestones` | page | `milestones/01-nell-9-months`, `milestones/02-nell-all-lists-open`, `milestones/03-one-tap-reached`, `milestones/04-already-reached`, `milestones/05-otto-4-years-11-months`, `milestones/06-pia-5th-birthday`, `milestones/07-remy-preterm`, `milestones/08-sami-off-guardian`, `milestones/09-sami-off-caregiver`, `milestones/10-reached-and-custom` |
| `/kids/[kid]/milestones/[entry]` | page | `milestones/15-edit-item-mark`, `milestones/16-undo-reached-confirm`, `milestones/17-edit-custom-delete-confirm` |
| `/kids/[kid]/milestones/new` | page | `sheets/09-milestone-mark`, `sheets/10-milestone-add`, `milestones/11-mark-with-date`, `milestones/12-mark-future-date`, `milestones/13-new-custom`, `milestones/14-new-custom-201-chars` |
| `/kids/[kid]/modules` | page | `sheets/12-modules`, `kid-admin/01-modules-under-12-months`, `kid-admin/02-modules-saved-two-off`, `kid-admin/04-modules-caregiver-404`, `kid-admin/05-modules-24-plus` |
| `/kids/[kid]/profile` | page | `kid-admin/21-profile-guardian`, `kid-admin/22-profile-caregiver-404` |
| `/kids/[kid]/settings` | page | `sheets/11-edit-details`, `kid-admin/06-settings`, `kid-admin/07-settings-overdue-out-of-range`, `kid-admin/08-settings-delete-name-mismatch`, `kid-admin/09-settings-caregiver-404`, `kid-admin/10-settings-born-early` |
| `/kids/[kid]/timeline` | page | `timeline/01-empty-today`, `timeline/02-today`, `timeline/03-two-days`, `timeline/04-symptoms-only`, `timeline/05-feeding-only`, `timeline/06-reversed-range`, `timeline/07-invalid-cursor`, `timeline/08-two-days-imperial`, `timeline/09-first-page-older`, `timeline/10-second-page`, `timeline/11-caregiver`, `timeline/12-module-off-unticked`, `visits/14-timeline-visits` |
| `/kids/[kid]/vaccines` | page | `vaccines/01-no-schedule-guardian`, `vaccines/02-us-schedule`, `vaccines/03-us-schedule-about-open`, `vaccines/04-line-dismissed`, `vaccines/05-dismiss-before-result`, `vaccines/06-uk-schedule`, `vaccines/07-retired-schedule`, `vaccines/08-no-schedule-caregiver`, `vaccines/09-caregiver-on-schedule`, `vaccines/15-long-product-on-page`, `vaccines/17-completed-open` |
| `/kids/[kid]/vaccines/[administration]` | page | `vaccines/13-edit-administration`, `vaccines/14-edit-delete-confirm`, `vaccines/16-long-note-edit` |
| `/kids/[kid]/vaccines/dismiss` | page | **none** |
| `/kids/[kid]/vaccines/new` | page | `sheets/04-vaccine-record`, `vaccines/10-new-dose-empty`, `vaccines/11-new-dose-errors`, `vaccines/12-new-dose-from-record-link` |
| `/kids/[kid]/visits` | page | `visits/01-no-visits`, `visits/02-list`, `visits/16-module-off`, `visits/17-caregiver` |
| `/kids/[kid]/visits/[visit]` | page | `visits/03-visit-upcoming`, `visits/04-visit-past-no-outcome`, `visits/05-visit-past-outcome`, `visits/06-visit-cancelled`, `visits/07-delete-confirm-linked`, `visits/08-delete-confirm-plain` |
| `/kids/[kid]/visits/[visit]/calendar` | endpoint | not a page |
| `/kids/[kid]/visits/[visit]/edit` | page | `visits/10-edit-sheet` |
| `/kids/[kid]/visits/[visit]/outcome` | page | `visits/11-outcome-sheet`, `visits/12-outcome-refused` |
| `/kids/[kid]/visits/new` | page | `visits/09-add-sheet`, `visits/18-provider-closed`, `visits/19-provider-results`, `visits/20-provider-picked`, `visits/21-provider-refused`, `visits/22-provider-unavailable`, `visits/23-provider-rate-limited`, `visits/24-provider-no-js` |
| `/kids/new` | page | `sheets/15-add-child`, `kid-admin/17-new-kid-empty`, `kid-admin/18-new-kid-errors`, `kid-admin/19-new-kid-born-early` |
| `/login` | page | `auth/01-login-empty`, `auth/02-login-wrong-password`, `auth/03-login-rate-limited`, `auth/04-login-api-down`, `sso/01-login-oidc`, `sso/02-login-both`, `sso/03-did-not-complete`, `sso/04-sso-unavailable` |
| `/logout` | endpoint | not a page |
| `/reset/[token]` | page | `auth/11-reset-valid`, `auth/12-reset-too-short`, `auth/13-reset-invalid`, `sso/08-reset-oidc` |
| `/theme` | endpoint | not a page |

## Index

### auth

Sign-in, invite and password-reset pages, signed out.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-login-empty` | Sign-in card, nothing typed | [mobile](auth/01-login-empty-mobile.png) | [desktop](auth/01-login-empty-desktop.png) |
| `02-login-wrong-password` | Wrong password: one generic message, username kept | [mobile](auth/02-login-wrong-password-mobile.png) | [desktop](auth/02-login-wrong-password-desktop.png) |
| `03-login-rate-limited` | The API rate-limits sign-in: wait a minute | [mobile](auth/03-login-rate-limited-mobile.png) | [desktop](auth/03-login-rate-limited-desktop.png) |
| `04-login-api-down` | The API is down while signing in | [mobile](auth/04-login-api-down-mobile.png) | [desktop](auth/04-login-api-down-desktop.png) |
| `05-invite-valid` | Invite link: username shown, set-password form | [mobile](auth/05-invite-valid-mobile.png) | [desktop](auth/05-invite-valid-desktop.png) |
| `06-invite-mismatch` | Confirmation does not match (checked in the browser) | [mobile](auth/06-invite-mismatch-mobile.png) | [desktop](auth/06-invite-mismatch-desktop.png) |
| `07-invite-too-short` | A password under 16 characters is refused | [mobile](auth/07-invite-too-short-mobile.png) | [desktop](auth/07-invite-too-short-desktop.png) |
| `08-invite-rate-limited` | The API rate-limits the redeem | [mobile](auth/08-invite-rate-limited-mobile.png) | [desktop](auth/08-invite-rate-limited-desktop.png) |
| `09-invite-success-welcome` | After the invite: signed in, no child yet | [mobile](auth/09-invite-success-welcome-mobile.png) | [desktop](auth/09-invite-success-welcome-desktop.png) |
| `10-invite-invalid` | A used, expired or unknown invite link | [mobile](auth/10-invite-invalid-mobile.png) | [desktop](auth/10-invite-invalid-desktop.png) |
| `11-reset-valid` | Password reset link: set a new password | [mobile](auth/11-reset-valid-mobile.png) | [desktop](auth/11-reset-valid-desktop.png) |
| `12-reset-too-short` | Reset form refuses a short password | [mobile](auth/12-reset-too-short-mobile.png) | [desktop](auth/12-reset-too-short-desktop.png) |
| `13-reset-invalid` | An expired or used reset link | [mobile](auth/13-reset-invalid-mobile.png) | [desktop](auth/13-reset-invalid-desktop.png) |

### sso

Single sign-on: the sign-in page by mode, what it says when single sign-on does not finish, invites, and the card on Account.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-login-oidc` | AUTH_MODE=oidc: the card holds the single sign-on button only | [mobile](sso/01-login-oidc-mobile.png) | [desktop](sso/01-login-oidc-desktop.png) |
| `02-login-both` | AUTH_MODE=both: the password card, then the outline single sign-on button | [mobile](sso/02-login-both-mobile.png) | [desktop](sso/02-login-both-desktop.png) |
| `03-did-not-complete` | The sign-in was interrupted, or another one replaced it: the sign-in page says so | [mobile](sso/03-did-not-complete-mobile.png) | [desktop](sso/03-did-not-complete-desktop.png) |
| `04-sso-unavailable` | The issuer cannot be reached: the sign-in page says so, and the password still works | [mobile](sso/04-sso-unavailable-mobile.png) | [desktop](sso/04-sso-unavailable-desktop.png) |
| `05-invite-oidc` | AUTH_MODE=oidc: the invite keeps the username and finishes by single sign-on | [mobile](sso/05-invite-oidc-mobile.png) | [desktop](sso/05-invite-oidc-desktop.png) |
| `06-invite-both` | AUTH_MODE=both: the set-password card, then the outline single sign-on button | [mobile](sso/06-invite-both-mobile.png) | [desktop](sso/06-invite-both-desktop.png) |
| `07-confirm-invite` | Back from the issuer: confirm which account the single sign-on joins, or cancel | [mobile](sso/07-confirm-invite-mobile.png) | [desktop](sso/07-confirm-invite-desktop.png) |
| `08-reset-oidc` | AUTH_MODE=oidc: a reset link works only while password sign-in is on | [mobile](sso/08-reset-oidc-mobile.png) | [desktop](sso/08-reset-oidc-desktop.png) |
| `09-confirm-link-no-longer-valid` | The invite expired, was replaced or used before Confirm: nothing is linked | [mobile](sso/09-confirm-link-no-longer-valid-mobile.png) | [desktop](sso/09-confirm-link-no-longer-valid-desktop.png) |
| `10-account-linkable` | AUTH_MODE=both: Account offers to link single sign-on | [mobile](sso/10-account-linkable-mobile.png) | [desktop](sso/10-account-linkable-desktop.png) |
| `11-account-linked` | Linked: the page says so; only the admin can unlink | [mobile](sso/11-account-linked-mobile.png) | [desktop](sso/11-account-linked-desktop.png) |
| `14-admin-account` | The admin’s Account page: no child, no units, no notifications | [mobile](sso/14-admin-account-mobile.png) | [desktop](sso/14-admin-account-desktop.png) |

### shell

The app shell: tab bar on mobile, side navigation on desktop; its sheets (Switch child, More, Change theme) and the Choose a child pages. Every other shot shows the shell too (guardian and caregiver).

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-no-kids-welcome` | A parent with no child yet: the welcome and the primary navigation | [mobile](shell/01-no-kids-welcome-mobile.png) | [desktop](shell/01-no-kids-welcome-desktop.png) |
| `02-six-kids-switcher` | A guardian of six children: the Switch child sheet lists each child with its age; the current one is checked | [mobile](shell/02-six-kids-switcher-mobile.png) | [desktop](shell/02-six-kids-switcher-desktop.png) |
| `03-more-sheet` | More: the pages and settings behind the tab bar, Sign out last. From 768 px the same entries are inline in the side navigation (no More) | [mobile](shell/03-more-sheet-mobile.png) | [desktop](shell/03-more-sheet-desktop.png) |
| `04-theme-sheet` | Change theme: Light, Dark or Auto; a choice applies at once | [mobile](shell/04-theme-sheet-mobile.png) | [desktop](shell/04-theme-sheet-desktop.png) |
| `05-choose-a-child` | Choose a child: the page the header switcher opens without JavaScript | [mobile](shell/05-choose-a-child-mobile.png) | [desktop](shell/05-choose-a-child-desktop.png) |
| `06-choose-a-child-many` | More than six children: a Find a child field above the list | [mobile](shell/06-choose-a-child-many-mobile.png) | [desktop](shell/06-choose-a-child-many-desktop.png) |

### sheets

The forms that open in a bottom sheet over the page they were opened from: record forms, child details, modules, access and Add a child. The record forms appear as sheets, state by state, in their own areas too.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-growth-add` | Add a measurement, opened over the Growth page | [mobile](sheets/01-growth-add-mobile.png) | [desktop](sheets/01-growth-add-desktop.png) |
| `02-growth-refused` | A save with no measure: the summary and the field message, with the Note kept | [mobile](sheets/02-growth-refused-mobile.png) | [desktop](sheets/02-growth-refused-desktop.png) |
| `03-growth-saved` | After the save the sheet has closed, the list shows the measurement and a toast says so | [mobile](sheets/03-growth-saved-mobile.png) | [desktop](sheets/03-growth-saved-desktop.png) |
| `04-vaccine-record` | Record a vaccination, over the Vaccines page | [mobile](sheets/04-vaccine-record-mobile.png) | [desktop](sheets/04-vaccine-record-desktop.png) |
| `05-course-add` | Add a course, over the Medication page | [mobile](sheets/05-course-add-mobile.png) | [desktop](sheets/05-course-add-desktop.png) |
| `06-course-edit` | Edit course: the stored course and, below the form, the two-step delete | [mobile](sheets/06-course-edit-mobile.png) | [desktop](sheets/06-course-edit-desktop.png) |
| `07-bottle-log` | Log a bottle, opened from the Home quick-log tile | [mobile](sheets/07-bottle-log-mobile.png) | [desktop](sheets/07-bottle-log-desktop.png) |
| `08-symptom-log` | Log a symptom, opened from the Symptoms tile | [mobile](sheets/08-symptom-log-mobile.png) | [desktop](sheets/08-symptom-log-desktop.png) |
| `09-milestone-mark` | Mark as reached: the milestone text and the date it was reached | [mobile](sheets/09-milestone-mark-mobile.png) | [desktop](sheets/09-milestone-mark-desktop.png) |
| `10-milestone-add` | Add a milestone of your own | [mobile](sheets/10-milestone-add-mobile.png) | [desktop](sheets/10-milestone-add-desktop.png) |
| `11-edit-details` | Edit details, over the Child profile | [mobile](sheets/11-edit-details-mobile.png) | [desktop](sheets/11-edit-details-desktop.png) |
| `12-modules` | Modules for a child, over the Child profile | [mobile](sheets/12-modules-mobile.png) | [desktop](sheets/12-modules-desktop.png) |
| `13-access` | Access: the people who can see the child and who to add | [mobile](sheets/13-access-mobile.png) | [desktop](sheets/13-access-desktop.png) |
| `14-access-added` | After Give access the sheet stays open with the new person listed, and a toast says so | [mobile](sheets/14-access-added-mobile.png) | [desktop](sheets/14-access-added-desktop.png) |
| `15-add-child` | Add a child, opened from the Switch child sheet | [mobile](sheets/15-add-child-mobile.png) | [desktop](sheets/15-add-child-desktop.png) |

### home

Kid homes in every age band and role: quick log, running timers, Due, Today.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-mia-nothing-logged` | A 4-month-old with nothing logged: quick-log tiles only | [mobile](home/01-mia-nothing-logged-mobile.png) | [desktop](home/01-mia-nothing-logged-desktop.png) |
| `02-mia-busy-day` | Running timers, the Due list (medication then vaccines) and Today totals | [mobile](home/02-mia-busy-day-mobile.png) | [desktop](home/02-mia-busy-day-desktop.png) |
| `03-mia-busy-day-imperial` | The same day for a parent with imperial units | [mobile](home/03-mia-busy-day-imperial-mobile.png) | [desktop](home/03-mia-busy-day-imperial-desktop.png) |
| `04-sleep-timer-overrun` | Ending a sleep timer that ran over 24 hours links to its end time | [mobile](home/04-sleep-timer-overrun-mobile.png) | [desktop](home/04-sleep-timer-overrun-desktop.png) |
| `05-newborn` | A 10-day-old: age in days, under-12-month quick log | [mobile](home/05-newborn-mobile.png) | [desktop](home/05-newborn-desktop.png) |
| `06-ivy-13-months` | A 13-month-old: Solids in the quick log; vaccine visits due | [mobile](home/06-ivy-13-months-mobile.png) | [desktop](home/06-ivy-13-months-desktop.png) |
| `07-due-many` | More due than fit: three lines and a link per hidden kind | [mobile](home/07-due-many-mobile.png) | [desktop](home/07-due-many-desktop.png) |
| `08-leo-caregiver` | A caregiver on a 2-year-old: the Leave this child card; no Modules or Child profile entries | [mobile](home/08-leo-caregiver-mobile.png) | [desktop](home/08-leo-caregiver-desktop.png) |
| `09-leo-caregiver-leave-confirm` | Leave this child opened: the confirm step | [mobile](home/09-leo-caregiver-leave-confirm-mobile.png) | [desktop](home/09-leo-caregiver-leave-confirm-desktop.png) |
| `10-leo-leave-refused` | Leaving fails (the API is unreachable): the message in the opened step | [mobile](home/10-leo-leave-refused-mobile.png) | [desktop](home/10-leo-leave-refused-desktop.png) |
| `11-leo-guardian-24-plus` | A guardian on a 2-year-old born at 35 weeks: older-band tiles; past the second birthday only the age shows, with no corrected age | [mobile](home/11-leo-guardian-24-plus-mobile.png) | [desktop](home/11-leo-guardian-24-plus-desktop.png) |
| `12-nell-9-months` | A 9-month-old | [mobile](home/12-nell-9-months-mobile.png) | [desktop](home/12-nell-9-months-desktop.png) |
| `13-remy-preterm-corrected-age` | Born at 32 weeks, 3 months old: the corrected age beside the age | [mobile](home/13-remy-preterm-corrected-age-mobile.png) | [desktop](home/13-remy-preterm-corrected-age-desktop.png) |
| `14-otto-4-years-11-months` | A kid at 4 years 11 months | [mobile](home/14-otto-4-years-11-months-mobile.png) | [desktop](home/14-otto-4-years-11-months-desktop.png) |
| `15-pia-5th-birthday` | A kid on the 5th birthday | [mobile](home/15-pia-5th-birthday-mobile.png) | [desktop](home/15-pia-5th-birthday-desktop.png) |
| `16-sami-30-months-milestones-off` | A 30-month-old with the milestones module off: no Milestones tile | [mobile](home/16-sami-30-months-milestones-off-mobile.png) | [desktop](home/16-sami-30-months-milestones-off-desktop.png) |

### trackers

Log and edit sheets of every tracker (Ana, Mia), opened from Home and the Timeline, with their errors, advanced modes and units; Log sleep, which no link opens, as a page.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-bottle-new-empty` | The Log a bottle sheet over Home: the empty form, time prefilled | [mobile](trackers/01-bottle-new-empty-mobile.png) | [desktop](trackers/01-bottle-new-empty-desktop.png) |
| `02-bottle-new-filled` | The Log a bottle sheet: formula, 120 ml and a note typed | [mobile](trackers/02-bottle-new-filled-mobile.png) | [desktop](trackers/02-bottle-new-filled-desktop.png) |
| `03-bottle-new-no-contents` | Refused in the sheet: no content ticked, said on the boxes | [mobile](trackers/03-bottle-new-no-contents-mobile.png) | [desktop](trackers/03-bottle-new-no-contents-desktop.png) |
| `04-bottle-new-volume-range` | Refused in the sheet: a volume out of range names the range | [mobile](trackers/04-bottle-new-volume-range-mobile.png) | [desktop](trackers/04-bottle-new-volume-range-desktop.png) |
| `05-bottle-new-future-time` | Refused in the sheet: a time an hour ahead, other values kept | [mobile](trackers/05-bottle-new-future-time-mobile.png) | [desktop](trackers/05-bottle-new-future-time-desktop.png) |
| `06-bottle-new-advanced` | Advanced bottle in the sheet: a volume per source; the total is worked out on save | [mobile](trackers/06-bottle-new-advanced-mobile.png) | [desktop](trackers/06-bottle-new-advanced-desktop.png) |
| `07-bottle-edit` | The Edit bottle sheet over the Timeline: a stored formula bottle | [mobile](trackers/07-bottle-edit-mobile.png) | [desktop](trackers/07-bottle-edit-desktop.png) |
| `08-bottle-edit-advanced` | The Edit bottle sheet for volumes per source (opens advanced) | [mobile](trackers/08-bottle-edit-advanced-mobile.png) | [desktop](trackers/08-bottle-edit-advanced-desktop.png) |
| `09-bottle-delete-confirm` | Delete opened inside the Edit bottle sheet: the confirm step | [mobile](trackers/09-bottle-delete-confirm-mobile.png) | [desktop](trackers/09-bottle-delete-confirm-desktop.png) |
| `10-bottle-new-imperial` | The Log a bottle sheet for a parent who uses fluid ounces | [mobile](trackers/10-bottle-new-imperial-mobile.png) | [desktop](trackers/10-bottle-new-imperial-desktop.png) |
| `11-bottle-edit-imperial` | A 120 ml bottle in the Edit bottle sheet of a fl oz parent | [mobile](trackers/11-bottle-edit-imperial-mobile.png) | [desktop](trackers/11-bottle-edit-imperial-desktop.png) |
| `12-nursing-new-empty` | The Log nursing sheet: start a timer on a side, or record a finished one | [mobile](trackers/12-nursing-new-empty-mobile.png) | [desktop](trackers/12-nursing-new-empty-desktop.png) |
| `13-nursing-new-error` | Refused in the sheet: neither a side nor an end time | [mobile](trackers/13-nursing-new-error-mobile.png) | [desktop](trackers/13-nursing-new-error-desktop.png) |
| `14-nursing-new-weigh-ins` | Advanced nursing in the sheet: weigh before and after | [mobile](trackers/14-nursing-new-weigh-ins-mobile.png) | [desktop](trackers/14-nursing-new-weigh-ins-desktop.png) |
| `15-nursing-edit-estimate` | The Edit nursing sheet: minutes per side, weigh-ins and the milk estimate | [mobile](trackers/15-nursing-edit-estimate-mobile.png) | [desktop](trackers/15-nursing-edit-estimate-desktop.png) |
| `16-nursing-edit-running` | The Edit nursing sheet for a running timer: no minutes, an end time ends it | [mobile](trackers/16-nursing-edit-running-mobile.png) | [desktop](trackers/16-nursing-edit-running-desktop.png) |
| `17-nursing-second-timer` | A timer started on another device meanwhile: the sheet refuses a second one, with a link to the running one | [mobile](trackers/17-nursing-second-timer-mobile.png) | [desktop](trackers/17-nursing-second-timer-desktop.png) |
| `18-pumping-new-empty` | The Log pumping sheet: the empty form | [mobile](trackers/18-pumping-new-empty-mobile.png) | [desktop](trackers/18-pumping-new-empty-desktop.png) |
| `19-pumping-new-error` | Refused in the sheet: minutes, volume and side missing, each with its message | [mobile](trackers/19-pumping-new-error-mobile.png) | [desktop](trackers/19-pumping-new-error-desktop.png) |
| `20-pumping-new-advanced` | Advanced pumping in the sheet: a volume per side; the total is worked out on save | [mobile](trackers/20-pumping-new-advanced-mobile.png) | [desktop](trackers/20-pumping-new-advanced-desktop.png) |
| `21-pumping-edit` | The Edit pumping sheet: 20 minutes, 70 ml left and 55 ml right | [mobile](trackers/21-pumping-edit-mobile.png) | [desktop](trackers/21-pumping-edit-desktop.png) |
| `22-diaper-new-empty` | The Log a diaper sheet: the kinds | [mobile](trackers/22-diaper-new-empty-mobile.png) | [desktop](trackers/22-diaper-new-empty-desktop.png) |
| `23-diaper-new-error` | Refused in the sheet: no kind chosen | [mobile](trackers/23-diaper-new-error-mobile.png) | [desktop](trackers/23-diaper-new-error-desktop.png) |
| `24-diaper-edit` | The Edit diaper sheet: dirty, with a note | [mobile](trackers/24-diaper-edit-mobile.png) | [desktop](trackers/24-diaper-edit-desktop.png) |
| `25-sleep-new-empty` | The Log sleep page, opened by its address (no link opens it in a sheet): started and ended | [mobile](trackers/25-sleep-new-empty-mobile.png) | [desktop](trackers/25-sleep-new-empty-desktop.png) |
| `26-sleep-edit-finished` | The Edit sleep sheet over the Timeline: an overnight sleep that ended this morning | [mobile](trackers/26-sleep-edit-finished-mobile.png) | [desktop](trackers/26-sleep-edit-finished-desktop.png) |
| `27-sleep-edit-running` | The Edit sleep sheet for a running timer | [mobile](trackers/27-sleep-edit-running-mobile.png) | [desktop](trackers/27-sleep-edit-running-desktop.png) |
| `28-sleep-second-timer` | The Log sleep page (opened by its address) refuses a second sleep timer, with a link to the running one | [mobile](trackers/28-sleep-second-timer-mobile.png) | [desktop](trackers/28-sleep-second-timer-desktop.png) |
| `29-sleep-edit-overrun` | The Edit sleep sheet for a timer over 24 hours: set the end time or delete it | [mobile](trackers/29-sleep-edit-overrun-mobile.png) | [desktop](trackers/29-sleep-edit-overrun-desktop.png) |
| `30-meal-new-empty` | The Log solids sheet: what and reaction | [mobile](trackers/30-meal-new-empty-mobile.png) | [desktop](trackers/30-meal-new-empty-desktop.png) |
| `31-meal-new-error` | Refused in the sheet: what was eaten is required | [mobile](trackers/31-meal-new-error-mobile.png) | [desktop](trackers/31-meal-new-error-desktop.png) |
| `32-meal-edit` | The Edit solids sheet: pureed carrot, liked it | [mobile](trackers/32-meal-edit-mobile.png) | [desktop](trackers/32-meal-edit-desktop.png) |
| `33-meal-edit-long-text` | A 200-character unbroken meal and note stay inside their single-line fields: the sheet does not overflow | [mobile](trackers/33-meal-edit-long-text-mobile.png) | [desktop](trackers/33-meal-edit-long-text-desktop.png) |
| `34-symptom-new-empty` | The Log a symptom sheet: symptom and severity | [mobile](trackers/34-symptom-new-empty-mobile.png) | [desktop](trackers/34-symptom-new-empty-desktop.png) |
| `35-symptom-new-error` | Refused in the sheet: no symptom chosen | [mobile](trackers/35-symptom-new-error-mobile.png) | [desktop](trackers/35-symptom-new-error-desktop.png) |
| `36-symptom-fever-no-temperature` | Fever chosen in the sheet: temperature and method appear and are required | [mobile](trackers/36-symptom-fever-no-temperature-mobile.png) | [desktop](trackers/36-symptom-fever-no-temperature-desktop.png) |
| `37-symptom-fever-filled` | Fever, 38.5 °C, oral, moderate typed in the sheet; the earlier refusal stays until the next save | [mobile](trackers/37-symptom-fever-filled-mobile.png) | [desktop](trackers/37-symptom-fever-filled-desktop.png) |
| `38-symptom-other` | Other in the sheet: a free-text symptom | [mobile](trackers/38-symptom-other-mobile.png) | [desktop](trackers/38-symptom-other-desktop.png) |
| `39-symptom-edit-fever` | The Edit symptom sheet: a fever with its temperature and method | [mobile](trackers/39-symptom-edit-fever-mobile.png) | [desktop](trackers/39-symptom-edit-fever-desktop.png) |
| `40-symptom-edit-fahrenheit` | The same fever in the Edit symptom sheet for a parent who uses °F | [mobile](trackers/40-symptom-edit-fahrenheit-mobile.png) | [desktop](trackers/40-symptom-edit-fahrenheit-desktop.png) |

### timeline

The timeline: ranges, filters, paging, units and errors.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-empty-today` | Nothing logged in the last seven days: the filter is folded, nothing pressed | [mobile](timeline/01-empty-today-mobile.png) | [desktop](timeline/01-empty-today-desktop.png) |
| `02-today` | The last seven days: the filter folded, no chip pressed, the day totals, newest first | [mobile](timeline/02-today-mobile.png) | [desktop](timeline/02-today-desktop.png) |
| `03-two-days` | Two days under their headings; the overnight sleep marks its end | [mobile](timeline/03-two-days-mobile.png) | [desktop](timeline/03-two-days-desktop.png) |
| `04-symptoms-only` | Narrowed to symptoms: fever with temperature, cough, other | [mobile](timeline/04-symptoms-only-mobile.png) | [desktop](timeline/04-symptoms-only-desktop.png) |
| `05-feeding-only` | Narrowed to bottles, nursing and pumping | [mobile](timeline/05-feeding-only-mobile.png) | [desktop](timeline/05-feeding-only-desktop.png) |
| `06-reversed-range` | A reversed range: the message on the field | [mobile](timeline/06-reversed-range-mobile.png) | [desktop](timeline/06-reversed-range-desktop.png) |
| `07-invalid-cursor` | A broken Older link: a message and a way back | [mobile](timeline/07-invalid-cursor-mobile.png) | [desktop](timeline/07-invalid-cursor-desktop.png) |
| `08-two-days-imperial` | The same two days in imperial units | [mobile](timeline/08-two-days-imperial-mobile.png) | [desktop](timeline/08-two-days-imperial-desktop.png) |
| `09-first-page-older` | A full first page (long), with Older at the end; a 200-character meal wraps | [mobile](timeline/09-first-page-older-mobile.png) | [desktop](timeline/09-first-page-older-desktop.png) |
| `10-second-page` | The second page: Back to newest | [mobile](timeline/10-second-page-mobile.png) | [desktop](timeline/10-second-page-desktop.png) |
| `11-caregiver` | A caregiver reads a 2-year-old’s timeline (kid zone Europe/Madrid) | [mobile](timeline/11-caregiver-mobile.png) | [desktop](timeline/11-caregiver-desktop.png) |
| `12-module-off-unticked` | Diapers switched off: its entries are hidden while no chip is pressed | [mobile](timeline/12-module-off-unticked-mobile.png) | [desktop](timeline/12-module-off-unticked-desktop.png) |

### growth

Growth charts, the measurement list and its sheets, both sources and preterm ages.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-ivy-weight-who` | Three measurements over the WHO weight lines, scored newest first | [mobile](growth/01-ivy-weight-who-mobile.png) | [desktop](growth/01-ivy-weight-who-desktop.png) |
| `02-ivy-length-who` | Length or height chart | [mobile](growth/02-ivy-length-who-mobile.png) | [desktop](growth/02-ivy-length-who-desktop.png) |
| `03-ivy-head-who` | Head circumference chart | [mobile](growth/03-ivy-head-who-mobile.png) | [desktop](growth/03-ivy-head-who-desktop.png) |
| `04-ivy-bmi-who` | BMI chart | [mobile](growth/04-ivy-bmi-who-mobile.png) | [desktop](growth/04-ivy-bmi-who-desktop.png) |
| `05-ivy-weight-cdc` | The CDC source: its lines and attribution | [mobile](growth/05-ivy-weight-cdc-mobile.png) | [desktop](growth/05-ivy-weight-cdc-desktop.png) |
| `06-ivy-bmi-cdc-no-table` | CDC has no BMI table under 24 months: points only, rows unscored | [mobile](growth/06-ivy-bmi-cdc-no-table-mobile.png) | [desktop](growth/06-ivy-bmi-cdc-no-table-desktop.png) |
| `07-ivy-imperial` | Pounds and ounces and inches for an imperial parent | [mobile](growth/07-ivy-imperial-mobile.png) | [desktop](growth/07-ivy-imperial-desktop.png) |
| `08-edit-imperial` | The Edit measurement sheet for an imperial parent: it keeps the unit it was typed in (kg and cm); the empty head box shows inches | [mobile](growth/08-edit-imperial-mobile.png) | [desktop](growth/08-edit-imperial-desktop.png) |
| `09-edit` | The Edit measurement sheet over the Growth page: 9.5 kg, 76 cm, a note | [mobile](growth/09-edit-mobile.png) | [desktop](growth/09-edit-desktop.png) |
| `10-edit-delete-confirm` | Delete opened inside the Edit measurement sheet: the confirm step | [mobile](growth/10-edit-delete-confirm-mobile.png) | [desktop](growth/10-edit-delete-confirm-desktop.png) |
| `11-empty` | No measurement yet: the empty card; the chart appears with the first one | [mobile](growth/11-empty-mobile.png) | [desktop](growth/11-empty-desktop.png) |
| `12-new-empty` | The Add a measurement sheet over the empty Growth page: date prefilled to today | [mobile](growth/12-new-empty-mobile.png) | [desktop](growth/12-new-empty-desktop.png) |
| `13-new-nothing-measured` | Refused in the sheet: no measurement typed; the sheet stays open | [mobile](growth/13-new-nothing-measured-mobile.png) | [desktop](growth/13-new-nothing-measured-desktop.png) |
| `14-new-future-date` | Refused in the sheet: a future date, the values kept | [mobile](growth/14-new-future-date-mobile.png) | [desktop](growth/14-new-future-date-desktop.png) |
| `15-new-filled` | Weight, length and head typed in the sheet and the date corrected; the earlier refusal stays until the next save | [mobile](growth/15-new-filled-mobile.png) | [desktop](growth/15-new-filled-desktop.png) |
| `16-leo-preterm-caregiver` | Born at 35 weeks: both ages, plotted at corrected age, seen by a caregiver | [mobile](growth/16-leo-preterm-caregiver-mobile.png) | [desktop](growth/16-leo-preterm-caregiver-desktop.png) |
| `17-before-expected-term` | Born at 30 weeks two weeks ago: before expected term | [mobile](growth/17-before-expected-term-mobile.png) | [desktop](growth/17-before-expected-term-desktop.png) |
| `18-who-head-after-5-unscored` | WHO has no head table after five years: the latest row is unscored; a long note wraps | [mobile](growth/18-who-head-after-5-unscored-mobile.png) | [desktop](growth/18-who-head-after-5-unscored-desktop.png) |
| `19-remy-preterm-guardian` | Born at 32 weeks, 3 months: corrected age for a guardian | [mobile](growth/19-remy-preterm-guardian-mobile.png) | [desktop](growth/19-remy-preterm-guardian-desktop.png) |
| `20-ivy-chart-data-table` | Chart data opened: the percentile lines as a table | [mobile](growth/20-ivy-chart-data-table-mobile.png) | [desktop](growth/20-ivy-chart-data-table-desktop.png) |

### vaccines

Vaccine schedules, dismissals and the vaccination sheets.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-no-schedule-guardian` | No schedule chosen: a guardian gets a link to the settings | [mobile](vaccines/01-no-schedule-guardian-mobile.png) | [desktop](vaccines/01-no-schedule-guardian-desktop.png) |
| `02-us-schedule` | United States at 13 months: overdue, due and upcoming visits, also available, every season, other recorded vaccinations | [mobile](vaccines/02-us-schedule-mobile.png) | [desktop](vaccines/02-us-schedule-desktop.png) |
| `03-us-schedule-about-open` | About this schedule and What is not included opened | [mobile](vaccines/03-us-schedule-about-open-mobile.png) | [desktop](vaccines/03-us-schedule-about-open-desktop.png) |
| `04-line-dismissed` | A guardian dismissed the birth vaccine: its visit is under Completed, with the reason and Undo | [mobile](vaccines/04-line-dismissed-mobile.png) | [desktop](vaccines/04-line-dismissed-desktop.png) |
| `05-dismiss-before-result` | Dismiss older vaccines: says how many it dismissed | [mobile](vaccines/05-dismiss-before-result-mobile.png) | [desktop](vaccines/05-dismiss-before-result-desktop.png) |
| `06-uk-schedule` | United Kingdom for the same kid and doses | [mobile](vaccines/06-uk-schedule-mobile.png) | [desktop](vaccines/06-uk-schedule-desktop.png) |
| `07-retired-schedule` | A stored schedule the app no longer ships reads as no schedule | [mobile](vaccines/07-retired-schedule-mobile.png) | [desktop](vaccines/07-retired-schedule-desktop.png) |
| `08-no-schedule-caregiver` | No schedule: a caregiver gets a sentence, no link | [mobile](vaccines/08-no-schedule-caregiver-mobile.png) | [desktop](vaccines/08-no-schedule-caregiver-desktop.png) |
| `09-caregiver-on-schedule` | A caregiver on a schedule: no dismiss controls | [mobile](vaccines/09-caregiver-on-schedule-mobile.png) | [desktop](vaccines/09-caregiver-on-schedule-desktop.png) |
| `10-new-dose-empty` | The Record a vaccination sheet over the Vaccines page: date, product shortcut, vaccines, lot, product, note | [mobile](vaccines/10-new-dose-empty-mobile.png) | [desktop](vaccines/10-new-dose-empty-desktop.png) |
| `11-new-dose-errors` | Refused in the sheet: no date and no vaccine ticked, each with its message | [mobile](vaccines/11-new-dose-errors-mobile.png) | [desktop](vaccines/11-new-dose-errors-desktop.png) |
| `12-new-dose-from-record-link` | The sheet opened from Record 2-month vaccines: its open vaccines ticked, RSV not | [mobile](vaccines/12-new-dose-from-record-link-mobile.png) | [desktop](vaccines/12-new-dose-from-record-link-desktop.png) |
| `13-edit-administration` | The Edit vaccination sheet: lot, product and note read back | [mobile](vaccines/13-edit-administration-mobile.png) | [desktop](vaccines/13-edit-administration-desktop.png) |
| `14-edit-delete-confirm` | Delete opened inside the Edit vaccination sheet: the confirm step | [mobile](vaccines/14-edit-delete-confirm-mobile.png) | [desktop](vaccines/14-edit-delete-confirm-desktop.png) |
| `15-long-product-on-page` | An 80-character product under Other wraps on the page | [mobile](vaccines/15-long-product-on-page-mobile.png) | [desktop](vaccines/15-long-product-on-page-desktop.png) |
| `16-long-note-edit` | A 200-character note and an 80-character product stay inside their single-line fields in the Edit vaccination sheet | [mobile](vaccines/16-long-note-edit-mobile.png) | [desktop](vaccines/16-long-note-edit-desktop.png) |
| `17-completed-open` | Completed visits opened: given and dismissed lines with Undo | [mobile](vaccines/17-completed-open-mobile.png) | [desktop](vaccines/17-completed-open-desktop.png) |

### medication

Medication courses, doses and their sheets.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-no-courses` | No course yet | [mobile](medication/01-no-courses-mobile.png) | [desktop](medication/01-no-courses-desktop.png) |
| `02-courses` | Fixed times, every N hours and as needed; paused and ended courses; recent doses | [mobile](medication/02-courses-mobile.png) | [desktop](medication/02-courses-desktop.png) |
| `03-ended-courses-open` | The ended course behind its details | [mobile](medication/03-ended-courses-open-mobile.png) | [desktop](medication/03-ended-courses-open-desktop.png) |
| `04-doses-filtered-by-course` | Recent doses filtered to one course | [mobile](medication/04-doses-filtered-by-course-mobile.png) | [desktop](medication/04-doses-filtered-by-course-desktop.png) |
| `05-dose-logged-now` | Log dose now: the course shows the dose just logged | [mobile](medication/05-dose-logged-now-mobile.png) | [desktop](medication/05-dose-logged-now-desktop.png) |
| `06-dose-edit` | The Edit dose sheet over the Medication page: time, amount and note | [mobile](medication/06-dose-edit-mobile.png) | [desktop](medication/06-dose-edit-desktop.png) |
| `07-dose-edit-error` | Refused in the sheet: an 81-character amount, the typed values kept | [mobile](medication/07-dose-edit-error-mobile.png) | [desktop](medication/07-dose-edit-error-desktop.png) |
| `08-dose-delete-confirm` | Delete dose opened inside the Edit dose sheet: the confirm step | [mobile](medication/08-dose-delete-confirm-mobile.png) | [desktop](medication/08-dose-delete-confirm-desktop.png) |
| `09-course-edit` | The Edit course sheet: fixed times 08:00 and 20:00 | [mobile](medication/09-course-edit-mobile.png) | [desktop](medication/09-course-edit-desktop.png) |
| `10-course-delete-confirm` | Delete course opened inside the Edit course sheet: says how many doses go with it | [mobile](medication/10-course-delete-confirm-mobile.png) | [desktop](medication/10-course-delete-confirm-desktop.png) |
| `11-course-edit-every` | The Edit course sheet for an every-8-hours course with a last day | [mobile](medication/11-course-edit-every-mobile.png) | [desktop](medication/11-course-edit-every-desktop.png) |
| `12-new-course-empty` | The Add a course sheet over the empty Medication page: as needed by default | [mobile](medication/12-new-course-empty-mobile.png) | [desktop](medication/12-new-course-empty-desktop.png) |
| `13-new-course-errors` | Refused in the sheet: no name and no dose, each field with its message | [mobile](medication/13-new-course-errors-mobile.png) | [desktop](medication/13-new-course-errors-desktop.png) |
| `14-new-course-fixed-times` | At fixed times in the sheet: the time slots appear; the earlier refusal stays until the next save | [mobile](medication/14-new-course-fixed-times-mobile.png) | [desktop](medication/14-new-course-fixed-times-desktop.png) |
| `15-new-course-every-hours` | Every few hours in the sheet: the interval and the start; the earlier refusal stays until the next save | [mobile](medication/15-new-course-every-hours-mobile.png) | [desktop](medication/15-new-course-every-hours-desktop.png) |
| `16-module-off-guardian` | Medication switched off: the courses and doses are kept but not listed; a guardian gets Open modules | [mobile](medication/16-module-off-guardian-mobile.png) | [desktop](medication/16-module-off-guardian-desktop.png) |
| `17-module-off-caregiver-long-name` | A caregiver with the module off: a note without a link; courses and doses are not listed | [mobile](medication/17-module-off-caregiver-long-name-mobile.png) | [desktop](medication/17-module-off-caregiver-long-name-desktop.png) |

### visits

Medical visits: the list, a visit before and after it happens, cancelled, the delete confirm, its three sheets, the Find a US provider panel (with made-up providers), and visits on Home, the Timeline and a Growth record.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-no-visits` | No visit yet: the sentence and Add a visit | [mobile](visits/01-no-visits-mobile.png) | [desktop](visits/01-no-visits-desktop.png) |
| `02-list` | Upcoming soonest first, with the cancelled visit and its badge; Past newest first | [mobile](visits/02-list-mobile.png) | [desktop](visits/02-list-desktop.png) |
| `03-visit-upcoming` | An upcoming visit: when, doctor and place, reason, the kid’s zone, and Add to calendar | [mobile](visits/03-visit-upcoming-mobile.png) | [desktop](visits/03-visit-upcoming-desktop.png) |
| `04-visit-past-no-outcome` | A past visit with nothing recorded yet: Record the visit | [mobile](visits/04-visit-past-no-outcome-mobile.png) | [desktop](visits/04-visit-past-no-outcome-desktop.png) |
| `05-visit-past-outcome` | A past visit with its notes under After the visit and the three records under Recorded at this visit; no Cancel visit any more | [mobile](visits/05-visit-past-outcome-mobile.png) | [desktop](visits/05-visit-past-outcome-desktop.png) |
| `06-visit-cancelled` | A cancelled visit: the badge, Restore visit, and Add to calendar for the cancelling file | [mobile](visits/06-visit-cancelled-mobile.png) | [desktop](visits/06-visit-cancelled-desktop.png) |
| `07-delete-confirm-linked` | Delete visit opened: what the visit recorded, the course with its logged dose, and Also delete these records ticked | [mobile](visits/07-delete-confirm-linked-mobile.png) | [desktop](visits/07-delete-confirm-linked-desktop.png) |
| `08-delete-confirm-plain` | Delete visit opened on a visit with nothing recorded: one sentence, no checkbox | [mobile](visits/08-delete-confirm-plain-mobile.png) | [desktop](visits/08-delete-confirm-plain-desktop.png) |
| `09-add-sheet` | Add a visit, opened over the list | [mobile](visits/09-add-sheet-mobile.png) | [desktop](visits/09-add-sheet-desktop.png) |
| `10-edit-sheet` | Edit visit: the stored visit, over its page | [mobile](visits/10-edit-sheet-mobile.png) | [desktop](visits/10-edit-sheet-desktop.png) |
| `11-outcome-sheet` | After the visit: notes, and a box for each of Growth, Vaccines and Medication | [mobile](visits/11-outcome-sheet-mobile.png) | [desktop](visits/11-outcome-sheet-desktop.png) |
| `12-outcome-refused` | A save with a too-long lot in vaccine 2: the sheet stays open and the message names its block | [mobile](visits/12-outcome-refused-mobile.png) | [desktop](visits/12-outcome-refused-desktop.png) |
| `13-home-due` | Home’s Due: the course a visit started, then the well-child visit in three days | [mobile](visits/13-home-due-mobile.png) | [desktop](visits/13-home-due-desktop.png) |
| `14-timeline-visits` | The timeline narrowed to Visits over five weeks: one row per visit, the cancelled one marked | [mobile](visits/14-timeline-visits-mobile.png) | [desktop](visits/14-timeline-visits-desktop.png) |
| `15-recorded-at-a-visit` | Edit measurement for a weight taken at a visit: Recorded at a visit links back to it | [mobile](visits/15-recorded-at-a-visit-mobile.png) | [desktop](visits/15-recorded-at-a-visit-desktop.png) |
| `16-module-off` | Medical visits switched off: the visits are kept but not listed; a guardian gets Open modules | [mobile](visits/16-module-off-mobile.png) | [desktop](visits/16-module-off-desktop.png) |
| `17-caregiver` | A caregiver sees the same list and controls (kid zone Europe/Madrid) | [mobile](visits/17-caregiver-mobile.png) | [desktop](visits/17-caregiver-desktop.png) |
| `18-provider-closed` | Add a visit with the provider search on: Find a US provider, closed, above Doctor or clinic | [mobile](visits/18-provider-closed-mobile.png) | [desktop](visits/18-provider-closed-desktop.png) |
| `19-provider-results` | A search for Quill in Washington: the two in-state practices, each with its specialty and address | [mobile](visits/19-provider-results-mobile.png) | [desktop](visits/19-provider-results-desktop.png) |
| `20-provider-picked` | After Use this provider: Doctor or clinic and Place filled in, with the registry line and its NPI | [mobile](visits/20-provider-picked-mobile.png) | [desktop](visits/20-provider-picked-desktop.png) |
| `21-provider-refused` | Search with no last name: the message sits on the field, and no alert above the form | [mobile](visits/21-provider-refused-mobile.png) | [desktop](visits/21-provider-refused-desktop.png) |
| `22-provider-unavailable` | The registry is unavailable: the alert in the panel; the visit can still be typed and saved | [mobile](visits/22-provider-unavailable-mobile.png) | [desktop](visits/22-provider-unavailable-desktop.png) |
| `23-provider-rate-limited` | Too many searches in a minute: the alert in the panel | [mobile](visits/23-provider-rate-limited-mobile.png) | [desktop](visits/23-provider-rate-limited-desktop.png) |
| `24-provider-no-js` | Without JavaScript Search posts the whole form: the Add a visit page again, the results in the open panel | [mobile](visits/24-provider-no-js-mobile.png) | [desktop](visits/24-provider-no-js-desktop.png) |

### milestones

Milestone checklists by age, and the sheets for marks and custom milestones.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-nell-9-months` | Nine months: twelve lists in age order, the current one open and marked | [mobile](milestones/01-nell-9-months-mobile.png) | [desktop](milestones/01-nell-9-months-desktop.png) |
| `02-nell-all-lists-open` | Every list opened (long page) | [mobile](milestones/02-nell-all-lists-open-mobile.png) | [desktop](milestones/02-nell-all-lists-open-desktop.png) |
| `03-one-tap-reached` | One tap on Reached: today’s date shown on the item | [mobile](milestones/03-one-tap-reached-mobile.png) | [desktop](milestones/03-one-tap-reached-desktop.png) |
| `04-already-reached` | An item marked meanwhile on another device: already reached, in its row | [mobile](milestones/04-already-reached-mobile.png) | [desktop](milestones/04-already-reached-desktop.png) |
| `05-otto-4-years-11-months` | 4 years 11 months: 4 years current, 5 years reachable | [mobile](milestones/05-otto-4-years-11-months-mobile.png) | [desktop](milestones/05-otto-4-years-11-months-desktop.png) |
| `06-pia-5th-birthday` | The 5th birthday: no lists, the reached items and the custom rows | [mobile](milestones/06-pia-5th-birthday-mobile.png) | [desktop](milestones/06-pia-5th-birthday-desktop.png) |
| `07-remy-preterm` | Born at 32 weeks, 3 months: both ages, the 2-month list as the next one | [mobile](milestones/07-remy-preterm-mobile.png) | [desktop](milestones/07-remy-preterm-desktop.png) |
| `08-sami-off-guardian` | 30 months with the module off: the lists are not shown; a guardian gets Open modules | [mobile](milestones/08-sami-off-guardian-mobile.png) | [desktop](milestones/08-sami-off-guardian-desktop.png) |
| `09-sami-off-caregiver` | The same for a caregiver: a sentence, no button | [mobile](milestones/09-sami-off-caregiver-mobile.png) | [desktop](milestones/09-sami-off-caregiver-desktop.png) |
| `10-reached-and-custom` | Items reached with a date, Your milestones with a 200-character unbroken text | [mobile](milestones/10-reached-and-custom-mobile.png) | [desktop](milestones/10-reached-and-custom-desktop.png) |
| `11-mark-with-date` | The Mark as reached sheet over the list: choose a date and a note | [mobile](milestones/11-mark-with-date-mobile.png) | [desktop](milestones/11-mark-with-date-desktop.png) |
| `12-mark-future-date` | Refused in the sheet: a future date | [mobile](milestones/12-mark-future-date-mobile.png) | [desktop](milestones/12-mark-future-date-desktop.png) |
| `13-new-custom` | The Add a milestone sheet: text, date, note | [mobile](milestones/13-new-custom-mobile.png) | [desktop](milestones/13-new-custom-desktop.png) |
| `14-new-custom-201-chars` | Refused in the sheet: 201 characters | [mobile](milestones/14-new-custom-201-chars-mobile.png) | [desktop](milestones/14-new-custom-201-chars-desktop.png) |
| `15-edit-item-mark` | The Edit milestone sheet: a catalogue item’s date and note | [mobile](milestones/15-edit-item-mark-mobile.png) | [desktop](milestones/15-edit-item-mark-desktop.png) |
| `16-undo-reached-confirm` | Undo reached opened inside the sheet: the confirm step | [mobile](milestones/16-undo-reached-confirm-mobile.png) | [desktop](milestones/16-undo-reached-confirm-desktop.png) |
| `17-edit-custom-delete-confirm` | The Edit milestone sheet for a custom milestone, delete opened | [mobile](milestones/17-edit-custom-delete-confirm-mobile.png) | [desktop](milestones/17-edit-custom-delete-confirm-desktop.png) |

### export

The PDF export page and its refusals. The PDF itself (POST /kids/[kid]/export/pdf) is a download, not a page: nothing is captured for it.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-default` | Export PDF: the last 30 days, every module ticked | [mobile](export/01-default-mobile.png) | [desktop](export/01-default-desktop.png) |
| `02-module-switched-off` | A switched-off module sits unticked under its own sub-heading | [mobile](export/02-module-switched-off-mobile.png) | [desktop](export/02-module-switched-off-desktop.png) |
| `03-no-module-error` | Every module unticked: the message, the typed dates kept | [mobile](export/03-no-module-error-mobile.png) | [desktop](export/03-no-module-error-desktop.png) |
| `04-range-too-long` | A 95-day range: the message on To | [mobile](export/04-range-too-long-mobile.png) | [desktop](export/04-range-too-long-desktop.png) |
| `05-from-error` | A refused From date, as the redirect after a bad POST shows it | [mobile](export/05-from-error-mobile.png) | [desktop](export/05-from-error-desktop.png) |
| `06-busy` | The API is busy: try again in a moment, the same choices kept | [mobile](export/06-busy-mobile.png) | [desktop](export/06-busy-desktop.png) |
| `07-caregiver` | A caregiver can export (2-year-old in Europe/Madrid) | [mobile](export/07-caregiver-mobile.png) | [desktop](export/07-caregiver-desktop.png) |
| `08-no-grant-404` | A parent without a grant gets the 404 page | [mobile](export/08-no-grant-404-mobile.png) | [desktop](export/08-no-grant-404-desktop.png) |

### kid-admin

Guardian pages: modules, child profile, edit details, access and the add-a-child form, with the caregiver 404s.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-modules-under-12-months` | Modules for a 4-month-old: each with its default for the age | [mobile](kid-admin/01-modules-under-12-months-mobile.png) | [desktop](kid-admin/01-modules-under-12-months-desktop.png) |
| `02-modules-saved-two-off` | Pumping and Solids turned off and saved | [mobile](kid-admin/02-modules-saved-two-off-mobile.png) | [desktop](kid-admin/02-modules-saved-two-off-desktop.png) |
| `03-home-with-modules-off` | The kid home without the Pumping and Solids tiles | [mobile](kid-admin/03-home-with-modules-off-mobile.png) | [desktop](kid-admin/03-home-with-modules-off-desktop.png) |
| `04-modules-caregiver-404` | A caregiver gets the 404 page on Modules | [mobile](kid-admin/04-modules-caregiver-404-mobile.png) | [desktop](kid-admin/04-modules-caregiver-404-desktop.png) |
| `05-modules-24-plus` | Modules for a 2-year-old: the baby trackers off by default | [mobile](kid-admin/05-modules-24-plus-mobile.png) | [desktop](kid-admin/05-modules-24-plus-desktop.png) |
| `06-settings` | Edit details: name, birth date, time zone, then sex, born early, growth source, schedule and overdue minutes | [mobile](kid-admin/06-settings-mobile.png) | [desktop](kid-admin/06-settings-desktop.png) |
| `07-settings-overdue-out-of-range` | Refused: 2 overdue minutes, outside 5 to 1440 | [mobile](kid-admin/07-settings-overdue-out-of-range-mobile.png) | [desktop](kid-admin/07-settings-overdue-out-of-range-desktop.png) |
| `08-settings-delete-name-mismatch` | Delete needs the exact name and the tick | [mobile](kid-admin/08-settings-delete-name-mismatch-mobile.png) | [desktop](kid-admin/08-settings-delete-name-mismatch-desktop.png) |
| `09-settings-caregiver-404` | A caregiver gets the 404 page on Settings | [mobile](kid-admin/09-settings-caregiver-404-mobile.png) | [desktop](kid-admin/09-settings-caregiver-404-desktop.png) |
| `10-settings-born-early` | Settings of a kid born at 35 weeks 2 days, Europe/Madrid | [mobile](kid-admin/10-settings-born-early-mobile.png) | [desktop](kid-admin/10-settings-born-early-desktop.png) |
| `11-access-sole-guardian` | Access: the only guardian, and the add form | [mobile](kid-admin/11-access-sole-guardian-mobile.png) | [desktop](kid-admin/11-access-sole-guardian-desktop.png) |
| `12-access-last-guardian` | The other guardian left while the page was open: the only guardian cannot leave | [mobile](kid-admin/12-access-last-guardian-mobile.png) | [desktop](kid-admin/12-access-last-guardian-desktop.png) |
| `13-access-unknown-username` | Add a person: no active account has that username | [mobile](kid-admin/13-access-unknown-username-mobile.png) | [desktop](kid-admin/13-access-unknown-username-desktop.png) |
| `14-access-caregiver-added` | Dan added as a caregiver: Make guardian and Remove access; the form is empty again, with Caregiver chosen | [mobile](kid-admin/14-access-caregiver-added-mobile.png) | [desktop](kid-admin/14-access-caregiver-added-desktop.png) |
| `15-access-caregiver-404` | A caregiver gets the 404 page on Access | [mobile](kid-admin/15-access-caregiver-404-mobile.png) | [desktop](kid-admin/15-access-caregiver-404-desktop.png) |
| `16-access-guardian-and-caregiver` | A guardian and a caregiver | [mobile](kid-admin/16-access-guardian-and-caregiver-mobile.png) | [desktop](kid-admin/16-access-guardian-and-caregiver-desktop.png) |
| `17-new-kid-empty` | Add a child: the time zone defaults to the device’s | [mobile](kid-admin/17-new-kid-empty-mobile.png) | [desktop](kid-admin/17-new-kid-empty-desktop.png) |
| `18-new-kid-errors` | Refused: name, birth date and sex required | [mobile](kid-admin/18-new-kid-errors-mobile.png) | [desktop](kid-admin/18-new-kid-errors-desktop.png) |
| `19-new-kid-born-early` | Born early ticked: weeks and days appear; the earlier refusals stay on screen until the next save | [mobile](kid-admin/19-new-kid-born-early-mobile.png) | [desktop](kid-admin/19-new-kid-born-early-desktop.png) |
| `20-long-kid-name-home` | A 64-character unbroken kid name: the header switcher cuts it off at the space it has | [mobile](kid-admin/20-long-kid-name-home-mobile.png) | [desktop](kid-admin/20-long-kid-name-home-desktop.png) |
| `21-profile-guardian` | Child profile: details, settings shortcuts, people with access and the delete entry | [mobile](kid-admin/21-profile-guardian-mobile.png) | [desktop](kid-admin/21-profile-guardian-desktop.png) |
| `22-profile-caregiver-404` | A caregiver gets the 404 page on the Child profile | [mobile](kid-admin/22-profile-caregiver-404-mobile.png) | [desktop](kid-admin/22-profile-caregiver-404-desktop.png) |

### account

Account: password, details, units, signed-in devices and children.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-account` | Account: Change password, Details with the name and the units, signed-in devices, children and Notifications | [mobile](account/01-account-mobile.png) | [desktop](account/01-account-desktop.png) |
| `02-units-imperial-saved` | Imperial units saved | [mobile](account/02-units-imperial-saved-mobile.png) | [desktop](account/02-units-imperial-saved-desktop.png) |
| `03-display-name-blank` | Refused: a blank display name | [mobile](account/03-display-name-blank-mobile.png) | [desktop](account/03-display-name-blank-desktop.png) |
| `04-password-mismatch` | New password and confirmation differ (checked in the browser) | [mobile](account/04-password-mismatch-mobile.png) | [desktop](account/04-password-mismatch-desktop.png) |
| `05-wrong-current-password` | Refused: a wrong current password | [mobile](account/05-wrong-current-password-mobile.png) | [desktop](account/05-wrong-current-password-desktop.png) |
| `06-password-changed` | Password changed: the message, and the fields empty again; the list of devices follows at the next visit | [mobile](account/06-password-changed-mobile.png) | [desktop](account/06-password-changed-desktop.png) |

### notifications

Web Push devices and ntfy, under every server configuration.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-nothing-on` | Web Push and ntfy configured, nothing turned on yet | [mobile](notifications/01-nothing-on-mobile.png) | [desktop](notifications/01-nothing-on-desktop.png) |
| `02-permission-blocked` | The browser denies the permission: how to allow it | [mobile](notifications/02-permission-blocked-mobile.png) | [desktop](notifications/02-permission-blocked-desktop.png) |
| `03-ntfy-on` | ntfy on: the server, the topic (frozen), the kids to remind about; the blocked-notifications message from the previous shot is still shown | [mobile](notifications/03-ntfy-on-mobile.png) | [desktop](notifications/03-ntfy-on-desktop.png) |
| `04-ntfy-new-topic-confirm` | New topic opened: the confirm step; the blocked-notifications message from the previous shot is still shown | [mobile](notifications/04-ntfy-new-topic-confirm-mobile.png) | [desktop](notifications/04-ntfy-new-topic-confirm-desktop.png) |
| `05-other-devices` | Two devices registered elsewhere, with their names and when they were added | [mobile](notifications/05-other-devices-mobile.png) | [desktop](notifications/05-other-devices-desktop.png) |
| `06-this-device` | This device registered: its name and kids are editable | [mobile](notifications/06-this-device-mobile.png) | [desktop](notifications/06-this-device-desktop.png) |
| `07-web-push-off` | Web Push not configured on the server: devices listed, ntfy still on | [mobile](notifications/07-web-push-off-mobile.png) | [desktop](notifications/07-web-push-off-desktop.png) |
| `08-ntfy-off-stale-topic` | ntfy not configured but a topic is stored: remove it | [mobile](notifications/08-ntfy-off-stale-topic-mobile.png) | [desktop](notifications/08-ntfy-off-stale-topic-desktop.png) |
| `09-both-off` | Neither channel configured on the server | [mobile](notifications/09-both-off-mobile.png) | [desktop](notifications/09-both-off-desktop.png) |
| `10-iphone-add-to-home-screen` | iPhone Safari: add the app to the Home Screen first | [mobile](notifications/10-iphone-add-to-home-screen-mobile.png) | [desktop](notifications/10-iphone-add-to-home-screen-desktop.png) |

### admin

The admin’s parents panel.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-parents` | Parents: Create parent, every account with its status, no kid data | [mobile](admin/01-parents-mobile.png) | [desktop](admin/01-parents-desktop.png) |
| `02-add-malformed-username` | Refused: a malformed username | [mobile](admin/02-add-malformed-username-mobile.png) | [desktop](admin/02-add-malformed-username-desktop.png) |
| `03-add-duplicate-username` | Refused: a username already taken | [mobile](admin/03-add-duplicate-username-mobile.png) | [desktop](admin/03-add-duplicate-username-desktop.png) |
| `04-invite-link` | Parent created: the 72-hour invite link shown once in a sheet, with Copy link | [mobile](admin/04-invite-link-mobile.png) | [desktop](admin/04-invite-link-desktop.png) |
| `05-reset-link` | A reset link for a parent with a password lasts 1 hour | [mobile](admin/05-reset-link-mobile.png) | [desktop](admin/05-reset-link-desktop.png) |
| `06-disable-sole-guardian-refused` | Disabling the only guardian of a child is refused | [mobile](admin/06-disable-sole-guardian-refused-mobile.png) | [desktop](admin/06-disable-sole-guardian-refused-desktop.png) |
| `07-parent-disabled` | Dan disabled: Enable offered | [mobile](admin/07-parent-disabled-mobile.png) | [desktop](admin/07-parent-disabled-desktop.png) |
| `08-unlink-confirm` | A linked parent: the Single sign-on badge, and Unlink with what it does | [mobile](admin/08-unlink-confirm-mobile.png) | [desktop](admin/08-unlink-confirm-desktop.png) |
| `09-unlinked` | Unlinked: their sessions and notification devices are gone; the badge is gone | [mobile](admin/09-unlinked-mobile.png) | [desktop](admin/09-unlinked-desktop.png) |

### errors

The 404 and 503 pages.

| Shot | What it shows | Mobile | Desktop |
|---|---|---|---|
| `01-404-unknown-kid` | An unknown kid (or one without a grant): the 404 page, outside the app shell | [mobile](errors/01-404-unknown-kid-mobile.png) | [desktop](errors/01-404-unknown-kid-desktop.png) |
| `02-404-unknown-path` | A path that does not exist | [mobile](errors/02-404-unknown-path-mobile.png) | [desktop](errors/02-404-unknown-path-desktop.png) |
| `03-404-parent-on-admin` | A parent on /admin/*: the 404 page | [mobile](errors/03-404-parent-on-admin-mobile.png) | [desktop](errors/03-404-parent-on-admin-desktop.png) |
| `04-503-api-unavailable` | The API is down, unavailable or slow: the 503 page, the session kept | [mobile](errors/04-503-api-unavailable-mobile.png) | [desktop](errors/04-503-api-unavailable-desktop.png) |

## Not captured

- **export-pdf**: the PDF is streamed as a download by `POST /kids/[kid]/export/pdf`; it is not a page.
- Endpoints that are not pages: `/healthz`, `/healthz/api`, `/healthz/reminders`, `/account/notifications/subscribe`, `/logout` (a POST that lands on the sign-in page, `auth/01`).
- The generic “Something went wrong” error page: nothing in the app causes one on request.
- The browser’s own notification permission prompt and a real push subscription: the headless browser cannot subscribe; “This device” is shown by registering a made-up device and setting its device cookie.
- The “browser cannot receive notifications” message: it needs a browser without Web Push.
- **visits calendar**: `GET /kids/[kid]/visits/[visit]/calendar` is an .ics download, not a page; the form that asks for it is on `visits/03`.
- Install / PWA prompts: the app shows no install UI of its own.
- Caps that need hundreds of rows (the 21st medication course, the 501st vaccination): the same field-message pattern as the errors shown.
- Deleting a kid, an entry, a course, a dose or a visit: each lands on a page already shown; the confirm steps are captured.
- JavaScript off and dark mode: out of scope by decision, except `visits/24-provider-no-js`, the provider search results as a browser without JavaScript gets them.
