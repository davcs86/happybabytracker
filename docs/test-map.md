# Test map

Every test of the legacy suite at `eed1177` and where it went in the port (Phase 6). Task B10 owns this file; each
task fills its own section.

## UI (B9)

The legacy UI's 42 end-to-end spec files (`ui/e2e/*.spec.ts`) and 50 unit test files (`ui/src/**/*.test.ts`), read
with `git show eed1177:ui/...`. Each is one of:

- **ported**: moved, with the file it went to (Task B9 or B9b);
- **ported in part, rest pending**: the tests named moved; the others are not ported yet, and wait for the follow-up
  port (`B9c`). None is dropped: each still holds against the legacy UI's behaviour, which the port keeps;
- **replaced**: the kit, the API or the adapter does that work now, and the test that covers it is named.

Paths under `ui/` are this repository's; `kit:` paths are homelab-tenant-kit `v1.4.0`'s: `ui/packages/tenant-kit-server/tests/`
(`kit-server:`), `ui/packages/tenant-kit-ui/tests/` (`kit-ui:`), and the kit-owned end-to-end specs it generates here
(`ui/e2e/*.spec.ts` with the kit header).

The legacy end-to-end specs ran against a stub API (`ui/e2e/stub-api.ts`), seeded with fixed people and children. The
ports run on the kit harness against the API built from the same commit: each test makes its own parents (the admin's
CreateParent, then the invite's RedeemLink through `/invite/<token>`) and children (`ui/e2e/hbt.ts`), and reads back
through the pages instead of the stub's request log. `ui/e2e/pages.spec.ts` opens every page a parent reaches with
axe, so each page's RPCs run through the adapter at least once.

The unit tests run on Playwright's runner through `ui/e2e/unit/vitest.ts` (vitest's `describe`, `it`, `it.each`,
`vi.fn`, a fixed `Date` and the mock matchers): the kit's CI job runs `pnpm test:e2e` and no unit runner.

### End-to-end (42)

| Legacy file | Disposition | Where, and notes |
|---|---|---|
| `access.spec.ts` | ported, replaced | `ui/e2e/access.spec.ts`, all 21 (B9b's four, now with the disabled and blank usernames, the only-guardian note, Make … a caregiver, and the caregiver view's controls; B9c the other 17). The legacy stub's request log is read back through the guardian's Access page (a grant left or kept). Remapped: the caregiver view's only buttons are its own and Home's timers (Sleep, Tummy time: B9b's Home; the legacy seed's child showed none). Replaced: the stub's `leave_unavailable`, `leave_rate_limited` and `leave_forbidden` scenarios ("a failed leave shows its message in the open panel", "a forbidden leave is the same 404 page …" with and without JavaScript, "an unreachable API shows the failure …", "a rate-limited leave shows the generic failure"), which the real API cannot be made to give → `ui/e2e/unit/routes/kid-leave.spec.ts` on the leave action (the panel shows the action's answer the same way with or without JavaScript). |
| `account.spec.ts` | ported, replaced | `ui/e2e/account-sections.spec.ts`: "units and display name persist", "a blank display name is refused on its field", "sign out another session", plus the sections' no-JS posting (B9b); "a device shows the name it signed in with …" and "Sign out all other devices asks first …" (B9c; the other sessions are real sign-ins, read back by their browsers landing on `/login`). The five password tests are the kit's account page: `ui/e2e/account.spec.ts` and `nojs.spec.ts` (kit-owned) and `kit-server: auth.test.ts`; "the password card says when it changed" has no kit counterpart (the kit's card shows no date: a difference listed in the pull request). B9e: "a session made by redeeming a link carries the device label a sign-in gets" (owner, 2026-12-16; `invites_test.go` `TestRedeemLinkListsTheDeviceLabel`). |
| `admin.spec.ts` | ported | `ui/e2e/admin.spec.ts`, all 10: the list (with B9c's check that a parent's child's name never shows), create with its once-shown link and copy, duplicate and malformed usernames, the reset link (1 hour) and the invite link (72 hours), the sole-guardian refusal, disable and enable, last active / no recent sign-in / the waiting link line, the footnote, both no-JS tests. |
| `drawer-profile.spec.ts` | ported | `ui/e2e/drawer-profile.spec.ts`, all 8 (B9c-3), on B9c-2's `ui/src/lib/drawer.ts` glob fix. The two pinned at B9c-3 pass since kit v1.4.2: "a settings row opens Edit details with its field focused" (the row's `data-drawer-focus`, the kit's FormSheet `initialFocus`) and "Undo takes back an added person, a role change and a removal" (the kit's toaster stays clickable above a sheet). |
| `drawer.spec.ts` | ported | `ui/e2e/drawer.spec.ts` (B9c), all 7, over the growth list's Add measurement. The sheet machinery is the kit's (`kit-ui: patterns.browser.test.ts` "DrawerHost and FormSheet"); the app's sheet routes are `ui/src/lib/drawer.ts`, the tracker sheets matched by hand (the kit's `drawerRoutes` refuses a matcher, kit v1.4.2). |
| `export.spec.ts` | ported, replaced | `ui/e2e/records.spec.ts` "export: submitting downloads the PDF named by its dates" and `ui/e2e/export.spec.ts` (B9c), the other 10. "a direct POST streams the PDF with its headers" → `scripts/contract-smoke.sh` ("the UI's PDF export is an attachment named by its two dates, no-store") and `ui/e2e/unit/server/hbt-api.spec.ts` ("serves the PDF as the legacy attachment …"). Remapped: the stub's PDF listed the modules it was sent, the API's does not, so which modules a form sends ("… with exactly the ticked modules", "ticking the switched-off module sends it") is `ui/e2e/unit/server/export-form.spec.ts` ("reads the range and the modules", "normalises the order …") with `api/internal/service/kidapi/export_test.go` `TestExportModuleFilter` and `TestExportSwitchedOffModule`, the e2e downloading with the box ticked; "a busy API …" needs the API's render slots full, so the API's answer is `TestExportBusy` and the e2e reads the page it lands back on; "the admin is redirected" signs in the run's admin. |
| `growth-forms.spec.ts` | ported | `ui/e2e/records.spec.ts` "growth: create with kilograms and centimetres …" and `ui/e2e/growth-forms.spec.ts` (B9c): that test's second half ("a head alone lands on the head chart, and the units start metric") and the other 14. What a save sent is read back through the pages (the bodies are `ui/e2e/unit/server/growth-form.spec.ts`'s; the settings save's full set is `ui/e2e/unit/server/kid-form.spec.ts`'s); the imperial parent is a parent of its own (units are the account's, set through `/account/profile`). Added: "a measurement gone under an open edit form or an open delete confirm is the 404 page". |
| `growth.spec.ts` | ported | `ui/e2e/growth.spec.ts` (B9c), all 20 on the real WHO and CDC tables (scores checked by their shape, as before). The first test's assertion that the shell's Growth tab is current on the child's growth page is its own test, passing since kit v1.4.2: the tab's `match` (`/kids/*/growth`, `ui/src/lib/nav.ts`) makes it current outside its href `/growth`. The units switch reads the account's units on `/account/profile` (B9b's Details section). |
| `home.spec.ts` | ported, remapped in part | `ui/e2e/home.spec.ts` (B9c), all 38, each child made at the legacy fixture's age (under a year, 13 months, past two in Madrid, born early) and its rows logged through the forms. Remapped: "Due shows a medication entry with its time, then overdue as text, then drops it" moved the stub's clock; against the real API the three states are three courses (ten minutes ahead, two minutes past inside the child's five, seven past). "Due shows at most three visits …" used the stub's `home_due_many` schedule; it is a child past two on the API's US schedule (`api/internal/vaccines/data/us.csv`), and the vaccine lines throughout are that schedule's. "Today shows the day in the parent's units" is two tests (the day under a shared parent; the fl oz line, "Today follows the parent's volume unit", under a parent of its own). "/timeline …" and "/growth …" are one parametrised test; their end, the Timeline and Growth entries current on the child's page, is "the … entry is current on the child's … page", for each (kit v1.4.2's NavEntry.match). "a baby born early …": the bell and the role badge it kept on screen are not in the kit's header (B9, the kit owns the shell); the selector is checked on screen instead. Request-log checks ("the tap posted once", the caregiver's module post) read back through the pages. |
| `invite.spec.ts` | ported in part, rest pending | "a malformed link …" → `ui/e2e/links.spec.ts` (B9); redeeming with a password is every parent spec's first step (`ui/e2e/hbt.ts` `signedInParent`); the invite page's headers and username → `scripts/contract-smoke.sh`. A used, expired, disabled and reset-kind link: pending. |
| `kids.spec.ts` | ported, replaced | `ui/e2e/kids.spec.ts`, 27 of 28 (B9b four, B9c 23). Read back through the settings page after a reload instead of the stub's PATCH bodies; the schedules are the API's shipped ones (`api/internal/vaccines/data`: mx, uk, us); the Today bar is the kit's native `<progress>` (its `value`, not `aria-valuenow`); the remembered-kid cookie is not `Secure` on the harness's plain-http origin. Replaced: "a retired stored schedule stays selected and kept on save …" cannot be set up against the real API (it ships no retired schedule and refuses an unknown one; only an import or a catalogue change leaves one stored): the API's rule is `api/internal/service/kidapi` `TestRetiredSchemaNeverBlocksAKidEdit`; the select's extra option (`KidForm.svelte`) has no test. |
| `login.spec.ts` | replaced, ported | `/login` is the kit's: `ui/e2e/auth.spec.ts`, `nojs.spec.ts`, `sso.spec.ts` (kit-owned), `kit-server: auth.test.ts`. "next is honoured" and "next=… is ignored" → `ui/e2e/landing.spec.ts` ("a page asked for while signed out opens after sign-in", "a reminder's deep link …") on the kit's own `next` (kit v1.4.2, `kit-server: safeReturnTo`). "the admin lands on /admin/parents …" → `ui/e2e/landing.spec.ts`, skipped, a kit gap: the kit's harness `signIn` (`ui/e2e/env.ts`) expects every sign-in to land on `/`, and its person is the run's only admin; `ui.e2e_role` cannot name parent while no role holds `tenantkit_users:manage`, since the harness would then make no admin. It flips once the harness makes an admin account of its own, or its `signIn` accepts the tenant's landing. |
| `logout.spec.ts` | replaced, ported | `ui/e2e/auth.spec.ts` (kit-owned) and `kit-server: auth.test.ts`; "the admin is kept inside /admin/" → `ui/e2e/landing.spec.ts` ("the admin is sent from a parent's page to the parents list"). |
| `medication.spec.ts` | ported | `ui/e2e/medication.spec.ts` (B9c), all 51. Remapped: the stub's request log is gone, so what a save sent is read back through the pages (the exact bodies are `ui/e2e/unit/server/medication-form.spec.ts`'s); the stub's clock is gone, so "lists the active courses …" sets its times relative to now and its "following the clock" half is `api/internal/schedule` `TestNext`; the phone-width tests run at 390 px (`test.use`), the legacy suite's phone project. The "gone under an open form or confirm" tests need B9c's `savedAs` 404 fix (`ui/e2e/sheet-failures.spec.ts`). |
| `milestones.spec.ts` | ported | `ui/e2e/milestones.spec.ts` (B9c), all 26, on the CDC catalog's real items (`api/internal/milestones/data/cdc.csv`) for the stub's made-up ones; children are born the right time ago ("at 5 months" is born 62 days earlier instead of moving the clock). Remapped: the retired row of "a kid at 4 years 11 months" needs an item the shipped catalog retires and it retires none, so that half is `api/internal/service/kidapi/milestones_test.go` `TestRetiredRowListed`; the judgement-word check leaves out the catalog's row texts. Added: "a milestone gone under an open edit form or an open undo confirm is the 404 page". |
| `notifications.spec.ts` | ported, not ported (harness) | `ui/e2e/notifications.spec.ts`, 20 of 25, with Web Push (fake endpoints, `HBT_ALLOW_FAKE_PUSH`) and ntfy on in the harness (`scripts/smoke-contract.sh` `SMOKE_ENV`, B9c): every "Web Push on" test, ntfy on, and the no-JS test. The stub's request log is read back through the browser's requests to the subscribe route, the device cookie and the page after a reload. Not ported, because one harness run has Web Push and ntfy either on or off: "the sign-out note shows once with ntfy off", "Web Push off: the sentence shows, …", ntfy "absent while ntfy is off", "off with a topic stored earlier …" and the no-JS "a topic stored earlier while ntfy is off can be removed"; the API's side is `api/internal/service/notifications_test.go` `TestPushOff`, `TestNtfyOff`, `TestNtfyOffDeletesTopicAndOptins`, the subscribe route's 409 is `ui/e2e/unit/routes/notifications-subscribe.spec.ts`; the off pages' rendering has no test (B9c report). |
| `profile.spec.ts` | ported | `ui/e2e/profile.spec.ts`, all 5 (B9c). "Edit details and Manage access open sheets …" needs B9c-2's `ui/src/lib/drawer.ts` fix (the glob's `[kid]` read as a character class: no record page opened in a sheet). |
| `pwa.spec.ts` | ported | `ui/e2e/pwa.spec.ts` (B9), all four tests. |
| `reset.spec.ts` | ported, remapped | `ui/e2e/reset.spec.ts` (B9c): a reset link from the admin's New reset link sets a password that then signs in; the form's short password (16 characters, owner 2026-12-16; was 12) and mismatch; an invite opened as a reset. Remapped: "a reset link that is expired" → a spent link (the API answers both not found; expiry is `api/internal/service/invites_test.go` `TestTokenRefusals`). The malformed case → `ui/e2e/links.spec.ts` (B9). |
| `service-worker.spec.ts` | ported | `ui/e2e/service-worker.spec.ts` (B9), every test. |
| `shell.spec.ts` | ported in part, replaced, rest pending | B9's `ui/e2e/areas.spec.ts` and `targets.spec.ts`; the admin's confinement → `ui/e2e/landing.spec.ts`. "a foreign host gets 400": replaced by the kit's origin guard and the fixed `ORIGIN` (owner, 2026-12-16). The tab bar, More, side navigation and child switcher with a child: pending. |
| `sso-invite.spec.ts` | ported, remapped, not ported | `ui/e2e/sso-invite.spec.ts` (B9c, B9e) on the kit's tenant SSO purpose and the kit's stub provider, under the harness's AUTH_MODE both, with the confirmation step restored (B9e, owner 2026-12-16). Ported: "oidc offers only SSO, re-authenticates, confirms, and signs the invitee in" and "both: single sign-on completes the invite too" (as "single sign-on finishes the invite": prompt=login and max_age=1, the confirmation, the pending cookie's attributes, the kit's session cookie on 30 days, the device label, a later SSO sign-in), "both offers both; the password path still works", "Cancel returns to the invite page …", "a second Confirm with the same cookie …", "Confirm without the pending cookie …", the invite reissued, used by password, or its parent disabled between the start and Confirm, "a reset token started as an invite stops …", "no preferred_username gives the fallback label", "an SSO account linked to someone else is refused at Confirm", the no-JS test, and axe on the invite page, the confirmation, the empty confirm page and a refusal, light and dark. Remapped: "a 300-character label with markup …" → 255 bytes (the kit refuses a longer preferred_username at its callback, `relying-party` MAX_CLAIM_BYTES), cut to 64 and escaped as before; "GET /auth/confirm has nothing to confirm" → "the confirm page without an answer …" (`/invite/<token>/confirm`); and "the provider's answer opens once" added for the kit's claims cookie. Ported at kit v1.4.2: "an auth_time 120 s before the start does not complete at the callback" → "a sign-in at the provider from before the start does not complete" (the stub provider's `authTimeAgo`, back to the confirm page as `sso=failed`). Not ported: "an auth_time missing does not complete" (the stub provider always sends one: `kit-server` relying party's auth_time check); "it expires" (no clock to move: `TestTokenRefusals`); the oidc-only and local-only pages, "Confirm after the app turned single sign-on off", "the reset page in oidc …", "a password post … in oidc is turned off" ×2 and their axe tests (one AUTH_MODE per harness run: `invites_test.go` `TestRedeemSSOModes`, `TestPasswordRedeemRefusedInOIDCLeavesTheTokenUsable`, `TestSSOValidationOrder`). |
| `sso-link.spec.ts` | replaced, rest pending | Linking is the kit's `/account` (`ui/e2e/sso.spec.ts`, kit-owned). The admin's unlink of a parent (B6's `UnlinkParent`): pending. |
| `sso-login.spec.ts` | replaced, ported | B9's `ui/e2e/areas.spec.ts` (referrer policy); the provider sign-in → `ui/e2e/sso.spec.ts` and `kit-server: oidc.test.ts`. "an admin linked by SSO lands on /admin/parents": with `login.spec.ts`'s admin landing, a kit gap (the harness's `signIn` lands on `/`). |
| `stub-export.spec.ts` | replaced | The stub is gone: its routes stood in for the Go API, whose behaviour is now tested in Go (`api/internal/service/kidapi/*_test.go`, B7; the RPC matrix, B10) and whose contract with the UI is the adapter's (`ui/e2e/unit/server/hbt-api.spec.ts`) and the kit-harness specs against the real API. |
| `stub-growth.spec.ts` | replaced | As `stub-export.spec.ts`. |
| `stub-medication.spec.ts` | replaced | As `stub-export.spec.ts`. |
| `stub-milestones.spec.ts` | replaced | As `stub-export.spec.ts`. |
| `stub-notifications.spec.ts` | replaced | As `stub-export.spec.ts`; B6's notification RPCs are `api/internal/service/notifications_test.go`. |
| `stub-providers.spec.ts` | replaced | As `stub-export.spec.ts`; `api/internal/service/catalog_test.go`. |
| `stub-sso.spec.ts` | replaced | As `stub-export.spec.ts`; the REST SSO routes are the kit's (§4.2) and B8's `api/internal/service/invites_test.go`. |
| `stub-trackers.spec.ts` | replaced | As `stub-export.spec.ts`. |
| `stub-vaccines.spec.ts` | replaced | As `stub-export.spec.ts`. |
| `stub-visits.spec.ts` | replaced | As `stub-export.spec.ts`. |
| `theme.spec.ts` | ported | `ui/e2e/theme-choice.spec.ts` (B9); the cookie is the kit's `tenantkit_theme`. |
| `timeline.spec.ts` | ported | `ui/e2e/timeline.spec.ts` (B9c), all 24, the stub's seeded rows logged through the forms' plain posts; the caregiver's child is in Madrid as the legacy Leo. "a row opens its edit page …" also covers the trackers' rows (`ui/e2e/trackers.spec.ts` lands every case on its day). |
| `trackers.spec.ts` | ported, remapped in part | `ui/e2e/trackers.spec.ts`: B9b's six create, edit and delete cases, "a volume is typed in ounces …" and "a second sleep timer …"; the rest (B9c), every test and every loop case, reading back through the edit forms (fields and hidden originals) and the timeline rows where the legacy read the stub's rows and request bodies: that an edit sends only what changed is `ui/e2e/unit/server/entry-submit.spec.ts` (sendOnlyChanged), and here what was not changed reads back as it was. A seed the form cannot make is made the way the app makes it (seconds off the minute: a nursing timer ended from the home). "a stale entry is the 404 page, also when it vanishes under an open form" is two tests; the vanishing half runs on B9c-2's `savedAs` 404 fix (`ui/e2e/sheet-failures.spec.ts`), which shows the 404 page again instead of the failedSave toast (owner decision). Remapped: "a nursing edit opened while the timer ran keeps the fresh form when the next save finds the API down" (with and without JavaScript) needed the stub's outage scenario; the harness's API stays up for every test (it stops only for the kit's `api-down` project), and the 503 that keeps the values is `ui/e2e/unit/server/entry-failure.spec.ts` "answers 503 when the API cannot be reached". The phone-width tests run at 390 px (the legacy `phone` project). |
| `unavailable.spec.ts` | replaced, rest pending | `/healthz/api` → `ui/e2e/health.spec.ts` and `api-down.spec.ts` (kit-owned); `/healthz/reminders` → `scripts/contract-smoke.sh` ("ui /healthz/reminders is 200 without a session"). The unavailable page while the API is down: pending. |
| `vaccines.spec.ts` | ported, replaced | `ui/e2e/vaccines.spec.ts` (B9c), 19 of 20, on the CDC United States schedule (`api/internal/vaccines/data/us.csv`) read for a 13-month child, for the stub's made-up one (its 8-, 12- and 18-month visits are the real birth to 16-year visits; the folded visit is Birth, the dismissed one the 1-month visit). "a stored schedule the app no longer ships reads as no schedule" → replaced: the API answers such a schedule as none (`api/internal/service/kidapi/vaccines_test.go` `TestRetiredSchemaNeverBlocksAKidEdit`), and the page for none is "no schedule: …"; a retired code cannot be stored through the app. Added: "a vaccination gone under an open edit form or an open delete confirm is the 404 page". |
| `visits-outcome.spec.ts` | ported | `ui/e2e/visits-outcome.spec.ts` (B9c), all 8; what the outcome saved is read back through the visit page and the records' edit pages (the body is `ui/e2e/unit/server/outcome-form.spec.ts`'s). |
| `visits-provider.spec.ts` | ported, replaced | `ui/e2e/visits-provider.spec.ts` (B9c, B9d): the other 10, against `ui/e2e/stub-npi.ts`'s fictional registry, which the spec starts on the loopback port the harness's API is pointed at (`NPI_SEARCH=1` and `NPI_REGISTRY_URL` in `scripts/smoke-contract.sh`'s `SMOKE_ENV`; the API takes only a loopback URL, `api/internal/config` `TestLoadRefuses`). Legacy's `npi_on` and `npi_unavailable` are the registry's answers; `npi_rate_limited` is the API's own per-parent limit, searched past. What a save stored is read back on the visit's pages (the bodies are `ui/e2e/unit/server/visit-form.spec.ts` and `provider-form.spec.ts`'s). "search off: neither sheet offers the panel" → replaced: the harness runs with search on; off is `api/internal/service/catalog_test.go` `TestProviderState` and `TestProviderSearchFollowsFlag`, and the pages show the panel only when GetProviderState says enabled. |
| `visits.spec.ts` | ported | `ui/e2e/visits.spec.ts` (B9c), all 28 (the B9b `ui/e2e/records.spec.ts` "visits: add a visit, open it, and download its calendar file …" stays); the `.ics` disposition also in `ui/e2e/unit/server/hbt-api.spec.ts`. What a save sent is read back through the pages (`ui/e2e/unit/server/visit-form.spec.ts` has the bodies). Added: "a visit gone under an open edit form or an open delete confirm is the 404 page". |

The legacy visual tests (`ui/tests/visual/pages.visual.spec.ts`, `visits.visual.spec.ts`) → `ui/e2e/visual/hbt.visual.spec.ts`
(the parent's pages and the admin's list, in the six projects of `playwright.visual.config.ts`). The generated CI
workflow runs no visual job: the baselines are recorded with `pnpm test:visual:update` and compared by hand.

### Unit (50)

| Legacy file | Disposition | Where, and notes |
|---|---|---|
| `src/lib/admin-lines.test.ts` | ported | `ui/e2e/unit/admin-lines.spec.ts`, unchanged. |
| `src/lib/delete-kid.test.ts` | ported | `ui/e2e/unit/delete-kid.spec.ts`. |
| `src/lib/due.test.ts` | ported | `ui/e2e/unit/due.spec.ts`. |
| `src/lib/entry-edit.test.ts` | ported | `ui/e2e/unit/entry-edit.spec.ts`. |
| `src/lib/format.test.ts` | ported | `ui/e2e/unit/format.spec.ts`; the dates are in `dates.spec.ts`. |
| `src/lib/growth-chart.test.ts` | ported | `ui/e2e/unit/growth-chart.spec.ts`. |
| `src/lib/growth-units.test.ts` | ported | `ui/e2e/unit/growth-units.spec.ts`. |
| `src/lib/growth.test.ts` | ported | `ui/e2e/unit/growth.spec.ts`. |
| `src/lib/manifest.test.ts` | ported | `ui/e2e/unit/manifest.spec.ts` (B9). |
| `src/lib/medication.test.ts` | ported | `ui/e2e/unit/medication.spec.ts`. |
| `src/lib/milestones.test.ts` | ported | `ui/e2e/unit/milestones.spec.ts` (its wording test reads the pages under `ui/src/routes`). |
| `src/lib/nav.test.ts` | ported, replaced | `ui/e2e/unit/nav.spec.ts` on `parentNav` and `adminNav`: the order, the caregiver, no child, modules off, the hrefs. "names the theme and the sign-out scope in the notes": the kit's shell (`ui/e2e/shell.spec.ts`, kit-owned). |
| `src/lib/password.test.ts` | replaced | The kit's `passwordProblem` (`kit-ui: patterns.browser.test.ts`), given the 16-character floor (`MIN_PASSWORD_LEN`, owner 2026-12-16); the maximum is the API's (B8). |
| `src/lib/push.test.ts` | ported | `ui/e2e/unit/push.spec.ts` (B9). |
| `src/lib/quick-log.test.ts` | ported | `ui/e2e/unit/quick-log.spec.ts`. |
| `src/lib/registry.test.ts` | ported | `ui/e2e/unit/registry.spec.ts`. |
| `src/lib/switch-target.test.ts` | ported | `ui/e2e/unit/switch-target.spec.ts` (B9). |
| `src/lib/time-zone.test.ts` | ported | `ui/e2e/unit/time-zone.spec.ts`. |
| `src/lib/timeline.test.ts` | ported | `ui/e2e/unit/timeline.spec.ts`. |
| `src/lib/today.test.ts` | ported | `ui/e2e/unit/today.spec.ts`. |
| `src/lib/vaccines.test.ts` | ported | `ui/e2e/unit/vaccines.spec.ts`. |
| `src/lib/visits.test.ts` | ported | `ui/e2e/unit/visits.spec.ts`. |
| `src/lib/server/api.test.ts` | replaced | The REST client is `ui/src/lib/server/hbt-api.ts` over the Connect clients: `ui/e2e/unit/server/hbt-api.spec.ts` (the legacy JSON in and out, id guards, downloads, every refusal's legacy status and code). The REST wire itself is gone (§4.2); the per-route JSON the parsers read is the bridge's, `api/internal/service/kidapi/adapter_test.go` (B7). |
| `src/lib/server/cookie.test.ts` | ported, replaced | Kid and push-device cookies → `ui/e2e/unit/server/cookie.spec.ts`. Session cookie → `kit-server: cookie.test.ts`; theme cookie → `kit-ui: theme.browser.test.ts` and `ui/e2e/theme-choice.spec.ts`; OIDC transaction cookie → `kit-server: oidc.test.ts`. |
| `src/lib/server/current-kid.test.ts` | ported | `ui/e2e/unit/server/current-kid.spec.ts`. |
| `src/lib/server/device-label.test.ts` | ported | `ui/e2e/unit/server/device-label.spec.ts`, unchanged, on the kit's `deviceLabel` from `@hom3lab/tenant-kit-server/core` (kit v1.4.2); the app's copy is gone. |
| `src/lib/server/entry-failure.test.ts` | ported | `ui/e2e/unit/server/entry-failure.spec.ts`. |
| `src/lib/server/entry-form.test.ts` | ported | `ui/e2e/unit/server/entry-form.spec.ts`. |
| `src/lib/server/entry-submit.test.ts` | ported | `ui/e2e/unit/server/entry-submit.spec.ts`. |
| `src/lib/server/env.test.ts` | replaced | `kit-server: env.test.ts` and the kit-owned `ui/src/lib/server/api.ts`. |
| `src/lib/server/export-form.test.ts` | ported | `ui/e2e/unit/server/export-form.spec.ts`. |
| `src/lib/server/growth-form.test.ts` | ported | `ui/e2e/unit/server/growth-form.spec.ts`. |
| `src/lib/server/kid-form.test.ts` | ported | `ui/e2e/unit/server/kid-form.spec.ts`. |
| `src/lib/server/medication-form.test.ts` | ported | `ui/e2e/unit/server/medication-form.spec.ts`. |
| `src/lib/server/milestone-form.test.ts` | ported | `ui/e2e/unit/server/milestone-form.spec.ts`. |
| `src/lib/server/next.test.ts` | replaced | the kit's `/login` `next` (kit v1.4.2): `kit-server: safeReturnTo`, and the kit-owned `ui/e2e/auth.spec.ts`; the admin kept inside their pages → `ui/e2e/landing.spec.ts` ("the admin is sent from a parent's page to the parents list"). The app's `safeNext`, `landing` and their `next.spec.ts` are gone. |
| `src/lib/server/notification-form.test.ts` | ported | `ui/e2e/unit/server/notification-form.spec.ts`. |
| `src/lib/server/oidc/link.test.ts` | replaced | `kit-server: oidc.test.ts` (the kit's relying party, `link` purpose). |
| `src/lib/server/oidc/relying-party.test.ts` | replaced | `kit-server: oidc.test.ts` and `issuer.test.ts`. |
| `src/lib/server/oidc/seal.test.ts` | replaced | `kit-server: oidc.test.ts`. |
| `src/lib/server/oidc/start.test.ts` | replaced | `kit-server: oidc.test.ts`; the invite step is the kit's tenant purpose (`kit-server: oidc.test.ts`, tenant purposes) and B8's `invites_test.go`. |
| `src/lib/server/outcome-form.test.ts` | ported | `ui/e2e/unit/server/outcome-form.spec.ts`. |
| `src/lib/server/provider-form.test.ts` | ported | `ui/e2e/unit/server/provider-form.spec.ts`. |
| `src/lib/server/push-renew.test.ts` | ported | `ui/e2e/unit/server/push-renew.spec.ts`. |
| `src/lib/server/theme.test.ts` | ported | `ui/e2e/unit/theme.spec.ts` (B9). |
| `src/lib/server/time-zones.test.ts` | ported | `ui/e2e/unit/server/time-zones.spec.ts`. |
| `src/lib/server/vaccine-form.test.ts` | ported | `ui/e2e/unit/server/vaccine-form.spec.ts`. |
| `src/lib/server/visit-form.test.ts` | ported | `ui/e2e/unit/server/visit-form.spec.ts`. |
| `src/params/tracker.test.ts` | ported | `ui/e2e/unit/params/tracker.spec.ts`. |
| `src/routes/(app)/account/notifications/subscribe/server.test.ts` | ported | `ui/e2e/unit/routes/notifications-subscribe.spec.ts`. |

## Go (B10)

Every Go `Test` function at `eed1177` (1125: `git grep -h '^func Test' eed1177 -- 'api/*_test.go' | wc -l`; the plan counted 1,117 at `50df73b`), by file and name, as one of:

- **kept**: the same test in the same file;
- **moved**: the test it became, by file and name (a split names its other part in the notes);
- **replaced (§4.2)**: the kit does that work now; the basis names the kit's package or test, or the tenant test that holds the contract;
- **dropped**: the code or state it tested is gone; the basis says why.

Counts: kept 685, moved 370, replaced (§4.2) 46, dropped 24. Names repeat across files, so a row is a file and a name. `kit v1.4.0` paths are homelab-tenant-kit's `go/` module.

`api/tools/testmap` (TestGoTestMapIsComplete, in CI's `api` job) holds this section: one row per legacy test, no other row, a known disposition, a target that exists for kept and moved, and a basis for the others.


### `api/cmd/happybabytracker-api`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `admin_test.go` `TestImportCreatesTheAdminOnce` | replaced (§4.2) | no ADMIN_USERNAME/ADMIN_PASSWORD bootstrap: the admin is imported (plan Assumption 8) or created with the kit CLI's `admin create` (kit v1.4.0 `go/admincli` TestCreateReadsPasswordFromStdinOnly; `scripts/smoke.sh` "admin create makes the first administrator"); `config` TestLoadIgnoresAdminVariables |
| `admin_test.go` `TestImportIsIgnoredOnceAnAdminExists` | replaced (§4.2) | no ADMIN_USERNAME/ADMIN_PASSWORD bootstrap: the admin is imported (plan Assumption 8) or created with the kit CLI's `admin create` (kit v1.4.0 `go/admincli` TestCreateReadsPasswordFromStdinOnly; `scripts/smoke.sh` "admin create makes the first administrator"); `config` TestLoadIgnoresAdminVariables |
| `admin_test.go` `TestImportRequiresTheVariablesWhileEmpty` | replaced (§4.2) | no ADMIN_USERNAME/ADMIN_PASSWORD bootstrap: the admin is imported (plan Assumption 8) or created with the kit CLI's `admin create` (kit v1.4.0 `go/admincli` TestCreateReadsPasswordFromStdinOnly; `scripts/smoke.sh` "admin create makes the first administrator"); `config` TestLoadIgnoresAdminVariables |
| `admin_test.go` `TestImportRefusesAParentsName` | replaced (§4.2) | one username namespace is the kit's `users` table: a taken username is refused by the kit's identity create (kit v1.4.0 `go/identity/local`); `store` TestCreateFirstAdminRefusesAParentsName, TestCreateParentRefusesTheAdminsName |
| `cli_test.go` `TestCreateOnAFreshVolume` | replaced (§4.2) | the kit CLI's `admin create` (kit v1.4.0 `go/admincli` TestCreateReadsPasswordFromStdinOnly; `scripts/smoke.sh` "admin create makes the first administrator") |
| `cli_test.go` `TestCreateRefusedWhenAnAdminExists` | dropped | the kit CLI creates any user it is asked to; the one-admin rule went with the legacy CLI (§4.2). The owner is the sole user (OQ-1) |
| `cli_test.go` `TestCreateRefusesAParentsName` | replaced (§4.2) | a taken username is refused by the kit's identity create (kit v1.4.0 `go/identity/local`) |
| `cli_test.go` `TestResetPassword` | replaced (§4.2) | kit v1.4.0 `go/admincli` TestResetPasswordAssignRevokeGrantUngrant |
| `cli_test.go` `TestResetPasswordUnknownAdmin` | replaced (§4.2) | kit v1.4.0 `go/admincli` TestCLIAuditsRefusalsBeforeAUserIsFound |
| `cli_test.go` `TestUnlinkSSO` | replaced (§4.2) | the CLI's unlink is off (`tenantkit.yaml` `admin_cli: {unlink: false}`, kit v1.4.0 `go/admincli` TestCLIUnlinkOff); a parent's unlink is `UnlinkParent` (`service` TestUnlinkParentSSO) |
| `cli_test.go` `TestUsage` | replaced (§4.2) | kit v1.4.0 `go/admincli` TestUnknownVerbAndUsage |
| `cli_test.go` `TestPasswordOnStdin` | replaced (§4.2) | kit v1.4.0 `go/admincli` TestCreateReadsPasswordFromStdinOnly |
| `cli_test.go` `TestCLIOutputCarriesNoName` | replaced (§4.2) | the kit CLI's audit lines hash usernames (`audit: {usernames: hashed}`; kit v1.4.0 `go/admincli` TestCLIAuditLinesLeaveStdoutAsItWas, TestCLIAuditsRefusalsBeforeAUserIsFound) |
| `cli_test.go` `TestCreateRacesTheImport` | dropped | the ADMIN_* import it raced is gone (see TestImportCreatesTheAdminOnce) |
| `main_test.go` `TestStartWithoutVAPIDLogsPushOff` | moved | `api/internal/tasks/tasks_test.go` `TestListLogsTheChannels`; the channels line, Web Push off |
| `main_test.go` `TestStartWithVAPIDLogsPushOn` | moved | `api/internal/tasks/tasks_test.go` `TestListLogsTheChannels`; the channels line, Web Push on |
| `main_test.go` `TestStartRefusesHalfSetVAPID` | moved | `api/internal/config/config_test.go` `TestLoadVAPIDRefuses`; serve stops on `service.Open`'s `config.Load` refusal |
| `main_test.go` `TestStartLogsNtfyOffAndOn` | moved | `api/internal/tasks/tasks_test.go` `TestListLogsTheChannels`; B8 |
| `main_test.go` `TestStartRefusesNtfySettingsWithoutURL` | moved | `api/internal/config/config_test.go` `TestLoadNtfyRefuses`; serve stops on `service.Open`'s `config.Load` refusal |
| `main_test.go` `TestStartRunsTheWorkerWithNeitherChannel` | moved | `api/internal/tasks/tasks_test.go` `TestHealthzJoinsTheWorkerCheck`; B8; also `service` TestRemindersHealthWithNoChannelConfigured |
| `main_test.go` `TestStartWithFakePushMarksSendingRowsUnconfirmed` | moved | `api/internal/tasks/tasks_test.go` `TestListRunsTheReminderWorkerAndMarksSendingRowsUnconfirmed`; B8 |
| `main_test.go` `TestStartWithRealPushRegistersADevice` | moved | `api/internal/service/notifications_test.go` `TestFakeSenderRecordsInProcess`; without HBT_ALLOW_FAKE_PUSH the real sender is wired; registering a device is TestUpsertDevice |
| `main_test.go` `TestStartWiresProviderSearchOnlyUnderTheFlag` | moved | `api/internal/service/catalog_test.go` `TestProviderSearchFollowsFlag` |
| `main_test.go` `TestStartWiresAuthMode` | moved | `api/internal/config/authmode_test.go` `TestUnsetAuthModeIsTheKits`; B10: an unset AUTH_MODE is the kit main.go's `both`; `config` TestLoadAuthMode holds the values |

### `api/internal/auth`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `limiter_test.go` `TestLimiterWindow` | kept | `api/internal/auth/limiter_test.go` `TestLimiterWindow` |
| `limiter_test.go` `TestLimiterCountsRefusedCalls` | kept | `api/internal/auth/limiter_test.go` `TestLimiterCountsRefusedCalls` |
| `limiter_test.go` `TestLimiterMapStaysBounded` | kept | `api/internal/auth/limiter_test.go` `TestLimiterMapStaysBounded` |
| `limiter_test.go` `TestLimiterEvictsOldestWindow` | kept | `api/internal/auth/limiter_test.go` `TestLimiterEvictsOldestWindow` |
| `limiter_test.go` `TestLimiterSweepsExpiredWindows` | kept | `api/internal/auth/limiter_test.go` `TestLimiterSweepsExpiredWindows` |
| `limiter_test.go` `TestLimiterConcurrent` | kept | `api/internal/auth/limiter_test.go` `TestLimiterConcurrent` |
| `limiter_test.go` `TestLimiterBlockedKeySurvivesFlood` | kept | `api/internal/auth/limiter_test.go` `TestLimiterBlockedKeySurvivesFlood` |
| `limiter_test.go` `TestLimiterAllBlockedEvictsOldest` | kept | `api/internal/auth/limiter_test.go` `TestLimiterAllBlockedEvictsOldest` |
| `password_test.go` `TestHashVerifyRoundTrip` | kept | `api/internal/auth/password_test.go` `TestHashVerifyRoundTrip` |
| `password_test.go` `TestVerifyWrongPassword` | kept | `api/internal/auth/password_test.go` `TestVerifyWrongPassword` |
| `password_test.go` `TestHashesDiffer` | kept | `api/internal/auth/password_test.go` `TestHashesDiffer` |
| `password_test.go` `TestVerifyUsesStoredParameters` | kept | `api/internal/auth/password_test.go` `TestVerifyUsesStoredParameters` |
| `password_test.go` `TestVerifyMalformedNeverPanics` | kept | `api/internal/auth/password_test.go` `TestVerifyMalformedNeverPanics` |
| `password_test.go` `TestPasswordLengthBounds` | kept | `api/internal/auth/password_test.go` `TestPasswordLengthBounds` |
| `password_test.go` `TestPasswordLengthCountsCodePoints` | kept | `api/internal/auth/password_test.go` `TestPasswordLengthCountsCodePoints` |
| `password_test.go` `TestAdminPasswordLengthBounds` | kept | `api/internal/auth/password_test.go` `TestAdminPasswordLengthBounds` |
| `password_test.go` `TestErrorsCarryNoSecret` | kept | `api/internal/auth/password_test.go` `TestErrorsCarryNoSecret` |
| `password_test.go` `TestKDFConcurrencyIsBounded` | kept | `api/internal/auth/password_test.go` `TestKDFConcurrencyIsBounded` |
| `password_test.go` `TestRejectedInputTakesNoKDFSlot` | kept | `api/internal/auth/password_test.go` `TestRejectedInputTakesNoKDFSlot` |
| `token_test.go` `TestTokenIsUnique` | kept | `api/internal/auth/token_test.go` `TestTokenIsUnique` |
| `token_test.go` `TestTokenAlphabetIsURLSafe` | kept | `api/internal/auth/token_test.go` `TestTokenAlphabetIsURLSafe` |
| `token_test.go` `TestHashTokenStable` | kept | `api/internal/auth/token_test.go` `TestHashTokenStable` |
| `username_test.go` `TestNormalizeUsername` | kept | `api/internal/auth/username_test.go` `TestNormalizeUsername` |
| `username_test.go` `TestNormalizeUsernameRejectsKelvinSign` | kept | `api/internal/auth/username_test.go` `TestNormalizeUsernameRejectsKelvinSign` |

### `api/internal/config`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `config_test.go` `TestLoadValid` | kept | `api/internal/config/config_test.go` `TestLoadValid` |
| `config_test.go` `TestLoadDataDirDefault` | kept | `api/internal/config/config_test.go` `TestLoadDataDirDefault` |
| `config_test.go` `TestLoadAcceptsBoundaries` | kept | `api/internal/config/config_test.go` `TestLoadAcceptsBoundaries` |
| `config_test.go` `TestLoadRefuses` | kept | `api/internal/config/config_test.go` `TestLoadRefuses` |
| `config_test.go` `TestLoadIgnoresAdminVariables` | kept | `api/internal/config/config_test.go` `TestLoadIgnoresAdminVariables` |
| `config_test.go` `TestLoadNPISearch` | kept | `api/internal/config/config_test.go` `TestLoadNPISearch` |
| `config_test.go` `TestLoadAuthMode` | kept | `api/internal/config/config_test.go` `TestLoadAuthMode` |
| `config_test.go` `TestLoadVAPIDOff` | kept | `api/internal/config/config_test.go` `TestLoadVAPIDOff` |
| `config_test.go` `TestLoadVAPIDOn` | kept | `api/internal/config/config_test.go` `TestLoadVAPIDOn` |
| `config_test.go` `TestLoadVAPIDRefuses` | kept | `api/internal/config/config_test.go` `TestLoadVAPIDRefuses` |
| `config_test.go` `TestLoadNtfyOff` | kept | `api/internal/config/config_test.go` `TestLoadNtfyOff` |
| `config_test.go` `TestLoadNtfyOn` | kept | `api/internal/config/config_test.go` `TestLoadNtfyOn` |
| `config_test.go` `TestLoadNtfyIsIndependentOfWebPush` | kept | `api/internal/config/config_test.go` `TestLoadNtfyIsIndependentOfWebPush` |
| `config_test.go` `TestLoadNtfyRefuses` | kept | `api/internal/config/config_test.go` `TestLoadNtfyRefuses` |

### `api/internal/export`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `export_test.go` `TestRowBudget` | kept | `api/internal/export/export_test.go` `TestRowBudget` |
| `export_test.go` `TestRenderSkipsModulesWithoutAWriter` | kept | `api/internal/export/export_test.go` `TestRenderSkipsModulesWithoutAWriter` |
| `export_test.go` `TestOverflowLine` | kept | `api/internal/export/export_test.go` `TestOverflowLine` |
| `export_test.go` `TestSectionWritersMatchRegistry` | kept | `api/internal/export/export_test.go` `TestSectionWritersMatchRegistry` |

### `api/internal/export/fonts`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `coverage_test.go` `TestCoverage` | kept | `api/internal/export/fonts/coverage_test.go` `TestCoverage` |
| `coverage_test.go` `TestEncode` | kept | `api/internal/export/fonts/coverage_test.go` `TestEncode` |
| `coverage_test.go` `TestParseCmapValid` | kept | `api/internal/export/fonts/coverage_test.go` `TestParseCmapValid` |
| `coverage_test.go` `TestParseCmapRefusesMalformed` | kept | `api/internal/export/fonts/coverage_test.go` `TestParseCmapRefusesMalformed` |
| `coverage_test.go` `TestParseCmapTruncatedRealFontNeverPanics` | kept | `api/internal/export/fonts/coverage_test.go` `TestParseCmapTruncatedRealFontNeverPanics` |
| `fonts_test.go` `TestFontHashes` | kept | `api/internal/export/fonts/fonts_test.go` `TestFontHashes` |
| `fonts_test.go` `TestLicenceFiles` | kept | `api/internal/export/fonts/fonts_test.go` `TestLicenceFiles` |
| `fonts_test.go` `TestLoadFailure` | kept | `api/internal/export/fonts/fonts_test.go` `TestLoadFailure` |
| `fonts_test.go` `TestLoadSucceeds` | kept | `api/internal/export/fonts/fonts_test.go` `TestLoadSucceeds` |

### `api/internal/export`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `format_test.go` `TestFormatWeight` | kept | `api/internal/export/format_test.go` `TestFormatWeight` |
| `format_test.go` `TestFormatWeightTakesTheStoredColumnOfTheUnit` | kept | `api/internal/export/format_test.go` `TestFormatWeightTakesTheStoredColumnOfTheUnit` |
| `format_test.go` `TestFormatLength` | kept | `api/internal/export/format_test.go` `TestFormatLength` |
| `format_test.go` `TestFormatVolume` | kept | `api/internal/export/format_test.go` `TestFormatVolume` |
| `format_test.go` `TestFormatMilk` | kept | `api/internal/export/format_test.go` `TestFormatMilk` |
| `format_test.go` `TestFormatDuration` | kept | `api/internal/export/format_test.go` `TestFormatDuration` |
| `format_test.go` `TestFormatAge` | kept | `api/internal/export/format_test.go` `TestFormatAge` |
| `format_test.go` `TestFormatAgeLeapDayClamp` | kept | `api/internal/export/format_test.go` `TestFormatAgeLeapDayClamp` |
| `format_test.go` `TestFormatAgeHeader` | kept | `api/internal/export/format_test.go` `TestFormatAgeHeader` |
| `format_test.go` `TestFormatAgeDays` | kept | `api/internal/export/format_test.go` `TestFormatAgeDays` |
| `format_test.go` `TestFormattersNeverPanic` | kept | `api/internal/export/format_test.go` `TestFormattersNeverPanic` |
| `format_test.go` `TestFormatInstant` | kept | `api/internal/export/format_test.go` `TestFormatInstant` |
| `format_test.go` `TestFormatDate` | kept | `api/internal/export/format_test.go` `TestFormatDate` |
| `format_test.go` `TestText` | kept | `api/internal/export/format_test.go` `TestText` |
| `format_test.go` `TestFormatPercentile` | kept | `api/internal/export/format_test.go` `TestFormatPercentile` |
| `format_test.go` `TestFormatZ` | kept | `api/internal/export/format_test.go` `TestFormatZ` |
| `format_test.go` `TestFormatDayHeading` | kept | `api/internal/export/format_test.go` `TestFormatDayHeading` |
| `format_test.go` `TestFormatTemperature` | kept | `api/internal/export/format_test.go` `TestFormatTemperature` |
| `format_test.go` `TestFormatSchedule` | kept | `api/internal/export/format_test.go` `TestFormatSchedule` |
| `growth_test.go` `TestGrowthSectionTable` | kept | `api/internal/export/growth_test.go` `TestGrowthSectionTable` |
| `growth_test.go` `TestGrowthAttribution` | kept | `api/internal/export/growth_test.go` `TestGrowthAttribution` |
| `growth_test.go` `TestGrowthUnscoredWording` | kept | `api/internal/export/growth_test.go` `TestGrowthUnscoredWording` |
| `growth_test.go` `TestGrowth3000Rows` | kept | `api/internal/export/growth_test.go` `TestGrowth3000Rows` |
| `growth_test.go` `TestGrowthRowBudget` | kept | `api/internal/export/growth_test.go` `TestGrowthRowBudget` |
| `growth_test.go` `TestGrowthCorrectedAge` | kept | `api/internal/export/growth_test.go` `TestGrowthCorrectedAge` |
| `growth_test.go` `TestGrowthNoJudgement` | kept | `api/internal/export/growth_test.go` `TestGrowthNoJudgement` |
| `growth_test.go` `TestChartGeometry` | kept | `api/internal/export/growth_test.go` `TestChartGeometry` |
| `growth_test.go` `TestChartSinglePoint` | kept | `api/internal/export/growth_test.go` `TestChartSinglePoint` |
| `medication_test.go` `TestExportMedication` | kept | `api/internal/export/medication_test.go` `TestExportMedication` |
| `medication_test.go` `TestMedicationBudget` | kept | `api/internal/export/medication_test.go` `TestMedicationBudget` |
| `milestones_test.go` `TestChecklistTitleAndDomainLabel` | kept | `api/internal/export/milestones_test.go` `TestChecklistTitleAndDomainLabel` |
| `milestones_test.go` `TestMilestonesSection` | kept | `api/internal/export/milestones_test.go` `TestMilestonesSection` |
| `milestones_test.go` `TestMilestonesRetiredAndUnknown` | kept | `api/internal/export/milestones_test.go` `TestMilestonesRetiredAndUnknown` |

### `api/internal/export/pdfdoc`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `doc_test.go` `TestDeterministic` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestDeterministic` |
| `doc_test.go` `TestGolden` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestGolden` |
| `doc_test.go` `TestSubsetOnly` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestSubsetOnly` |
| `doc_test.go` `TestEmojiNeverReachesFpdf` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestEmojiNeverReachesFpdf` |
| `doc_test.go` `TestUnbrokenNoteWraps` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestUnbrokenNoteWraps` |
| `doc_test.go` `TestTableRepeatsHeader` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestTableRepeatsHeader` |
| `doc_test.go` `TestFooterOnEveryPage` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestFooterOnEveryPage` |
| `doc_test.go` `TestNoForbiddenObjects` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestNoForbiddenObjects` |
| `doc_test.go` `TestStructure` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestStructure` |
| `doc_test.go` `TestSizeCap` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestSizeCap` |
| `doc_test.go` `TestFontsUnavailable` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestFontsUnavailable` |
| `doc_test.go` `TestBadChartRange` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestBadChartRange` |
| `doc_test.go` `TestChartInsideMargins` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestChartInsideMargins` |
| `doc_test.go` `TestAliasNeverInUserText` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestAliasNeverInUserText` |
| `doc_test.go` `TestBodyIsBodySize` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestBodyIsBodySize` |
| `doc_test.go` `TestChartLabelsApart` | kept | `api/internal/export/pdfdoc/doc_test.go` `TestChartLabelsApart` |
| `textdump_test.go` `TestExtractor` | kept | `api/internal/export/pdfdoc/textdump_test.go` `TestExtractor` |

### `api/internal/export`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `sickness_test.go` `TestExportSickness` | kept | `api/internal/export/sickness_test.go` `TestExportSickness` |
| `sickness_test.go` `TestSicknessBudget` | kept | `api/internal/export/sickness_test.go` `TestSicknessBudget` |
| `sickness_test.go` `TestExportSicknessMedicationDST` | kept | `api/internal/export/sickness_test.go` `TestExportSicknessMedicationDST` |
| `sickness_test.go` `TestSicknessLabelsCoverModel` | kept | `api/internal/export/sickness_test.go` `TestSicknessLabelsCoverModel` |
| `sickness_test.go` `TestSymptomLine` | kept | `api/internal/export/sickness_test.go` `TestSymptomLine` |
| `vaccines_test.go` `TestVaccinationSection` | kept | `api/internal/export/vaccines_test.go` `TestVaccinationSection` |
| `vaccines_test.go` `TestRecordSectionsUpToTo` | kept | `api/internal/export/vaccines_test.go` `TestRecordSectionsUpToTo` |
| `vaccines_test.go` `TestVaccinationStatusesAsOfTo` | kept | `api/internal/export/vaccines_test.go` `TestVaccinationStatusesAsOfTo` |
| `vaccines_test.go` `TestVaccinationRangeEndingToday` | kept | `api/internal/export/vaccines_test.go` `TestVaccinationRangeEndingToday` |
| `vaccines_test.go` `TestVaccinationDismissalsAsOf` | kept | `api/internal/export/vaccines_test.go` `TestVaccinationDismissalsAsOf` |

### `api/internal/growth`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `curves_test.go` `TestCDCPercentileColumns` | kept | `api/internal/growth/curves_test.go` `TestCDCPercentileColumns` |
| `curves_test.go` `TestWHOCurveAtDay731` | kept | `api/internal/growth/curves_test.go` `TestWHOCurveAtDay731` |
| `curves_test.go` `TestCurvesGrid` | kept | `api/internal/growth/curves_test.go` `TestCurvesGrid` |
| `curves_test.go` `TestCurvesSeamGap` | kept | `api/internal/growth/curves_test.go` `TestCurvesSeamGap` |
| `curves_test.go` `TestCurvesNotCovered` | kept | `api/internal/growth/curves_test.go` `TestCurvesNotCovered` |
| `curves_test.go` `TestPercentiles` | kept | `api/internal/growth/curves_test.go` `TestPercentiles` |
| `data_test.go` `TestExpectedFilesExist` | kept | `api/internal/growth/data_test.go` `TestExpectedFilesExist` |
| `data_test.go` `TestEveryTableFileHasProvenance` | kept | `api/internal/growth/data_test.go` `TestEveryTableFileHasProvenance` |
| `data_test.go` `TestRowCounts` | kept | `api/internal/growth/data_test.go` `TestRowCounts` |
| `data_test.go` `TestAgesStrictlyIncreasing` | kept | `api/internal/growth/data_test.go` `TestAgesStrictlyIncreasing` |
| `data_test.go` `TestLMSAreFinite` | kept | `api/internal/growth/data_test.go` `TestLMSAreFinite` |
| `data_test.go` `TestNoticeFilesNameTheirLicence` | kept | `api/internal/growth/data_test.go` `TestNoticeFilesNameTheirLicence` |
| `notice_test.go` `TestAdaptationDisclaimers` | kept | `api/internal/growth/notice_test.go` `TestAdaptationDisclaimers` |
| `score_test.go` `TestWHORestrictedZWorkedExamples` | kept | `api/internal/growth/score_test.go` `TestWHORestrictedZWorkedExamples` |
| `score_test.go` `TestWHOSDLines` | kept | `api/internal/growth/score_test.go` `TestWHOSDLines` |
| `score_test.go` `TestWHOPercentileAtExactDay` | kept | `api/internal/growth/score_test.go` `TestWHOPercentileAtExactDay` |
| `score_test.go` `TestQuantileSign` | kept | `api/internal/growth/score_test.go` `TestQuantileSign` |
| `score_test.go` `TestCDCWorkedExample` | kept | `api/internal/growth/score_test.go` `TestCDCWorkedExample` |
| `score_test.go` `TestWHOScoreUsesRestriction` | kept | `api/internal/growth/score_test.go` `TestWHOScoreUsesRestriction` |
| `score_test.go` `TestScoreRejectsBadValues` | kept | `api/internal/growth/score_test.go` `TestScoreRejectsBadValues` |
| `score_test.go` `TestPercentileMonotonic` | kept | `api/internal/growth/score_test.go` `TestPercentileMonotonic` |
| `score_test.go` `TestScoreCurveRoundTrip` | kept | `api/internal/growth/score_test.go` `TestScoreCurveRoundTrip` |
| `score_test.go` `TestWHORestrictionOnlyWeightAndBMI` | kept | `api/internal/growth/score_test.go` `TestWHORestrictionOnlyWeightAndBMI` |
| `score_test.go` `TestRestrictedPredicate` | kept | `api/internal/growth/score_test.go` `TestRestrictedPredicate` |
| `score_test.go` `TestScoreRow` | kept | `api/internal/growth/score_test.go` `TestScoreRow` |
| `source_test.go` `TestSourceInfoComplete` | kept | `api/internal/growth/source_test.go` `TestSourceInfoComplete` |
| `source_test.go` `TestHeapAfterLoad` | kept | `api/internal/growth/source_test.go` `TestHeapAfterLoad` |
| `tables_test.go` `TestTablesMatchPublishedLMS` | kept | `api/internal/growth/tables_test.go` `TestTablesMatchPublishedLMS` |
| `tables_test.go` `TestSeams` | kept | `api/internal/growth/tables_test.go` `TestSeams` |
| `tables_test.go` `TestCDCInterpolatesBetweenRows` | kept | `api/internal/growth/tables_test.go` `TestCDCInterpolatesBetweenRows` |
| `tables_test.go` `TestNotCovered` | kept | `api/internal/growth/tables_test.go` `TestNotCovered` |
| `tables_test.go` `TestLoadIsIdempotent` | kept | `api/internal/growth/tables_test.go` `TestLoadIsIdempotent` |
| `tables_test.go` `TestLoadTurnsAPanicIntoAnError` | kept | `api/internal/growth/tables_test.go` `TestLoadTurnsAPanicIntoAnError` |

### `api/internal/httpapi`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `access_test.go` `TestAccessListShape` | moved | `api/internal/service/kidapi/access_test.go` `TestAccessListShape`; B7 |
| `access_test.go` `TestCaregiverLimits` | moved | `api/internal/service/kidapi/access_test.go` `TestCaregiverLimits`; B7 |
| `access_test.go` `TestGrantByUsername` | moved | `api/internal/service/kidapi/access_test.go` `TestGrantByUsername`; B7 |
| `access_test.go` `TestLastGuardian` | moved | `api/internal/service/kidapi/access_test.go` `TestLastGuardian`; B7 |
| `access_test.go` `TestLastActiveGuardian` | moved | `api/internal/service/kidapi/access_test.go` `TestLastActiveGuardian`; B7 |
| `access_test.go` `TestDisabledParentGrantStays` | moved | `api/internal/service/kidapi/access_test.go` `TestDisabledParentGrantStays`; B7 |
| `access_test.go` `TestCreateKidByCreatorDisabledMidRequest` | moved | `api/internal/service/kidapi/access_test.go` `TestCreateKidByCreatorDisabledMidRequest`; B7 |
| `access_test.go` `TestStaleAuthorizationIsRefused` | moved | `api/internal/service/kidapi/access_test.go` `TestStaleAuthorizationIsRefused`; B7 |
| `access_test.go` `TestDisabledActorMidRequestGetsTheNoGrant404` | moved | `api/internal/service/kidapi/access_test.go` `TestDisabledActorMidRequestGetsTheNoGrant404`; B7 |
| `admin_test.go` `TestAdminCreatesParent` | moved | `api/internal/service/admin_test.go` `TestAdminCreatesParent`; B6 |
| `admin_test.go` `TestAdminCreateParentValidation` | moved | `api/internal/service/admin_test.go` `TestAdminCreateParentValidation`; B6 |
| `admin_test.go` `TestInviteRedeem` | moved | `api/internal/service/invites_test.go` `TestInviteRedeem`; B8 |
| `admin_test.go` `TestTokenRefusals` | moved | `api/internal/service/invites_test.go` `TestTokenRefusals`; B8 |
| `admin_test.go` `TestResetEndsSessions` | moved | `api/internal/service/invites_test.go` `TestResetEndsSessions`; B8 |
| `admin_test.go` `TestResetLinkForAParentWithoutAPasswordIsAnInvite` | moved | `api/internal/service/admin_test.go` `TestResetLinkForAParentWithoutAPasswordIsAnInvite`; B6 |
| `admin_test.go` `TestNewInviteReplacesOld` | moved | `api/internal/service/invites_test.go` `TestNewInviteReplacesOld`; B8 |
| `admin_test.go` `TestAdminListShowsNoKidData` | moved | `api/internal/service/admin_test.go` `TestAdminListShowsNoKidData`; B6 |
| `admin_test.go` `TestAdminListWhenEmpty` | moved | `api/internal/service/admin_test.go` `TestAdminListWhenEmpty`; B6 |
| `admin_test.go` `TestDisableEndsSessions` | moved | `api/internal/service/admin_test.go` `TestDisableEndsSessionsAndChannels`; B6 |
| `admin_test.go` `TestEnableRestoresLogin` | moved | `api/internal/service/admin_test.go` `TestDisableEndsSessionsAndChannels`; B6 |
| `admin_test.go` `TestUnknownParentIs404` | moved | `api/internal/service/admin_test.go` `TestUnknownParentIsNotFound`; B6 |
| `admin_test.go` `TestUnlinkParentSSO` | moved | `api/internal/service/admin_test.go` `TestUnlinkParentSSO`; B6 |
| `admin_test.go` `TestUnlinkUnknownParent` | moved | `api/internal/service/admin_test.go` `TestUnknownParentIsNotFound`; B6 |
| `admin_test.go` `TestRedeemIsRateLimitedPerAddress` | moved | `api/internal/service/invites_test.go` `TestRedeemIsRateLimitedPerAddress`; B8 |
| `admin_test.go` `TestRedeemPasswordLength` | moved | `api/internal/service/invites_test.go` `TestRedeemPasswordLength`; B8; changed bounds: the kit's 16 characters and 1024 bytes (owner, 2026-12-16) |
| `admin_test.go` `TestRedeemBodyErrors` | dropped | malformed and unknown-key bodies are the Connect codec's (B8; owner's review of PR #52: unknown keys are dropped) |
| `admin_test.go` `TestRedeemNeedsTheInternalToken` | moved | `api/internal/service/invites_test.go` `TestLinkMethodsAreServiceOnly`; B8; the service class is a row of `service` TestRPCMatrix |
| `admin_test.go` `TestTokenAndPasswordNeverReachTheLog` | moved | `api/internal/service/invites_test.go` `TestTokenAndPasswordNeverReachTheLog`; B8 |
| `admin_test.go` `TestAdminListLastActiveAndLink` | moved | `api/internal/service/admin_test.go` `TestAdminListLastActiveAndLink`; B6 |
| `admin_test.go` `TestAdminListLastActiveNullAfterDisable` | moved | `api/internal/service/admin_test.go` `TestDisableEndsSessionsAndChannels`; B6 |
| `admin_test.go` `TestPasswordRedeemRefusedInOIDCLeavesTheTokenUsable` | moved | `api/internal/service/invites_test.go` `TestPasswordRedeemRefusedInOIDCLeavesTheTokenUsable`; B8 |
| `authmode_test.go` `TestAuthModeRoute` | dropped | GET /v1/auth went (B6): the UI reads the sign-in offer from the kit (`ui/src/routes/login`, kit-owned) |
| `bottles_test.go` `TestBottleRoutesRoles` | moved | `api/internal/service/kidapi/bottles_test.go` `TestBottleRoutesRoles`; B7 |
| `bottles_test.go` `TestBottleRoutesRefuseOutsiders` | moved | `api/internal/service/kidapi/bottles_test.go` `TestBottleRoutesRefuseOutsiders`; B7 |
| `bottles_test.go` `TestBottleCreateDefaultsAtToNow` | moved | `api/internal/service/kidapi/bottles_test.go` `TestBottleCreateDefaultsAtToNow`; B7 |
| `bottles_test.go` `TestBottleValidation` | moved | `api/internal/service/kidapi/bottles_test.go` `TestBottleValidation`; B7 |
| `bottles_test.go` `TestPatchMergesAndClears` | moved | `api/internal/service/kidapi/bottles_test.go` `TestPatchMergesAndClears`; B7 |
| `bottles_test.go` `TestEditingNoteKeepsTypedVolume` | moved | `api/internal/service/kidapi/bottles_test.go` `TestEditingNoteKeepsTypedVolume`; B7 |
| `bottles_test.go` `TestUnchangedVolumeIsNotRecomputed` | moved | `api/internal/service/kidapi/bottles_test.go` `TestUnchangedVolumeIsNotRecomputed`; B7 |
| `bottles_test.go` `TestBottleListRange` | moved | `api/internal/service/kidapi/bottles_test.go` `TestBottleListRange`; B7 |
| `bottles_test.go` `TestNoValueInLogs` | moved | `api/internal/service/kidapi/bottles_test.go` `TestNoValueInLogs`; B7 |
| `bottles_test.go` `TestAdvancedBottleCreate` | moved | `api/internal/service/kidapi/bottles_test.go` `TestAdvancedBottleCreate`; B7 |
| `bottles_test.go` `TestAdvancedBottleOunces` | moved | `api/internal/service/kidapi/bottles_test.go` `TestAdvancedBottleOunces`; B7 |
| `bottles_test.go` `TestSumIsTheTotal` | moved | `api/internal/service/kidapi/bottles_test.go` `TestSumIsTheTotal`; B7 |
| `bottles_test.go` `TestUnchangedSourceIsNotRecomputed` | moved | `api/internal/service/kidapi/bottles_test.go` `TestUnchangedSourceIsNotRecomputed`; B7 |
| `bottles_test.go` `TestSwitchToSimpleAndBack` | moved | `api/internal/service/kidapi/bottles_test.go` `TestSwitchToSimpleAndBack`; B7 |
| `bottles_test.go` `TestPatchSourcesWithFewerKeys` | moved | `api/internal/service/kidapi/bottles_test.go` `TestPatchSourcesWithFewerKeys`; B7 |
| `bottles_test.go` `TestSourcesBesideDifferingContentsOnPatch` | moved | `api/internal/service/kidapi/bottles_test.go` `TestSourcesBesideDifferingContentsOnPatch`; B7 |
| `bottles_test.go` `TestBothVolumeAndSources` | moved | `api/internal/service/kidapi/bottles_test.go` `TestBothVolumeAndSources`; B7 |
| `bottles_test.go` `TestSourcesValidation` | moved | `api/internal/service/kidapi/bottles_test.go` `TestSourcesValidation`; B7 |
| `bottles_test.go` `TestSimpleBottleViewHasEmptySources` | moved | `api/internal/service/kidapi/bottles_test.go` `TestSimpleBottleViewHasEmptySources`; B7 |
| `bottles_test.go` `TestAdvancedBottleOnTheTimelineAndList` | moved | `api/internal/service/kidapi/bottles_test.go` `TestAdvancedBottleOnTheTimelineAndList`; B7 |
| `bottles_test.go` `TestNoSourceValuesInLogs` | moved | `api/internal/service/kidapi/bottles_test.go` `TestNoSourceValuesInLogs`; B7 |
| `cause_test.go` `TestCauseOfSQLiteErrors` | moved | `api/internal/cause/cause_test.go` `TestCauseOfSQLiteErrors`; B10, on `cause.Of` and `cause.SQLite` |
| `cause_test.go` `TestCauseNamesTheFixedSQLiteCodes` | moved | `api/internal/cause/cause_test.go` `TestCauseNamesTheFixedSQLiteCodes`; B10, on `cause.Of` and `cause.SQLite` |
| `cause_test.go` `TestCauseOfOtherErrorsIsTheTypeOnly` | moved | `api/internal/cause/cause_test.go` `TestCauseOfOtherErrorsIsTheTypeOnly`; B10, on `cause.Of` and `cause.SQLite` |
| `cause_test.go` `TestStoreFailureLogsACauseOnTheSingleLine` | moved | `api/internal/service/kidapi/cause_log_test.go` `TestStoreFailureLogsACauseOnTheSingleLine`; B10, through an RPC: the bridge's line carries the cause, the chain's the code; the session-lookup and login halves are the kit's (§4.2) |
| `cause_test.go` `TestSQLiteFailureLogsItsCode` | moved | `api/internal/service/kidapi/cause_log_test.go` `TestSQLiteFailureLogsItsCode`; B10, through an RPC; the login half is the kit's (§4.2) |
| `cause_test.go` `TestFailedSlideIsLoggedAndTheRequestServed` | replaced (§4.2) | sessions and their slide are the kit's (A2; kit v1.4.0 `go/session`); `service` TestSessionPoliciesFollowTenantkitYAML pins the lifetimes |
| `cause_test.go` `TestHealthyRequestsLogNoCause` | moved | `api/internal/service/kidapi/cause_log_test.go` `TestHealthyRequestsLogNoCause`; B10, through an RPC |
| `diapers_test.go` `TestDiaperRoutes` | moved | `api/internal/service/kidapi/diapers_test.go` `TestDiaperRoutes`; B7 |
| `diapers_test.go` `TestDiaperValidation` | moved | `api/internal/service/kidapi/diapers_test.go` `TestDiaperValidation`; B7 |
| `diapers_test.go` `TestDiaperList` | moved | `api/internal/service/kidapi/diapers_test.go` `TestDiaperList`; B7 |
| `doses_test.go` `TestDoseRoutes` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseRoutes`; B7 |
| `doses_test.go` `TestDoseRoutesRefuseOutsiders` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseRoutesRefuseOutsiders`; B7 |
| `doses_test.go` `TestDoseValidation` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseValidation`; B7 |
| `doses_test.go` `TestDosePatchMerges` | moved | `api/internal/service/kidapi/doses_test.go` `TestDosePatchMerges`; B7 |
| `doses_test.go` `TestDoseList` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseList`; B7 |
| `doses_test.go` `TestDoseForAnyCourse` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseForAnyCourse`; B7 |
| `doses_test.go` `TestDoseChangesTheCourseView` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseChangesTheCourseView`; B7 |
| `doses_test.go` `TestDeletingACourseDeletesItsDoses` | moved | `api/internal/service/kidapi/doses_test.go` `TestDeletingACourseDeletesItsDoses`; B7 |
| `doses_test.go` `TestDoseCap` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseCap`; B7 |
| `doses_test.go` `TestDoseMarksTheCourseNextDue` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseMarksTheCourseNextDue`; B7 |
| `doses_test.go` `TestDoseForAnUnscheduledCourseLeavesNextDueNull` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseForAnUnscheduledCourseLeavesNextDueNull`; B7 |
| `doses_test.go` `TestDoseOnADSTDay` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseOnADSTDay`; B7 |
| `doses_test.go` `TestDoseByADisabledCaregiver` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseByADisabledCaregiver`; B7 |
| `doses_test.go` `TestDoseByARevokedCaregiver` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseByARevokedCaregiver`; B7 |
| `doses_test.go` `TestDoseNoValuesInLogs` | moved | `api/internal/service/kidapi/doses_test.go` `TestDoseNoValuesInLogs`; B7 |
| `entries_test.go` `TestPatchOfAnEntryThatPredatesTheBirthDate` | moved | `api/internal/service/kidapi/entries_test.go` `TestPatchOfAnEntryThatPredatesTheBirthDate`; B7 |
| `entries_test.go` `TestEntryOKAnswersInvalidStoreSentinels` | moved | `api/internal/service/kidapi/entries_test.go` `TestEntryOKAnswersInvalidStoreSentinels`; B7 |
| `export_test.go` `TestExportValidation` | moved | `api/internal/service/kidapi/export_test.go` `TestExportValidation`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `export_test.go` `TestExportMatrixProbeIsUnprocessable` | dropped | an unknown key: the Connect codec drops unknown keys before any handler (B7; owner's review of PR #52) |
| `export_test.go` `TestExportUnavailable` | moved | `api/internal/service/kidapi/export_test.go` `TestExportUnavailable`; B7 |
| `export_test.go` `TestExportModuleFilter` | moved | `api/internal/service/kidapi/export_test.go` `TestExportModuleFilter`; B7 |
| `export_test.go` `TestExportModulesMatchModel` | moved | `api/internal/service/kidapi/export_test.go` `TestExportModulesMatchModel`; B7 |
| `export_test.go` `TestExportSwitchedOffModule` | moved | `api/internal/service/kidapi/export_test.go` `TestExportSwitchedOffModule`; B7 |
| `export_test.go` `TestExportHeaders` | moved | `api/internal/service/kidapi/export_test.go` `TestExportHeaders`; B7 |
| `export_test.go` `TestExportRoles` | moved | `api/internal/service/kidapi/export_test.go` `TestExportRoles`; B7; a disabled parent gets no new session |
| `export_test.go` `TestExportBusy` | moved | `api/internal/service/kidapi/export_test.go` `TestExportBusy`; B7 |
| `export_test.go` `TestExportSlowDownload` | moved | `api/internal/service/kidapi/export_test.go` `TestExportSlowDownload`; B7 |
| `export_test.go` `TestExportReleasesTheSlotOnFailure` | moved | `api/internal/service/kidapi/export_test.go` `TestExportReleasesTheSlotOnFailure`; B7 |
| `export_test.go` `TestExportEmptyKid` | moved | `api/internal/service/kidapi/export_test.go` `TestExportEmptyKid`; B7 |
| `export_test.go` `TestExportTrackers` | moved | `api/internal/service/kidapi/export_test.go` `TestExportTrackers`; B7 |
| `export_test.go` `TestExportTwoUnits` | moved | `api/internal/service/kidapi/export_test.go` `TestExportTwoUnits`; B7 |
| `export_test.go` `TestExportDST` | moved | `api/internal/service/kidapi/export_test.go` `TestExportDST`; B7 |
| `export_test.go` `TestExportCaps` | moved | `api/internal/service/kidapi/export_test.go` `TestExportCaps`; B7 |
| `export_test.go` `TestExportNames` | moved | `api/internal/service/kidapi/export_test.go` `TestExportNames`; B7 |
| `export_test.go` `TestExportNoJudgement` | moved | `api/internal/service/kidapi/export_test.go` `TestExportNoJudgement`; B7 |
| `export_test.go` `TestExportNoValuesInLogs` | moved | `api/internal/service/kidapi/export_test.go` `TestExportNoValuesInLogs`; B7 |
| `export_test.go` `TestGrowthSectionScores` | moved | `api/internal/service/kidapi/export_test.go` `TestGrowthSectionScores`; B7 |
| `export_test.go` `TestExportSicknessMedication` | moved | `api/internal/service/kidapi/export_test.go` `TestExportSicknessMedication`; B7 |
| `export_test.go` `TestExportVisitsSection` | moved | `api/internal/service/kidapi/export_test.go` `TestExportVisitsSection`; B7 |
| `export_test.go` `TestExportTummyTime` | moved | `api/internal/service/kidapi/export_test.go` `TestExportTummyTime`; B7 |
| `growth_curves_test.go` `TestCurvesShape` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesShape`; B7 |
| `growth_curves_test.go` `TestCurvesCDCLines` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesCDCLines`; B7 |
| `growth_curves_test.go` `TestCurvesMarkSeams` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesMarkSeams`; B7 |
| `growth_curves_test.go` `TestCurvesClampToCoverage` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesClampToCoverage`; B7 |
| `growth_curves_test.go` `TestCurvesNotCovered` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesNotCovered`; B7 |
| `growth_curves_test.go` `TestCurvesDefaultRange` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesDefaultRange`; B7 |
| `growth_curves_test.go` `TestCurvesCorrectedAxisEndsAtSecondBirthday` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesCorrectedAxisEndsAtSecondBirthday`; B7 |
| `growth_curves_test.go` `TestCurvesBadParams` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesBadParams`; B7 |
| `growth_curves_test.go` `TestCurvesRouteIsNotAnEntry` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesRouteIsNotAnEntry`; B7 |
| `growth_curves_test.go` `TestSourcesList` | moved | `api/internal/service/catalog_test.go` `TestSourcesList`; B6 |
| `growth_curves_test.go` `TestCurvesAtTheRequestCapAgreeWithSources` | moved | `api/internal/service/kidapi/growth_curves_test.go` `TestCurvesAtTheRequestCapAgreeWithSources`; B7 |
| `growth_curves_test.go` `TestSourcesNeverOffersUKWHO` | moved | `api/internal/service/catalog_test.go` `TestSourcesNeverOffersUKWHO`; B6 |
| `growth_test.go` `TestGrowthRoutesRoles` | moved | `api/internal/service/kidapi/growth_test.go` `TestGrowthRoutesRoles`; B7 |
| `growth_test.go` `TestGrowthRoutesRefuseOutsiders` | moved | `api/internal/service/kidapi/growth_test.go` `TestGrowthRoutesRefuseOutsiders`; B7 |
| `growth_test.go` `TestGrowthValidation` | moved | `api/internal/service/kidapi/growth_test.go` `TestGrowthValidation`; B7 |
| `growth_test.go` `TestGrowthTypedValuesStayExact` | moved | `api/internal/service/kidapi/growth_test.go` `TestGrowthTypedValuesStayExact`; B7 |
| `growth_test.go` `TestScoresUseTheKidsSource` | moved | `api/internal/service/kidapi/growth_test.go` `TestScoresUseTheKidsSource`; B7 |
| `growth_test.go` `TestCorrectedScoring` | moved | `api/internal/service/kidapi/growth_test.go` `TestCorrectedScoring`; B7 |
| `growth_test.go` `TestNotCoveredCells` | moved | `api/internal/service/kidapi/growth_test.go` `TestNotCoveredCells`; B7 |
| `growth_test.go` `TestBMIOnlyWithBoth` | moved | `api/internal/service/kidapi/growth_test.go` `TestBMIOnlyWithBoth`; B7 |
| `growth_test.go` `TestGrowthRowCapAnswersLimit` | moved | `api/internal/service/kidapi/growth_test.go` `TestGrowthRowCapAnswersLimit`; B7 |
| `growth_test.go` `TestNoValuesInLogs` | moved | `api/internal/service/kidapi/growth_test.go` `TestNoValuesInLogs`; B7 |
| `health_test.go` `TestHealth` | moved | `api/internal/tasks/tasks_test.go` `TestHealthzJoinsTheWorkerCheck`; B8 |
| `health_test.go` `TestHealthWorkerStaleness` | moved | `api/internal/reminders/health_test.go` `TestHealthWorkerStaleness`; B8 |
| `health_test.go` `TestRoutesRefuseANilLastTick` | dropped | httpapi wiring: `tasks.List` always builds the worker's check (B8) |
| `health_test.go` `TestRemindersHealth` | moved | `api/internal/service/health_test.go` `TestRemindersHealth`; B8 |
| `health_test.go` `TestRemindersHealthWithNoChannelConfigured` | moved | `api/internal/service/health_test.go` `TestRemindersHealthWithNoChannelConfigured`; B8 |
| `health_test.go` `TestRemindersHealthStoreDown` | moved | `api/internal/service/health_test.go` `TestRemindersHealthStoreDown`; B8 |
| `home_test.go` `TestHomeShape` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeShape`; B7 |
| `home_test.go` `TestHomeTodayUsesKidZone` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeTodayUsesKidZone`; B7 |
| `home_test.go` `TestHomeShowsRunningTimers` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeShowsRunningTimers`; B7 |
| `home_test.go` `TestHomeShowsARunningTummyTimer` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeShowsARunningTummyTimer`; B7 |
| `home_test.go` `TestHomeReEnablesAnOffByDefaultModuleOnceAndKeepsTheGuardiansOff` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeReEnablesAnOffByDefaultModuleOnceAndKeepsTheGuardiansOff`; B7 |
| `home_test.go` `TestHomeCorrectedBirthDate` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeCorrectedBirthDate`; B7 |
| `home_test.go` `TestHomeDue` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDue`; B7 |
| `home_test.go` `TestHomeDueIsEmptyWithoutAWorkingSchedule` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueIsEmptyWithoutAWorkingSchedule`; B7 |
| `home_test.go` `TestHomeDueNeverListsAvailableLines` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueNeverListsAvailableLines`; B7 |
| `home_test.go` `TestHomeDueUsesKidZone` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueUsesKidZone`; B7 |
| `home_test.go` `TestHomeDueFailedLoad` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueFailedLoad`; B7 |
| `home_test.go` `TestHomeDueMedicationShape` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationShape`; B7 |
| `home_test.go` `TestHomeDueMedicationWindow` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationWindow`; B7 |
| `home_test.go` `TestHomeDueMedicationOneOverduePerCourse` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationOneOverduePerCourse`; B7 |
| `home_test.go` `TestHomeDueMedicationStates` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationStates`; B7 |
| `home_test.go` `TestHomeDueMedicationBeforeVaccines` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationBeforeVaccines`; B7 |
| `home_test.go` `TestHomeDueMedicationOfAnotherKid` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationOfAnotherKid`; B7 |
| `home_test.go` `TestHomeDueMedicationWithoutChannels` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationWithoutChannels`; B7 |
| `home_test.go` `TestHomeDueMedicationOneOverdueAfterAScheduleEdit` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationOneOverdueAfterAScheduleEdit`; B7 |
| `home_test.go` `TestHomeDueMedicationExpiredOfAnInactiveCourse` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueMedicationExpiredOfAnInactiveCourse`; B7 |
| `home_test.go` `TestHomeDueVisitWindowIsKidLocal` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeDueVisitWindowIsKidLocal`; B7 |
| `home_test.go` `TestHomeLast` | moved | `api/internal/service/kidapi/home_test.go` `TestHomeLast`; B7 |
| `kids_test.go` `TestCreateKidMakesGuardian` | moved | `api/internal/service/kidapi/kids_test.go` `TestCreateKidMakesGuardian`; B7 |
| `kids_test.go` `TestKidsForListsOnlyGranted` | moved | `api/internal/service/kidapi/kids_test.go` `TestKidsForListsOnlyGranted`; B7 |
| `kids_test.go` `TestKidValidation` | moved | `api/internal/service/kidapi/kids_test.go` `TestKidValidation`; B7 |
| `kids_test.go` `TestGetKidRole` | moved | `api/internal/service/kidapi/kids_test.go` `TestGetKidRole`; B7 |
| `kids_test.go` `TestPatchKid` | moved | `api/internal/service/kidapi/kids_test.go` `TestPatchKid`; B7 |
| `kids_test.go` `TestReminderOverdueMinutes` | moved | `api/internal/service/kidapi/kids_test.go` `TestReminderOverdueMinutes`; B7 |
| `kids_test.go` `TestDeleteKid` | moved | `api/internal/service/kidapi/kids_test.go` `TestDeleteKid`; B7 |
| `kids_test.go` `TestNoGrantIs404` | moved | `api/internal/service/kidapi/kids_test.go` `TestNoGrantIs404`; B7 |
| `kids_test.go` `TestAdminCannotReachKids` | moved | `api/internal/service/kidapi/kids_test.go` `TestAdminCannotReachKids`; B7 |
| `kids_test.go` `TestKidNamesNeverReachTheLog` | moved | `api/internal/service/kidapi/kids_test.go` `TestKidNamesNeverReachTheLog`; B7 |
| `kids_test.go` `TestKidGrowthSource` | moved | `api/internal/service/kidapi/kids_test.go` `TestKidGrowthSource`; B7 |
| `kids_test.go` `TestKidCounts` | moved | `api/internal/service/kidapi/kids_test.go` `TestKidCounts`; B7 |
| `kids_test.go` `TestKidTummyGoal` | moved | `api/internal/service/kidapi/kids_test.go` `TestKidTummyGoal`; B7 |
| `matrix_test.go` `TestAccessMatrix` | moved | `api/internal/service/matrix_test.go` `TestRPCMatrix`; B10: every served method as the six actors and a disabled guardian |
| `matrix_test.go` `TestMatrixCasesRejectsUnknownParam` | moved | `api/internal/service/matrix_test.go` `TestRPCMatrix`; B10: a body the contract's validation refuses (a field `matrixFill` cannot fill) fails the row |
| `me_test.go` `TestParentCannotReachAdmin` | moved | `api/internal/service/admin_test.go` `TestAdminOnlyMethodsRefuseParents`; B6 |
| `me_test.go` `TestAdminCannotReachMe` | moved | `api/internal/service/me_test.go` `TestAdminIsRefusedOutsideTheAdminMethods`; B6 |
| `me_test.go` `TestUpdateProfile` | moved | `api/internal/service/me_test.go` `TestUpdateProfile`; B6 |
| `me_test.go` `TestUpdateProfileEmptyBodyChangesNothing` | moved | `api/internal/service/me_test.go` `TestUpdateProfileEmptyRequestChangesNothing`; B6 |
| `me_test.go` `TestUpdateProfileRefusals` | moved | `api/internal/service/me_test.go` `TestUpdateProfileRefusals`; B6 |
| `me_test.go` `TestUnitsValidation` | moved | `api/internal/service/me_test.go` `TestUnitsValidation`; B6 |
| `me_test.go` `TestChangePassword` | replaced (§4.2) | the kit's ChangePassword (kit v1.4.0 `go/identity/sessionsvc`), B6 |
| `me_test.go` `TestChangePasswordLength` | replaced (§4.2) | the kit's ChangePassword and its 16-character floor (kit v1.4.0 `go/identity/local`), B6; the parents' floor moved from 12 to 16 (owner, 2026-12-16) |
| `me_test.go` `TestChangePasswordNeverLogsOrEchoesPasswords` | replaced (§4.2) | the kit's ChangePassword (kit v1.4.0 `go/identity/sessionsvc`), B6 |
| `me_test.go` `TestListOwnSessions` | moved | `api/internal/service/me_test.go` `TestParentManagesOwnSessionsThroughTheKit`; B6; expiry is the kit's own test |
| `me_test.go` `TestListOwnSessionsSkipsExpiredOnes` | moved | `api/internal/service/me_test.go` `TestParentManagesOwnSessionsThroughTheKit`; B6; expiry is the kit's own test |
| `me_test.go` `TestDeleteOwnSession` | moved | `api/internal/service/me_test.go` `TestParentManagesOwnSessionsThroughTheKit`; B6; expiry is the kit's own test |
| `me_test.go` `TestChangePasswordCountsAgainstTheLimiter` | replaced (§4.2) | the kit's ChangePassword (kit v1.4.0 `go/identity/sessionsvc`), B6 |
| `meals_test.go` `TestMealRoutes` | moved | `api/internal/service/kidapi/meals_test.go` `TestMealRoutes`; B7 |
| `meals_test.go` `TestMealCreateDefaultsAtToNow` | moved | `api/internal/service/kidapi/meals_test.go` `TestMealCreateDefaultsAtToNow`; B7 |
| `meals_test.go` `TestMealWhatIsRequiredAndTrimmed` | moved | `api/internal/service/kidapi/meals_test.go` `TestMealWhatIsRequiredAndTrimmed`; B7 |
| `meals_test.go` `TestMealValidation` | moved | `api/internal/service/kidapi/meals_test.go` `TestMealValidation`; B7 |
| `meals_test.go` `TestMealList` | moved | `api/internal/service/kidapi/meals_test.go` `TestMealList`; B7 |
| `medications_test.go` `TestMedicationRoutes` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationRoutes`; B7 |
| `medications_test.go` `TestMedicationScheduleViews` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationScheduleViews`; B7 |
| `medications_test.go` `TestMedicationList` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationList`; B7 |
| `medications_test.go` `TestMedicationRoutesRefuseOutsiders` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationRoutesRefuseOutsiders`; B7 |
| `medications_test.go` `TestMedicationValidation` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationValidation`; B7 |
| `medications_test.go` `TestMedicationPatchMerges` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationPatchMerges`; B7 |
| `medications_test.go` `TestMedicationKeepsAnOldStartAfterABirthCorrection` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationKeepsAnOldStartAfterABirthCorrection`; B7 |
| `medications_test.go` `TestMedicationEndOnIsCheckedOnlyWhenChanged` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationEndOnIsCheckedOnlyWhenChanged`; B7 |
| `medications_test.go` `TestMedicationNextDue` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationNextDue`; B7 |
| `medications_test.go` `TestMedicationCap` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationCap`; B7 |
| `medications_test.go` `TestKidZoneChangeMovesCourseNextDue` | moved | `api/internal/service/kidapi/medications_test.go` `TestKidZoneChangeMovesCourseNextDue`; B7 |
| `medications_test.go` `TestMedicationWithAnUnusableKidZone` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationWithAnUnusableKidZone`; B7 |
| `medications_test.go` `TestMedicationNoValuesInLogs` | moved | `api/internal/service/kidapi/medications_test.go` `TestMedicationNoValuesInLogs`; B7 |
| `middleware_test.go` `TestAccessClasses` | moved | `api/internal/service/matrix_test.go` `TestRPCMatrix`; B10: the access classes are the kit chain's |
| `middleware_test.go` `TestOnlyOpenSkipsTheInternalToken` | moved | `api/internal/service/matrix_test.go` `TestRPCMatrix`; B10: the access classes are the kit chain's |
| `middleware_test.go` `TestUnknownAccessClassesAreRefused` | moved | `api/internal/service/matrix_test.go` `TestRPCClassesArePinned`; B10: a served method with no access rule fails the pin; the kit chain refuses a method its table lacks |
| `middleware_test.go` `TestKidAccessClasses` | moved | `api/internal/service/matrix_test.go` `TestRPCMatrix`; B10: the access classes are the kit chain's |
| `middleware_test.go` `TestEmptyConfiguredTokenFailsClosed` | replaced (§4.2) | the kit refuses a short or empty INTERNAL_API_TOKEN at start (`api/cmd/happybabytracker-api/main_test.go` TestServeRefusesAShortInternalToken, kit-owned) |
| `middleware_test.go` `TestUnmatchedRequests` | replaced (§4.2) | no route table: an unknown procedure is the Connect mux's 404 (kit-owned `main.go`); `service` TestRPCClassesArePinned pins every served method |
| `middleware_test.go` `TestBodyIsCappedBeforeAnyHandler` | replaced (§4.2) | the kit's 1 MiB request cap (kit v1.4.2), before any credential is read: `api/cmd/happybabytracker-api/main_test.go` `TestEveryMethodRefusesAnOversizedBody` (kit-owned) |
| `middleware_test.go` `TestStoreFailureIs500WithoutDetail` | moved | `api/internal/service/service_test.go` `TestStoreFailureIsLoggedNotLeaked`; B6; kid RPCs: `kidapi` TestStoreFailureLogsACauseOnTheSingleLine |
| `middleware_test.go` `TestLogRouteIsThePatternNotThePath` | replaced (§4.2) | the kit chain's line names the procedure, never a path value (kit v1.4.0 `go/rpc`); `kidapi` TestLogLeaksCatchesAValueButNotARandomOrMeasuredOne holds its fields |
| `middleware_test.go` `TestRequestIDsAreFresh` | replaced (§4.2) | the kit chain's trace_id (kit v1.4.0 `go/rpc`) |
| `middleware_test.go` `TestRoutesTable` | moved | `api/internal/service/matrix_test.go` `TestRPCClassesArePinned`; B10 |
| `milestones_test.go` `TestMilestonesShape` | moved | `api/internal/service/kidapi/milestones_test.go` `TestMilestonesShape`; B7 |
| `milestones_test.go` `TestMilestonesPositionsThroughAPI` | moved | `api/internal/service/kidapi/milestones_test.go` `TestMilestonesPositionsThroughAPI`; B7 |
| `milestones_test.go` `TestCatalogSpanThroughAPI` | moved | `api/internal/service/kidapi/milestones_test.go` `TestCatalogSpanThroughAPI`; B7 |
| `milestones_test.go` `TestMilestonesWithModuleOff` | moved | `api/internal/service/kidapi/milestones_test.go` `TestMilestonesWithModuleOff`; B7 |
| `milestones_test.go` `TestRolesAndNotFound` | moved | `api/internal/service/kidapi/milestones_test.go` `TestRolesAndNotFound`; B7 |
| `milestones_test.go` `TestMilestoneValidation` | moved | `api/internal/service/kidapi/milestones_test.go` `TestMilestoneValidation`; B7 |
| `milestones_test.go` `TestRetiredRowListed` | moved | `api/internal/service/kidapi/milestones_test.go` `TestRetiredRowListed`; B7 |
| `milestones_test.go` `TestUndoReturnsItemToChecklist` | moved | `api/internal/service/kidapi/milestones_test.go` `TestUndoReturnsItemToChecklist`; B7 |
| `milestones_test.go` `TestNoJudgementInViews` | moved | `api/internal/service/kidapi/milestones_test.go` `TestNoJudgementInViews`; B7 |
| `milestones_test.go` `TestMilestonesNoValuesInLogs` | moved | `api/internal/service/kidapi/milestones_test.go` `TestMilestonesNoValuesInLogs`; B7 |
| `modules_test.go` `TestModulesShape` | moved | `api/internal/service/kidapi/modules_test.go` `TestModulesShape`; B7 |
| `modules_test.go` `TestCaregiverCannotSetModule` | moved | `api/internal/service/kidapi/modules_test.go` `TestCaregiverCannotSetModule`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `modules_test.go` `TestSwitchedOffTrackerKeepsDataAndReturns` | moved | `api/internal/service/kidapi/modules_test.go` `TestSwitchedOffTrackerKeepsDataAndReturns`; B7 |
| `modules_test.go` `TestTimelineDefaultFollowsModules` | moved | `api/internal/service/kidapi/modules_test.go` `TestTimelineDefaultFollowsModules`; B7 |
| `modules_test.go` `TestModuleAndHomeRoutesLogNoValues` | moved | `api/internal/service/kidapi/modules_test.go` `TestModuleAndHomeRoutesLogNoValues`; B7 |
| `ntfy_test.go` `TestNtfyStateAndTurnOn` | moved | `api/internal/service/notifications_test.go` `TestNtfyStateAndTurnOn`; B6 |
| `ntfy_test.go` `TestNtfyServerPrefersThePublicURL` | moved | `api/internal/service/notifications_test.go` `TestNtfyServerPrefersThePublicURL`; B6 |
| `ntfy_test.go` `TestNtfyRegenerateKeepsOptins` | moved | `api/internal/service/notifications_test.go` `TestNtfyRegenerateKeepsOptins`; B6 |
| `ntfy_test.go` `TestNtfyOffDeletesTopicAndOptins` | moved | `api/internal/service/notifications_test.go` `TestNtfyOffDeletesTopicAndOptins`; B6 |
| `ntfy_test.go` `TestNtfyOptins` | moved | `api/internal/service/optins_test.go` `TestNtfyOptins`; B10 |
| `ntfy_test.go` `TestNtfyTopicOfAnotherParent` | moved | `api/internal/service/notifications_test.go` `TestNtfyTopicOfAnotherParent`; B6 |
| `ntfy_test.go` `TestRevokeAndLeaveRemoveOnlyThatKidsNtfyOptin` | moved | `api/internal/service/optins_test.go` `TestRevokeAndLeaveRemoveOnlyThatKidsNtfyOptin`; B10 |
| `ntfy_test.go` `TestDisableRemovesNtfyTopicHTTP` | moved | `api/internal/service/admin_test.go` `TestDisableEndsSessionsAndChannels`; B6 |
| `ntfy_test.go` `TestNtfyRoutesRefuseTheAdmin` | moved | `api/internal/service/me_test.go` `TestAdminIsRefusedOutsideTheAdminMethods`; B6; the opt-ins: `service` TestAdminIsDeniedEveryKidMethod |
| `ntfy_test.go` `TestNtfyOff` | moved | `api/internal/service/notifications_test.go` `TestNtfyOff`; B6; the kid opt-in part joined it in B10 |
| `ntfy_test.go` `TestNtfyIndependentOfWebPush` | moved | `api/internal/service/notifications_test.go` `TestNtfyIndependentOfWebPush`; B6 |
| `ntfy_test.go` `TestNtfyTopicNeverLogged` | moved | `api/internal/service/notifications_test.go` `TestNtfyTopicNeverLogged`; B6; the kid opt-in calls joined it in B10 (log lines len+3 became the chain's, B7) |
| `nursing_test.go` `TestNursingLifecycle` | moved | `api/internal/service/kidapi/nursing_test.go` `TestNursingLifecycle`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `nursing_test.go` `TestNursingCreateValidation` | moved | `api/internal/service/kidapi/nursing_test.go` `TestNursingCreateValidation`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `nursing_test.go` `TestNursingPatch` | moved | `api/internal/service/kidapi/nursing_test.go` `TestNursingPatch`; B7 |
| `nursing_test.go` `TestRunningNursingPatchMovesAnUnswitchedSideSince` | moved | `api/internal/service/kidapi/nursing_test.go` `TestRunningNursingPatchMovesAnUnswitchedSideSince`; B7 |
| `nursing_test.go` `TestRunningNursingRefusesAFutureStart` | moved | `api/internal/service/kidapi/nursing_test.go` `TestRunningNursingRefusesAFutureStart`; B7 |
| `nursing_test.go` `TestNursingWeighIns` | moved | `api/internal/service/kidapi/nursing_test.go` `TestNursingWeighIns`; B7 |
| `nursing_test.go` `TestMilkEstimate` | moved | `api/internal/service/kidapi/nursing_test.go` `TestMilkEstimate`; B7 |
| `nursing_test.go` `TestAfterBelowBefore` | moved | `api/internal/service/kidapi/nursing_test.go` `TestAfterBelowBefore`; B7 |
| `nursing_test.go` `TestWeightValidation` | moved | `api/internal/service/kidapi/nursing_test.go` `TestWeightValidation`; B7 |
| `nursing_test.go` `TestUnchangedTypedWeightKeepsStoredColumns` | moved | `api/internal/service/kidapi/nursing_test.go` `TestUnchangedTypedWeightKeepsStoredColumns`; B7 |
| `nursing_test.go` `TestWeighInIsNotGrowth` | moved | `api/internal/service/kidapi/nursing_test.go` `TestWeighInIsNotGrowth`; B7 |
| `nursing_test.go` `TestNursingViewKeys` | moved | `api/internal/service/kidapi/nursing_test.go` `TestNursingViewKeys`; B7 |
| `nursing_test.go` `TestNursingWeightsNoValuesInLogs` | moved | `api/internal/service/kidapi/nursing_test.go` `TestNursingWeightsNoValuesInLogs`; B7; the chain's line per call: 6 lines became 5 |
| `oidc_test.go` `TestOIDCLoginModes` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): CreateOIDCSession and AUTH_MODE |
| `oidc_test.go` `TestRedeemOIDCModes` | moved | `api/internal/service/invites_test.go` `TestRedeemSSOModes`; B8 |
| `oidc_test.go` `TestRedeemOIDCEndsOtherSessions` | moved | `api/internal/service/invites_test.go` `TestRedeemSSOEndsOtherSessions`; B8 |
| `oidc_test.go` `TestOIDCValidation` | moved | `api/internal/service/invites_test.go` `TestSSOValidation`; B8, the redeem half; the session half is the kit's CreateOIDCSession (§4.2) |
| `oidc_test.go` `TestOIDCValidationOrder` | moved | `api/internal/service/invites_test.go` `TestSSOValidationOrder`; B8, the redeem half; the session half is the kit's (§4.2) |
| `oidc_test.go` `TestOIDCSessionsListTheDeviceLabel` | moved | `api/internal/service/invites_test.go` `TestSSOSessionsListTheDeviceLabel`; B8, the redeem half; the session half is the kit's (§4.2) |
| `oidc_test.go` `TestAdminAfterSSOLoginIsRefusedOnKidRoutes` | moved | `api/internal/service/matrix_test.go` `TestAdminIsDeniedEveryKidMethod`; B10: the role, not the sign-in path, decides |
| `oidc_test.go` `TestOIDCLogCarriesNoSubject` | moved | `api/internal/service/invites_test.go` `TestSSOLogCarriesNoSubject`; B8, the redeem half; the session half is the kit's (§4.2) |
| `oidc_test.go` `TestReauthModes` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestReauthWrongPassword` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestReauthCountsAgainstTheLoginLimiter` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestLinkWindow` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestLinkKeepsTheReauthWindow` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestLinkAlreadyLinked` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestLinkIsPerSession` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestLinkModesAndValidation` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestReauthAndLinkDecodeBeforeTheMode` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestAdminLinkUsesAdminIdentities` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestReauthRefusesTheDummyLiteral` | dropped | the re-auth window and the link routes went (OQ-5; B5): linking is the kit's `/auth/link`, unused under `oidc` (§4.2) |
| `oidc_test.go` `TestChangePasswordRefusesTheDummyLiteral` | replaced (§4.2) | the kit's ChangePassword (kit v1.4.0 `go/identity/sessionsvc`) |
| `providers_test.go` `TestProviderState` | moved | `api/internal/service/catalog_test.go` `TestProviderState`; B6 |
| `providers_test.go` `TestProviderSearchAnswers` | moved | `api/internal/service/catalog_test.go` `TestProviderSearchAnswers`; B6 |
| `providers_test.go` `TestProviderSearchValidation` | moved | `api/internal/service/catalog_test.go` `TestProviderSearchValidation`; B6 |
| `providers_test.go` `TestProviderSearchRateLimit` | moved | `api/internal/service/catalog_test.go` `TestProviderSearchRateLimit`; B6 |
| `providers_test.go` `TestProviderSearchLogsNoTerms` | moved | `api/internal/service/catalog_test.go` `TestProviderSearchLogsNoTerms`; B6 |
| `providers_test.go` `TestProviderSearchRouteFollowsFlag` | moved | `api/internal/service/catalog_test.go` `TestProviderSearchFollowsFlag`; B6 |
| `pumping_test.go` `TestPumpingRoutes` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingRoutes`; B7 |
| `pumping_test.go` `TestPumpingCreateDefaultsStartToNow` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingCreateDefaultsStartToNow`; B7 |
| `pumping_test.go` `TestPumpingDurationBounds` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingDurationBounds`; B7 |
| `pumping_test.go` `TestPumpingValidation` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingValidation`; B7 |
| `pumping_test.go` `TestPumpingEditingNoteKeepsTypedVolume` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingEditingNoteKeepsTypedVolume`; B7 |
| `pumping_test.go` `TestPumpingListRange` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingListRange`; B7 |
| `pumping_test.go` `TestMealAndPumpingValuesStayOutOfLogs` | moved | `api/internal/service/kidapi/pumping_test.go` `TestMealAndPumpingValuesStayOutOfLogs`; B7 |
| `pumping_test.go` `TestAdvancedPumpingCreate` | moved | `api/internal/service/kidapi/pumping_test.go` `TestAdvancedPumpingCreate`; B7 |
| `pumping_test.go` `TestAdvancedPumpingOunces` | moved | `api/internal/service/kidapi/pumping_test.go` `TestAdvancedPumpingOunces`; B7 |
| `pumping_test.go` `TestPumpingSumIsTheTotal` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingSumIsTheTotal`; B7 |
| `pumping_test.go` `TestUnchangedSideIsNotRecomputed` | moved | `api/internal/service/kidapi/pumping_test.go` `TestUnchangedSideIsNotRecomputed`; B7 |
| `pumping_test.go` `TestPumpingSwitchToSimpleAndBack` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPumpingSwitchToSimpleAndBack`; B7 |
| `pumping_test.go` `TestBothVolumeAndSides` | moved | `api/internal/service/kidapi/pumping_test.go` `TestBothVolumeAndSides`; B7 |
| `pumping_test.go` `TestSideBesideSidesMustMatch` | moved | `api/internal/service/kidapi/pumping_test.go` `TestSideBesideSidesMustMatch`; B7 |
| `pumping_test.go` `TestPatchSidesWithMatchingSide` | moved | `api/internal/service/kidapi/pumping_test.go` `TestPatchSidesWithMatchingSide`; B7 |
| `pumping_test.go` `TestSidesValidation` | moved | `api/internal/service/kidapi/pumping_test.go` `TestSidesValidation`; B7 |
| `pumping_test.go` `TestSimplePumpingViewHasEmptySides` | moved | `api/internal/service/kidapi/pumping_test.go` `TestSimplePumpingViewHasEmptySides`; B7 |
| `pumping_test.go` `TestAdvancedPumpingOnTheTimelineAndList` | moved | `api/internal/service/kidapi/pumping_test.go` `TestAdvancedPumpingOnTheTimelineAndList`; B7 |
| `pumping_test.go` `TestAdvancedPumpingRolesAndIdentity` | moved | `api/internal/service/kidapi/pumping_test.go` `TestAdvancedPumpingRolesAndIdentity`; B7 |
| `pumping_test.go` `TestNoSideValuesInLogs` | moved | `api/internal/service/kidapi/pumping_test.go` `TestNoSideValuesInLogs`; B7 |
| `push_test.go` `TestPushState` | moved | `api/internal/service/notifications_test.go` `TestPushState`; B6 |
| `push_test.go` `TestUpsertDevice` | moved | `api/internal/service/notifications_test.go` `TestUpsertDevice`; B6 |
| `push_test.go` `TestUpsertDeviceWithoutALabel` | moved | `api/internal/service/notifications_test.go` `TestUpsertDeviceWithoutALabel`; B6 |
| `push_test.go` `TestDeviceMovesToTheParentWhoRegistersIt` | moved | `api/internal/service/notifications_test.go` `TestDeviceMovesToTheParentWhoRegistersIt`; B6 |
| `push_test.go` `TestEndpointCanonicalised` | moved | `api/internal/service/notifications_test.go` `TestEndpointCanonicalised`; B6 |
| `push_test.go` `TestNewHandlerRefusesPushWithoutAResolver` | dropped | httpapi wiring: `service.Open` always sets a resolver (the system's unless a test gives one), so no sender runs without one |
| `push_test.go` `TestUpsertWithoutAResolverIsAClean500` | dropped | httpapi wiring, as TestNewHandlerRefusesPushWithoutAResolver |
| `push_test.go` `TestPushStateNeedsThePublicKey` | moved | `api/internal/service/notifications_test.go` `TestPushOff`; B10: `service.Open` wires a sender only with the key, so "a sender without a key" is Web Push off |
| `push_test.go` `TestDeviceCap` | moved | `api/internal/service/notifications_test.go` `TestDeviceCap`; B6 |
| `push_test.go` `TestDeviceHostileEndpoints` | moved | `api/internal/service/notifications_test.go` `TestDeviceHostileEndpoints`; B6 |
| `push_test.go` `TestDeviceFakeModeSkipsDNSButKeepsSyntax` | moved | `api/internal/service/notifications_test.go` `TestDeviceFakeModeSkipsDNSButKeepsSyntax`; B6 |
| `push_test.go` `TestDeviceBadKeysAndLabel` | moved | `api/internal/service/notifications_test.go` `TestDeviceBadKeysAndLabel`; B6 |
| `push_test.go` `TestOptins` | moved | `api/internal/service/optins_test.go` `TestOptins`; B10 |
| `push_test.go` `TestRevokeRemovesOptinsHTTP` | moved | `api/internal/service/optins_test.go` `TestRevokeRemovesOptinsHTTP`; B10 |
| `push_test.go` `TestLeaveRemovesOptinsHTTP` | moved | `api/internal/service/optins_test.go` `TestLeaveRemovesOptinsHTTP`; B10 |
| `push_test.go` `TestDisableRemovesDevicesHTTP` | moved | `api/internal/service/admin_test.go` `TestDisableEndsSessionsAndChannels`; B6 |
| `push_test.go` `TestDeviceOfAnotherParentIs404` | moved | `api/internal/service/notifications_test.go` `TestDeviceOfAnotherParentIsNotFound`; B6 |
| `push_test.go` `TestPushRoutesRefuseTheAdmin` | moved | `api/internal/service/me_test.go` `TestAdminIsRefusedOutsideTheAdminMethods`; B6; the opt-ins: `service` TestAdminIsDeniedEveryKidMethod |
| `push_test.go` `TestPushOff` | moved | `api/internal/service/notifications_test.go` `TestPushOff`; B6; the kid opt-in part joined it in B10 |
| `push_test.go` `TestTestPushesReportsTheRecorder` | moved | `api/internal/service/notifications_test.go` `TestFakeSenderRecordsInProcess`; B6 |
| `query_test.go` `TestParseListQuery` | moved | `api/internal/service/kidapi/query_test.go` `TestParseListQuery`; B7 |
| `query_test.go` `TestCursorRoundTrip` | moved | `api/internal/service/kidapi/query_test.go` `TestCursorRoundTrip`; B7 |
| `query_test.go` `TestBadCursor` | moved | `api/internal/service/kidapi/query_test.go` `TestBadCursor`; B7 |
| `respond_test.go` `TestRespondError` | moved | `api/internal/service/kidapi/respond_test.go` `TestRespondError`; B10, on the bridge's copy of `respond.go` |
| `respond_test.go` `TestDecodeJSON` | moved | `api/internal/service/kidapi/respond_test.go` `TestDecodeJSON`; B10, on the bridge's copy of `respond.go` |
| `session_test.go` `TestInternalTokenRequired` | moved | `api/internal/service/matrix_test.go` `TestRPCMatrix`; column no-token: a session without the internal token is unauthenticated |
| `session_test.go` `TestOpenRouteNeedsNoToken` | moved | `api/internal/service/service_test.go` `TestGetStatusIsPublic`; and the Open rows of `service` TestRPCMatrix |
| `session_test.go` `TestAdminLogin` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestAdminLoginWithMixedCaseName` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestParentLogin` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginFailuresLookAlike` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginNormalisesUsername` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginBodyErrors` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginRateLimit` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginRateLimitPerUser` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginLimiterChecksAddressFirst` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginWithoutClientAddressSharesOneBucket` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestSessionShape` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestSessionRequiresToken` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestSessionSlides` | replaced (§4.2) | the kit's sliding sessions (A2; kit v1.4.0 `go/session`); `service` TestSessionPoliciesFollowTenantkitYAML pins 720 h sliding, touched hourly |
| `session_test.go` `TestSessionSlideMovesTheStoredExpiry` | replaced (§4.2) | as TestSessionSlides |
| `session_test.go` `TestExpiredSessionIsRefused` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestDisabledParentSessionIsRefused` | moved | `api/internal/service/matrix_test.go` `TestRPCMatrix`; column disabled; `service` TestDisableEndsSessionsAndChannels |
| `session_test.go` `TestLogout` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLogHasNoIdentifyingText` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginStoresTheDeviceLabel` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLoginRefusesABadDeviceLabel` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn's device_label pattern |
| `session_test.go` `TestAdminLoginIgnoresTheDeviceLabel` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestLogNeverHoldsTheRedesignFields` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn, WhoAmI, SignOut (B6) |
| `session_test.go` `TestPasswordLoginRefusedInOIDC` | replaced (§4.2) | the kit's SessionService (kit v1.4.0 `go/identity/sessionsvc`, `go/session`): SignIn under AUTH_MODE oidc |
| `session_test.go` `TestSessionViewsCarrySSOLinked` | moved | `api/internal/service/me_test.go` `TestProfileShowsSSOLinked`; B6 |
| `sleep_test.go` `TestSleepLifecycle` | moved | `api/internal/service/kidapi/sleep_test.go` `TestSleepLifecycle`; B7 |
| `sleep_test.go` `TestSleepEndAt` | moved | `api/internal/service/kidapi/sleep_test.go` `TestSleepEndAt`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `sleep_test.go` `TestSleepCreateValidation` | moved | `api/internal/service/kidapi/sleep_test.go` `TestSleepCreateValidation`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `sleep_test.go` `TestSleepPatch` | moved | `api/internal/service/kidapi/sleep_test.go` `TestSleepPatch`; B7 |
| `sleep_test.go` `TestTimerRoutesRefuseOutsiders` | moved | `api/internal/service/kidapi/sleep_test.go` `TestTimerRoutesRefuseOutsiders`; B7 |
| `sleep_test.go` `TestTimerRoutesRoles` | moved | `api/internal/service/kidapi/sleep_test.go` `TestTimerRoutesRoles`; B7 |
| `sleep_test.go` `TestTimerListQuery` | moved | `api/internal/service/kidapi/sleep_test.go` `TestTimerListQuery`; B7 |
| `sleep_test.go` `TestTimersNoValueInLogs` | moved | `api/internal/service/kidapi/sleep_test.go` `TestTimersNoValueInLogs`; B7 |
| `sleep_test.go` `TestRunningSleepRefusesAFutureStart` | moved | `api/internal/service/kidapi/sleep_test.go` `TestRunningSleepRefusesAFutureStart`; B7 |
| `summary_test.go` `TestSummaryShapeAndZeroDays` | moved | `api/internal/service/kidapi/summary_test.go` `TestSummaryShapeAndZeroDays`; B7 |
| `summary_test.go` `TestSummaryKidZoneNotServerZone` | moved | `api/internal/service/kidapi/summary_test.go` `TestSummaryKidZoneNotServerZone`; B7 |
| `summary_test.go` `TestSummaryRangeLimit` | moved | `api/internal/service/kidapi/summary_test.go` `TestSummaryRangeLimit`; B7 |
| `symptoms_test.go` `TestSymptomRoutes` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomRoutes`; B7 |
| `symptoms_test.go` `TestSymptomValidation` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomValidation`; B7 |
| `symptoms_test.go` `TestSymptomTemperatureEdges` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomTemperatureEdges`; B7 |
| `symptoms_test.go` `TestSymptomPatchMerges` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomPatchMerges`; B7 |
| `symptoms_test.go` `TestSymptomChangeAcrossFever` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomChangeAcrossFever`; B7 |
| `symptoms_test.go` `TestSymptomOtherText` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomOtherText`; B7 |
| `symptoms_test.go` `TestSymptomList` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomList`; B7 |
| `symptoms_test.go` `TestSymptomNoValuesInLogs` | moved | `api/internal/service/kidapi/symptoms_test.go` `TestSymptomNoValuesInLogs`; B7 |
| `testkit_test.go` `TestMain` | moved | `api/internal/service/kidapi/testkit_test.go` `TestMain`; B7: the harness's entry point, not a test |
| `testkit_test.go` `TestLogLeaksCatchesAValueButNotARandomOrMeasuredOne` | moved | `api/internal/service/kidapi/cause_log_test.go` `TestLogLeaksCatchesAValueButNotARandomOrMeasuredOne`; B10, on the chain's fields |
| `timeline_test.go` `TestTimelineMergesInOrderAcrossTrackers` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelineMergesInOrderAcrossTrackers`; B7 |
| `timeline_test.go` `TestTimelinePagingWithEqualTimestamps` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelinePagingWithEqualTimestamps`; B7 |
| `timeline_test.go` `TestTimelineTypesFilter` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelineTypesFilter`; B7; case dropped: a repeated query parameter the contract cannot carry |
| `timeline_test.go` `TestTimelineRangeIsHalfOpen` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelineRangeIsHalfOpen`; B7 |
| `timeline_test.go` `TestTimelineOtherKidsEntriesNeverAppear` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelineOtherKidsEntriesNeverAppear`; B7 |
| `timeline_test.go` `TestTimelineSymptomType` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelineSymptomType`; B7 |
| `timeline_test.go` `TestTimelineDefaultTypesFollowTheSicknessModule` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelineDefaultTypesFollowTheSicknessModule`; B7 |
| `timeline_test.go` `TestTimelineListsVisits` | moved | `api/internal/service/kidapi/timeline_test.go` `TestTimelineListsVisits`; B7 |
| `tummy_test.go` `TestTummyLifecycle` | moved | `api/internal/service/kidapi/tummy_test.go` `TestTummyLifecycle`; B7 |
| `tummy_test.go` `TestTummyEndAt` | moved | `api/internal/service/kidapi/tummy_test.go` `TestTummyEndAt`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `tummy_test.go` `TestTummyCreateValidation` | moved | `api/internal/service/kidapi/tummy_test.go` `TestTummyCreateValidation`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `tummy_test.go` `TestTummyPatch` | moved | `api/internal/service/kidapi/tummy_test.go` `TestTummyPatch`; B7 |
| `tummy_test.go` `TestTummyAndSleepExcludeEachOther` | moved | `api/internal/service/kidapi/tummy_test.go` `TestTummyAndSleepExcludeEachOther`; B7 |
| `vaccines_test.go` `TestVaccinesShape` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestVaccinesShape`; B7, the kid part; the catalogue part is `service` TestVaccineSchemasAndCatalogue |
| `vaccines_test.go` `TestVaccinesRoutesRoles` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestVaccinesRoutesRoles`; B7, the kid part; the catalogue part is `service` TestAdminIsRefusedOutsideTheAdminMethods |
| `vaccines_test.go` `TestVaccinationValidation` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestVaccinationValidation`; B7 |
| `vaccines_test.go` `TestSwitchSchema` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestSwitchSchema`; B7 |
| `vaccines_test.go` `TestDismissBefore` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestDismissBefore`; B7 |
| `vaccines_test.go` `TestNoSchema` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestNoSchema`; B7; compares values, not key order |
| `vaccines_test.go` `TestFailedLoadAnswers503` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestFailedLoadAnswers503`; B7, the kid part; the catalogue part is `service` TestFailedVaccineLoadIsUnavailable |
| `vaccines_test.go` `TestVaccinesNoValuesInLogs` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestVaccinesNoValuesInLogs`; B7 |
| `vaccines_test.go` `TestKidVaccineSchema` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestKidVaccineSchema`; B7 |
| `vaccines_test.go` `TestRetiredSchemaNeverBlocksAKidEdit` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestRetiredSchemaNeverBlocksAKidEdit`; B7 |
| `vaccines_test.go` `TestDismissalOnlyForLinesTheKidSees` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestDismissalOnlyForLinesTheKidSees`; B7 |
| `vaccines_test.go` `TestVaccinationEdgesOverHTTP` | moved | `api/internal/service/kidapi/vaccines_test.go` `TestVaccinationEdgesOverHTTP`; B7 |
| `visits_test.go` `TestVisitRoutes` | moved | `api/internal/service/kidapi/visits_test.go` `TestVisitRoutes`; B7 |
| `visits_test.go` `TestVisitValidationOrder` | moved | `api/internal/service/kidapi/visits_test.go` `TestVisitValidationOrder`; B7 |
| `visits_test.go` `TestVisitListOrderAndRange` | moved | `api/internal/service/kidapi/visits_test.go` `TestVisitListOrderAndRange`; B7 |
| `visits_test.go` `TestVisitNotFoundParity` | moved | `api/internal/service/kidapi/visits_test.go` `TestVisitNotFoundParity`; B7 |
| `visits_test.go` `TestOutcomeRecordsLinkedRows` | moved | `api/internal/service/kidapi/visits_test.go` `TestOutcomeRecordsLinkedRows`; B7 |
| `visits_test.go` `TestOutcomeDefaultsUseKidDate` | moved | `api/internal/service/kidapi/visits_test.go` `TestOutcomeDefaultsUseKidDate`; B7 |
| `visits_test.go` `TestOutcomeFieldPaths` | moved | `api/internal/service/kidapi/visits_test.go` `TestOutcomeFieldPaths`; B7; cases dropped: unknown keys that, ignored, change state (owner's review of PR #52) |
| `visits_test.go` `TestOutcomeWithoutSchedules` | moved | `api/internal/service/kidapi/visits_test.go` `TestOutcomeWithoutSchedules`; B7 |
| `visits_test.go` `TestVisitCalendar` | moved | `api/internal/service/kidapi/visits_test.go` `TestVisitCalendar`; B7 |
| `visits_test.go` `TestProviderChangeClearsNPI` | moved | `api/internal/service/kidapi/visits_test.go` `TestProviderChangeClearsNPI`; B7 |

### `api/internal/ics`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `ics_test.go` `TestGeneric` | kept | `api/internal/ics/ics_test.go` `TestGeneric` |
| `ics_test.go` `TestFullAndEscaping` | kept | `api/internal/ics/ics_test.go` `TestFullAndEscaping` |
| `ics_test.go` `TestCancelledHasNoAlarm` | kept | `api/internal/ics/ics_test.go` `TestCancelledHasNoAlarm` |
| `ics_test.go` `TestFoldingKeepsRunesWhole` | kept | `api/internal/ics/ics_test.go` `TestFoldingKeepsRunesWhole` |
| `ics_test.go` `TestInstantsAreUTCAcrossDST` | kept | `api/internal/ics/ics_test.go` `TestInstantsAreUTCAcrossDST` |

### `api/internal/kidtime`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `kidtime_test.go` `TestDayBoundsDST` | kept | `api/internal/kidtime/kidtime_test.go` `TestDayBoundsDST` |
| `kidtime_test.go` `TestDayBoundsMidnightEdge` | kept | `api/internal/kidtime/kidtime_test.go` `TestDayBoundsMidnightEdge` |
| `kidtime_test.go` `TestDayBoundsLaEvening` | kept | `api/internal/kidtime/kidtime_test.go` `TestDayBoundsLaEvening` |
| `kidtime_test.go` `TestParseDate` | kept | `api/internal/kidtime/kidtime_test.go` `TestParseDate` |
| `kidtime_test.go` `TestAgeMonths` | kept | `api/internal/kidtime/kidtime_test.go` `TestAgeMonths` |
| `kidtime_test.go` `TestBandFor` | kept | `api/internal/kidtime/kidtime_test.go` `TestBandFor` |
| `kidtime_test.go` `TestBandStart` | kept | `api/internal/kidtime/kidtime_test.go` `TestBandStart` |
| `kidtime_test.go` `TestBandStartAgreesWithAgeMonths` | kept | `api/internal/kidtime/kidtime_test.go` `TestBandStartAgreesWithAgeMonths` |
| `kidtime_test.go` `TestAgeDays` | kept | `api/internal/kidtime/kidtime_test.go` `TestAgeDays` |
| `kidtime_test.go` `TestCorrectionDays` | kept | `api/internal/kidtime/kidtime_test.go` `TestCorrectionDays` |
| `kidtime_test.go` `TestAgeBasisOn` | kept | `api/internal/kidtime/kidtime_test.go` `TestAgeBasisOn` |
| `kidtime_test.go` `TestCorrectedBirthDate` | kept | `api/internal/kidtime/kidtime_test.go` `TestCorrectedBirthDate` |
| `kidtime_test.go` `TestAgeMonthsAndBandStartHideTheBadDate` | kept | `api/internal/kidtime/kidtime_test.go` `TestAgeMonthsAndBandStartHideTheBadDate` |
| `kidtime_test.go` `TestAddAge` | kept | `api/internal/kidtime/kidtime_test.go` `TestAddAge` |
| `kidtime_test.go` `TestAddAgeIsCivilInEveryZone` | kept | `api/internal/kidtime/kidtime_test.go` `TestAddAgeIsCivilInEveryZone` |

### `api/internal/milestones`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `catalog_test.go` `TestParseValidCatalog` | kept | `api/internal/milestones/catalog_test.go` `TestParseValidCatalog` |
| `catalog_test.go` `TestParseWithoutOmitted` | kept | `api/internal/milestones/catalog_test.go` `TestParseWithoutOmitted` |
| `catalog_test.go` `TestParseRefusals` | kept | `api/internal/milestones/catalog_test.go` `TestParseRefusals` |
| `catalog_test.go` `TestParseAcceptsTheTextCap` | kept | `api/internal/milestones/catalog_test.go` `TestParseAcceptsTheTextCap` |
| `data_test.go` `TestShippedCatalogLoads` | kept | `api/internal/milestones/data_test.go` `TestShippedCatalogLoads` |
| `data_test.go` `TestShippedIDsStay` | kept | `api/internal/milestones/data_test.go` `TestShippedIDsStay` |
| `data_test.go` `TestPinnedItems` | kept | `api/internal/milestones/data_test.go` `TestPinnedItems` |
| `data_test.go` `TestEveryAgeHasEveryDomain` | kept | `api/internal/milestones/data_test.go` `TestEveryAgeHasEveryDomain` |
| `data_test.go` `TestNoJudgementWords` | kept | `api/internal/milestones/data_test.go` `TestNoJudgementWords` |
| `load_test.go` `TestLoadIsIdempotent` | kept | `api/internal/milestones/load_test.go` `TestLoadIsIdempotent` |
| `load_test.go` `TestLoadRemembersAFailure` | kept | `api/internal/milestones/load_test.go` `TestLoadRemembersAFailure` |
| `load_test.go` `TestLoadFromNamesAParseFailure` | kept | `api/internal/milestones/load_test.go` `TestLoadFromNamesAParseFailure` |
| `load_test.go` `TestLoadFromAMissingFile` | kept | `api/internal/milestones/load_test.go` `TestLoadFromAMissingFile` |
| `load_test.go` `TestLookupFindsRetiredItems` | kept | `api/internal/milestones/load_test.go` `TestLookupFindsRetiredItems` |
| `load_test.go` `TestAgesAreDistinctActiveAndAscending` | kept | `api/internal/milestones/load_test.go` `TestAgesAreDistinctActiveAndAscending` |
| `load_test.go` `TestAccessorsReturnCopies` | kept | `api/internal/milestones/load_test.go` `TestAccessorsReturnCopies` |
| `review_test.go` `TestPDFDifferencesNameShippedItems` | kept | `api/internal/milestones/review_test.go` `TestPDFDifferencesNameShippedItems` |
| `review_test.go` `TestReviewDocIsCurrent` | kept | `api/internal/milestones/review_test.go` `TestReviewDocIsCurrent` |
| `review_test.go` `TestRenderMarkdown` | kept | `api/internal/milestones/review_test.go` `TestRenderMarkdown` |
| `window_test.go` `TestAgeBasis` | kept | `api/internal/milestones/window_test.go` `TestAgeBasis` |
| `window_test.go` `TestPositions` | kept | `api/internal/milestones/window_test.go` `TestPositions` |
| `window_test.go` `TestCatalogShown` | kept | `api/internal/milestones/window_test.go` `TestCatalogShown` |

### `api/internal/model`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `model_test.go` `TestNewIDIsUUIDv7` | kept | `api/internal/model/model_test.go` `TestNewIDIsUUIDv7` |
| `model_test.go` `TestCanonicalContents` | kept | `api/internal/model/model_test.go` `TestCanonicalContents` |
| `model_test.go` `TestPumpingSideSet` | kept | `api/internal/model/model_test.go` `TestPumpingSideSet` |
| `registry_test.go` `TestRegistryGolden` | kept | `api/internal/model/registry_test.go` `TestRegistryGolden` |
| `registry_test.go` `TestRegistryInvariants` | kept | `api/internal/model/registry_test.go` `TestRegistryInvariants` |
| `registry_test.go` `TestDerivedLists` | kept | `api/internal/model/registry_test.go` `TestDerivedLists` |

### `api/internal/npi`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `npi_test.go` `TestSearchRequest` | kept | `api/internal/npi/npi_test.go` `TestSearchRequest` |
| `npi_test.go` `TestSearchMapsShape` | kept | `api/internal/npi/npi_test.go` `TestSearchMapsShape` |
| `npi_test.go` `TestSearchKeepsOnlyPracticeLocationMatches` | kept | `api/internal/npi/npi_test.go` `TestSearchKeepsOnlyPracticeLocationMatches` |
| `npi_test.go` `TestAuthorizedOfficialNeverSurfaces` | kept | `api/internal/npi/npi_test.go` `TestAuthorizedOfficialNeverSurfaces` |
| `npi_test.go` `TestSearchDrops` | kept | `api/internal/npi/npi_test.go` `TestSearchDrops` |
| `npi_test.go` `TestMoreWhenUpstreamFull` | kept | `api/internal/npi/npi_test.go` `TestMoreWhenUpstreamFull` |
| `npi_test.go` `TestErrorsBodyIsUpstreamError` | kept | `api/internal/npi/npi_test.go` `TestErrorsBodyIsUpstreamError` |
| `npi_test.go` `TestUpstreamFailures` | kept | `api/internal/npi/npi_test.go` `TestUpstreamFailures` |
| `npi_test.go` `TestInFlightCap` | kept | `api/internal/npi/npi_test.go` `TestInFlightCap` |
| `npi_test.go` `TestEmpty` | kept | `api/internal/npi/npi_test.go` `TestEmpty` |
| `npi_test.go` `TestSearchCachesNormalisedQuery` | kept | `api/internal/npi/npi_test.go` `TestSearchCachesNormalisedQuery` |
| `npi_test.go` `TestSearchErrorsAreNotCached` | kept | `api/internal/npi/npi_test.go` `TestSearchErrorsAreNotCached` |
| `npi_test.go` `TestCacheBound` | kept | `api/internal/npi/npi_test.go` `TestCacheBound` |
| `npi_test.go` `TestCacheEvictsExpiredFirst` | kept | `api/internal/npi/npi_test.go` `TestCacheEvictsExpiredFirst` |
| `valid_test.go` `TestValid` | kept | `api/internal/npi/valid_test.go` `TestValid` |

### `api/internal/ntfy`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `config_test.go` `TestLoadConfigOff` | kept | `api/internal/ntfy/config_test.go` `TestLoadConfigOff` |
| `config_test.go` `TestLoadConfigOn` | kept | `api/internal/ntfy/config_test.go` `TestLoadConfigOn` |
| `config_test.go` `TestLoadConfigRefuses` | kept | `api/internal/ntfy/config_test.go` `TestLoadConfigRefuses` |
| `config_test.go` `TestLoadConfigNamesTheFirstOffender` | kept | `api/internal/ntfy/config_test.go` `TestLoadConfigNamesTheFirstOffender` |
| `publish_test.go` `TestPublishBody` | kept | `api/internal/ntfy/publish_test.go` `TestPublishBody` |
| `publish_test.go` `TestPublishOmitsAnEmptyClick` | kept | `api/internal/ntfy/publish_test.go` `TestPublishOmitsAnEmptyClick` |
| `publish_test.go` `TestPublishAuthorizationOnlyWithAToken` | kept | `api/internal/ntfy/publish_test.go` `TestPublishAuthorizationOnlyWithAToken` |
| `publish_test.go` `TestPublishStatuses` | kept | `api/internal/ntfy/publish_test.go` `TestPublishStatuses` |
| `publish_test.go` `TestPublishRetryAfter` | kept | `api/internal/ntfy/publish_test.go` `TestPublishRetryAfter` |
| `publish_test.go` `TestPublishDoesNotFollowRedirects` | kept | `api/internal/ntfy/publish_test.go` `TestPublishDoesNotFollowRedirects` |
| `publish_test.go` `TestPublishNetworkFaultsRetryAndLeakNothing` | kept | `api/internal/ntfy/publish_test.go` `TestPublishNetworkFaultsRetryAndLeakNothing` |
| `publish_test.go` `TestPublishTimeoutRetries` | kept | `api/internal/ntfy/publish_test.go` `TestPublishTimeoutRetries` |
| `publish_test.go` `TestPublishDefaultTimeout` | kept | `api/internal/ntfy/publish_test.go` `TestPublishDefaultTimeout` |
| `publish_test.go` `TestPublishHonoursACancelledContext` | kept | `api/internal/ntfy/publish_test.go` `TestPublishHonoursACancelledContext` |
| `publish_test.go` `TestPublishReadsAtMostTheCapOfTheResponse` | kept | `api/internal/ntfy/publish_test.go` `TestPublishReadsAtMostTheCapOfTheResponse` |
| `publish_test.go` `TestPublishRefusesWithoutSending` | kept | `api/internal/ntfy/publish_test.go` `TestPublishRefusesWithoutSending` |
| `publish_test.go` `TestPublisherTransport` | kept | `api/internal/ntfy/publish_test.go` `TestPublisherTransport` |
| `publish_test.go` `TestNewPublisherNeedsAURL` | kept | `api/internal/ntfy/publish_test.go` `TestNewPublisherNeedsAURL` |

### `api/internal/push`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `encrypt_test.go` `TestRFC8291Vector` | kept | `api/internal/push/encrypt_test.go` `TestRFC8291Vector` |
| `encrypt_test.go` `TestRoundTripAndLimits` | kept | `api/internal/push/encrypt_test.go` `TestRoundTripAndLimits` |
| `encrypt_test.go` `TestEncryptRefusesBadKeys` | kept | `api/internal/push/encrypt_test.go` `TestEncryptRefusesBadKeys` |
| `encrypt_test.go` `TestParseKeys` | kept | `api/internal/push/encrypt_test.go` `TestParseKeys` |
| `encrypt_test.go` `TestEncryptRefusesNilEphemeralKey` | kept | `api/internal/push/encrypt_test.go` `TestEncryptRefusesNilEphemeralKey` |
| `encrypt_test.go` `TestRFC8291VectorDecrypts` | kept | `api/internal/push/encrypt_test.go` `TestRFC8291VectorDecrypts` |
| `recorder_test.go` `TestRecorderKeepsSendsInOrder` | kept | `api/internal/push/recorder_test.go` `TestRecorderKeepsSendsInOrder` |
| `recorder_test.go` `TestRecorderRefusesLikeTheRealPath` | kept | `api/internal/push/recorder_test.go` `TestRecorderRefusesLikeTheRealPath` |
| `recorder_test.go` `TestRecordedSendCarriesNoEndpointOrKey` | kept | `api/internal/push/recorder_test.go` `TestRecordedSendCarriesNoEndpointOrKey` |
| `send_test.go` `TestSendHeadersAndBody` | kept | `api/internal/push/send_test.go` `TestSendHeadersAndBody` |
| `send_test.go` `TestSendTTLBounds` | kept | `api/internal/push/send_test.go` `TestSendTTLBounds` |
| `send_test.go` `TestSendFreshKeyAndSaltPerMessage` | kept | `api/internal/push/send_test.go` `TestSendFreshKeyAndSaltPerMessage` |
| `send_test.go` `TestSendClassifiesStatuses` | kept | `api/internal/push/send_test.go` `TestSendClassifiesStatuses` |
| `send_test.go` `TestSendTimeoutAndNetworkRetry` | kept | `api/internal/push/send_test.go` `TestSendTimeoutAndNetworkRetry` |
| `send_test.go` `TestSendDefaultTimeoutIsPushTimeout` | kept | `api/internal/push/send_test.go` `TestSendDefaultTimeoutIsPushTimeout` |
| `send_test.go` `TestSendRefusesBeforeSending` | kept | `api/internal/push/send_test.go` `TestSendRefusesBeforeSending` |
| `send_test.go` `TestDialCheckRefusesPrivateAddressThroughDNS` | kept | `api/internal/push/send_test.go` `TestDialCheckRefusesPrivateAddressThroughDNS` |
| `send_test.go` `TestControlRefusesWithoutResolveCheck` | kept | `api/internal/push/send_test.go` `TestControlRefusesWithoutResolveCheck` |
| `send_test.go` `TestDialCarriesThePushTimeout` | kept | `api/internal/push/send_test.go` `TestDialCarriesThePushTimeout` |
| `send_test.go` `TestTransportLimits` | kept | `api/internal/push/send_test.go` `TestTransportLimits` |
| `send_test.go` `TestStalledHandshakeIsClosed` | kept | `api/internal/push/send_test.go` `TestStalledHandshakeIsClosed` |
| `send_test.go` `TestConcurrentSendsToOneHTTP1Host` | kept | `api/internal/push/send_test.go` `TestConcurrentSendsToOneHTTP1Host` |
| `send_test.go` `TestDefaultTransportTimeoutsArePushTimeout` | kept | `api/internal/push/send_test.go` `TestDefaultTransportTimeoutsArePushTimeout` |
| `send_test.go` `TestNewSenderRefusesNilWiring` | kept | `api/internal/push/send_test.go` `TestNewSenderRefusesNilWiring` |
| `send_test.go` `TestDialerControlRefusesTheConnectedAddress` | kept | `api/internal/push/send_test.go` `TestDialerControlRefusesTheConnectedAddress` |
| `send_test.go` `TestResultCarriesNoText` | kept | `api/internal/push/send_test.go` `TestResultCarriesNoText` |
| `validate_test.go` `TestValidateEndpointRefusesSyntax` | kept | `api/internal/push/validate_test.go` `TestValidateEndpointRefusesSyntax` |
| `validate_test.go` `TestValidateEndpointRefusesResolvedAddresses` | kept | `api/internal/push/validate_test.go` `TestValidateEndpointRefusesResolvedAddresses` |
| `validate_test.go` `TestValidateEndpointAccepts` | kept | `api/internal/push/validate_test.go` `TestValidateEndpointAccepts` |
| `validate_test.go` `TestValidateEndpointSyntax` | kept | `api/internal/push/validate_test.go` `TestValidateEndpointSyntax` |
| `validate_test.go` `TestNonGlobalPrefixesAreTight` | kept | `api/internal/push/validate_test.go` `TestNonGlobalPrefixesAreTight` |
| `vapid_test.go` `TestParsePrivateKeyAndPublicKey` | kept | `api/internal/push/vapid_test.go` `TestParsePrivateKeyAndPublicKey` |
| `vapid_test.go` `TestParsePrivateKeyRefuses` | kept | `api/internal/push/vapid_test.go` `TestParsePrivateKeyRefuses` |
| `vapid_test.go` `TestNewSignerRefuses` | kept | `api/internal/push/vapid_test.go` `TestNewSignerRefuses` |
| `vapid_test.go` `TestAuthorization` | kept | `api/internal/push/vapid_test.go` `TestAuthorization` |

### `api/internal/reminders`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `worker_test.go` `TestOneSendPerOptedInTarget` | kept | `api/internal/reminders/worker_test.go` `TestOneSendPerOptedInTarget` |
| `worker_test.go` `TestNoChannelsStillMaterialises` | kept | `api/internal/reminders/worker_test.go` `TestNoChannelsStillMaterialises` |
| `worker_test.go` `TestEachTargetOnItsOwn` | kept | `api/internal/reminders/worker_test.go` `TestEachTargetOnItsOwn` |
| `worker_test.go` `TestNoDuplicateAfterRestartMidSend` | kept | `api/internal/reminders/worker_test.go` `TestNoDuplicateAfterRestartMidSend` |
| `worker_test.go` `TestDoseBeforePushCancels` | kept | `api/internal/reminders/worker_test.go` `TestDoseBeforePushCancels` |
| `worker_test.go` `TestNtfyRefusalLogsOncePerTickAndIsNotRetried` | kept | `api/internal/reminders/worker_test.go` `TestNtfyRefusalLogsOncePerTickAndIsNotRetried` |
| `worker_test.go` `TestAFailingStepRunsTheRest` | kept | `api/internal/reminders/worker_test.go` `TestAFailingStepRunsTheRest` |
| `worker_test.go` `TestADeliveryDeletedMidSendIsNotAFailure` | kept | `api/internal/reminders/worker_test.go` `TestADeliveryDeletedMidSendIsNotAFailure` |
| `worker_test.go` `TestABadZoneDoesNotStopOtherKids` | kept | `api/internal/reminders/worker_test.go` `TestABadZoneDoesNotStopOtherKids` |
| `worker_test.go` `TestRunReturnsOnCancel` | kept | `api/internal/reminders/worker_test.go` `TestRunReturnsOnCancel` |

### `api/internal/schedule`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `schedule_test.go` `TestEveryOrdinaryDay` | kept | `api/internal/schedule/schedule_test.go` `TestEveryOrdinaryDay` |
| `schedule_test.go` `TestEveryKeepsAbsoluteGridAcrossDST` | kept | `api/internal/schedule/schedule_test.go` `TestEveryKeepsAbsoluteGridAcrossDST` |
| `schedule_test.go` `TestTimesDSTResolution` | kept | `api/internal/schedule/schedule_test.go` `TestTimesDSTResolution` |
| `schedule_test.go` `TestTimesGapCollapsesToOneOccurrence` | kept | `api/internal/schedule/schedule_test.go` `TestTimesGapCollapsesToOneOccurrence` |
| `schedule_test.go` `TestMidnightDSTEndOn` | kept | `api/internal/schedule/schedule_test.go` `TestMidnightDSTEndOn` |
| `schedule_test.go` `TestEndOnIsInclusive` | kept | `api/internal/schedule/schedule_test.go` `TestEndOnIsInclusive` |
| `schedule_test.go` `TestCourseStartingMidDaySkipsEarlierTime` | kept | `api/internal/schedule/schedule_test.go` `TestCourseStartingMidDaySkipsEarlierTime` |
| `schedule_test.go` `TestCourseEndingTodayAndEndOnBeforeStart` | kept | `api/internal/schedule/schedule_test.go` `TestCourseEndingTodayAndEndOnBeforeStart` |
| `schedule_test.go` `TestFromToInclusive` | kept | `api/internal/schedule/schedule_test.go` `TestFromToInclusive` |
| `schedule_test.go` `TestNext` | kept | `api/internal/schedule/schedule_test.go` `TestNext` |
| `schedule_test.go` `TestInactiveAndNoneYieldNothing` | kept | `api/internal/schedule/schedule_test.go` `TestInactiveAndNoneYieldNothing` |
| `schedule_test.go` `TestLeapDayAndYearEnd` | kept | `api/internal/schedule/schedule_test.go` `TestLeapDayAndYearEnd` |
| `schedule_test.go` `TestDayEnd` | kept | `api/internal/schedule/schedule_test.go` `TestDayEnd` |
| `schedule_test.go` `TestValid` | kept | `api/internal/schedule/schedule_test.go` `TestValid` |
| `schedule_test.go` `TestOccurrencesAreBounded` | kept | `api/internal/schedule/schedule_test.go` `TestOccurrencesAreBounded` |
| `schedule_test.go` `TestOccurrenceProperties` | kept | `api/internal/schedule/schedule_test.go` `TestOccurrenceProperties` |
| `schedule_test.go` `TestEveryFarFromStart` | kept | `api/internal/schedule/schedule_test.go` `TestEveryFarFromStart` |
| `schedule_test.go` `TestEveryStartAfterFrom` | kept | `api/internal/schedule/schedule_test.go` `TestEveryStartAfterFrom` |
| `schedule_test.go` `TestTimesFromDayBeforeResolvesIntoFromsDay` | kept | `api/internal/schedule/schedule_test.go` `TestTimesFromDayBeforeResolvesIntoFromsDay` |

### `api/internal/store`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `access_test.go` `TestKidReminderOverdueMinutesRoundTrip` | kept | `api/internal/store/access_test.go` `TestKidReminderOverdueMinutesRoundTrip` |
| `access_test.go` `TestCreateKidStoresKidAndGuardianGrant` | kept | `api/internal/store/access_test.go` `TestCreateKidStoresKidAndGuardianGrant` |
| `access_test.go` `TestKidsForOrderAndRoles` | kept | `api/internal/store/access_test.go` `TestKidsForOrderAndRoles` |
| `access_test.go` `TestUpdateKid` | kept | `api/internal/store/access_test.go` `TestUpdateKid` |
| `access_test.go` `TestDeleteKidCascadesOnlyItsGrants` | kept | `api/internal/store/access_test.go` `TestDeleteKidCascadesOnlyItsGrants` |
| `access_test.go` `TestAccessListMarksADisabledParent` | kept | `api/internal/store/access_test.go` `TestAccessListMarksADisabledParent` |
| `access_test.go` `TestAccessListOrder` | kept | `api/internal/store/access_test.go` `TestAccessListOrder` |
| `access_test.go` `TestSetAccess` | kept | `api/internal/store/access_test.go` `TestSetAccess` |
| `access_test.go` `TestLastGuardianInTheStore` | kept | `api/internal/store/access_test.go` `TestLastGuardianInTheStore` |
| `access_test.go` `TestDisableChecksEveryKidTheParentGuards` | kept | `api/internal/store/access_test.go` `TestDisableChecksEveryKidTheParentGuards` |
| `access_test.go` `TestConcurrentRevokes` | kept | `api/internal/store/access_test.go` `TestConcurrentRevokes` |
| `access_test.go` `TestConcurrentLeaveAndDisable` | kept | `api/internal/store/access_test.go` `TestConcurrentLeaveAndDisable` |
| `access_test.go` `TestCreateKidByDisabledCreatorStoresNothing` | kept | `api/internal/store/access_test.go` `TestCreateKidByDisabledCreatorStoresNothing` |
| `access_test.go` `TestRevokedActorCannotRegrant` | kept | `api/internal/store/access_test.go` `TestRevokedActorCannotRegrant` |
| `access_test.go` `TestDowngradedActorIsForbidden` | kept | `api/internal/store/access_test.go` `TestDowngradedActorIsForbidden` |
| `access_test.go` `TestConcurrentRevokeAndRegrant` | kept | `api/internal/store/access_test.go` `TestConcurrentRevokeAndRegrant` |
| `access_test.go` `TestDisabledActorHasNoGrant` | kept | `api/internal/store/access_test.go` `TestDisabledActorHasNoGrant` |
| `access_test.go` `TestConcurrentDisableAndDelete` | kept | `api/internal/store/access_test.go` `TestConcurrentDisableAndDelete` |
| `access_test.go` `TestEntryCountCoversTheDailyTrackersOfOneKid` | kept | `api/internal/store/access_test.go` `TestEntryCountCoversTheDailyTrackersOfOneKid` |
| `admins_test.go` `TestCreateFirstAdminOnce` | kept | `api/internal/store/admins_test.go` `TestCreateFirstAdminOnce` |
| `admins_test.go` `TestAdminSSOLinked` | kept | `api/internal/store/admins_test.go` `TestAdminSSOLinked` |
| `admins_test.go` `TestCreateFirstAdminRefusesAParentsName` | kept | `api/internal/store/admins_test.go` `TestCreateFirstAdminRefusesAParentsName` |
| `admins_test.go` `TestCreateParentRefusesTheAdminsName` | kept | `api/internal/store/admins_test.go` `TestCreateParentRefusesTheAdminsName` |
| `admins_test.go` `TestOIDCIdentityIndexes` | dropped | a legacy index; one identity per issuer is the code's rule now (B5; `store` TestLinkIdentity) |
| `admins_test.go` `TestSetAdminPassword` | kept | `api/internal/store/admins_test.go` `TestSetAdminPassword` |
| `admins_test.go` `TestSetAdminPasswordAddsAMissingLocalRow` | kept | `api/internal/store/admins_test.go` `TestSetAdminPasswordAddsAMissingLocalRow` |
| `admins_test.go` `TestUnlinkAdminSSO` | kept | `api/internal/store/admins_test.go` `TestUnlinkAdminSSO` |
| `bottles_test.go` `TestBottleCRUD` | kept | `api/internal/store/bottles_test.go` `TestBottleCRUD` |
| `bottles_test.go` `TestBottleBelongsToItsKid` | kept | `api/internal/store/bottles_test.go` `TestBottleBelongsToItsKid` |
| `bottles_test.go` `TestBottleWriteByDisabledActor` | kept | `api/internal/store/bottles_test.go` `TestBottleWriteByDisabledActor` |
| `bottles_test.go` `TestEditingNoteKeepsTypedVolume` | kept | `api/internal/store/bottles_test.go` `TestEditingNoteKeepsTypedVolume` |
| `bottles_test.go` `TestMixedBottleContents` | kept | `api/internal/store/bottles_test.go` `TestMixedBottleContents` |
| `bottles_test.go` `TestListNewestFirstWithEqualTimestamps` | kept | `api/internal/store/bottles_test.go` `TestListNewestFirstWithEqualTimestamps` |
| `bottles_test.go` `TestListBottlesRangeIsHalfOpenAndLimited` | kept | `api/internal/store/bottles_test.go` `TestListBottlesRangeIsHalfOpenAndLimited` |
| `bottles_test.go` `TestBottleSourcesRoundTrip` | kept | `api/internal/store/bottles_test.go` `TestBottleSourcesRoundTrip` |
| `bottles_test.go` `TestBottleSourcesReplacedOnUpdate` | kept | `api/internal/store/bottles_test.go` `TestBottleSourcesReplacedOnUpdate` |
| `bottles_test.go` `TestSourcesMustMatchContents` | kept | `api/internal/store/bottles_test.go` `TestSourcesMustMatchContents` |
| `bottles_test.go` `TestListLoadsSourcesWithOneExtraQuery` | kept | `api/internal/store/bottles_test.go` `TestListLoadsSourcesWithOneExtraQuery` |
| `bottles_test.go` `TestTimelineBottleCarriesSources` | kept | `api/internal/store/bottles_test.go` `TestTimelineBottleCarriesSources` |
| `bottles_test.go` `TestBottleReadIsOneSnapshot` | kept | `api/internal/store/bottles_test.go` `TestBottleReadIsOneSnapshot` |
| `diapers_test.go` `TestDiaperCRUD` | kept | `api/internal/store/diapers_test.go` `TestDiaperCRUD` |
| `diapers_test.go` `TestDiaperBelongsToItsKidAndItsWriter` | kept | `api/internal/store/diapers_test.go` `TestDiaperBelongsToItsKidAndItsWriter` |
| `diapers_test.go` `TestDiaperListNewestFirstWithEqualTimestamps` | kept | `api/internal/store/diapers_test.go` `TestDiaperListNewestFirstWithEqualTimestamps` |
| `doses_test.go` `TestDoseCRUD` | kept | `api/internal/store/doses_test.go` `TestDoseCRUD` |
| `doses_test.go` `TestDoseUpdateKeepsTheCourse` | kept | `api/internal/store/doses_test.go` `TestDoseUpdateKeepsTheCourse` |
| `doses_test.go` `TestDoseBelongsToItsKid` | kept | `api/internal/store/doses_test.go` `TestDoseBelongsToItsKid` |
| `doses_test.go` `TestDoseWriteByDisabledActor` | kept | `api/internal/store/doses_test.go` `TestDoseWriteByDisabledActor` |
| `doses_test.go` `TestDoseCap` | kept | `api/internal/store/doses_test.go` `TestDoseCap` |
| `doses_test.go` `TestListDosesFilterAndCursor` | kept | `api/internal/store/doses_test.go` `TestListDosesFilterAndCursor` |
| `doses_test.go` `TestDoseMarksOneReminderDone` | kept | `api/internal/store/doses_test.go` `TestDoseMarksOneReminderDone` |
| `doses_test.go` `TestDoseDoneWindowBoundary` | kept | `api/internal/store/doses_test.go` `TestDoseDoneWindowBoundary` |
| `doses_test.go` `TestDoseMarksTheNextRowForTheNextDue` | kept | `api/internal/store/doses_test.go` `TestDoseMarksTheNextRowForTheNextDue` |
| `doses_test.go` `TestDoseForAnotherCourseMarksNothing` | kept | `api/internal/store/doses_test.go` `TestDoseForAnotherCourseMarksNothing` |
| `doses_test.go` `TestTwoDosesMarkOneOccurrence` | kept | `api/internal/store/doses_test.go` `TestTwoDosesMarkOneOccurrence` |
| `doses_test.go` `TestDoseForAnUnscheduledCourseMarksNothing` | kept | `api/internal/store/doses_test.go` `TestDoseForAnUnscheduledCourseMarksNothing` |
| `doses_test.go` `TestInactiveCourseStillTakesDoses` | kept | `api/internal/store/doses_test.go` `TestInactiveCourseStillTakesDoses` |
| `doses_test.go` `TestEditingADoseMarksTheNewOccurrenceAndKeepsTheOld` | kept | `api/internal/store/doses_test.go` `TestEditingADoseMarksTheNewOccurrenceAndReopensTheOld` |
| `doses_test.go` `TestDeleteDoseKeepsDone` | kept | `api/internal/store/doses_test.go` `TestDeleteDoseReopensDone` |
| `doses_test.go` `TestDoseDoesNotTouchOtherRowsOrDeliveries` | kept | `api/internal/store/doses_test.go` `TestDoseDoesNotTouchOtherRowsOrDeliveries` |
| `doses_test.go` `TestDoseOnADSTDay` | kept | `api/internal/store/doses_test.go` `TestDoseOnADSTDay` |
| `doses_test.go` `TestDoseRowsAreAtomicWithTheDose` | kept | `api/internal/store/doses_test.go` `TestDoseRowsAreAtomicWithTheDose` |
| `doses_test.go` `TestFollowingOccurrenceComesFromTheEngineNotTheRows` | kept | `api/internal/store/doses_test.go` `TestFollowingOccurrenceComesFromTheEngineNotTheRows` |
| `doses_test.go` `TestADoneRowOfAnOldScheduleDoesNotAbsorbADose` | kept | `api/internal/store/doses_test.go` `TestADoneRowOfAnOldScheduleDoesNotAbsorbADose` |
| `export_test.go` `TestExportSnapshotIsOneTransaction` | kept | `api/internal/store/export_test.go` `TestExportSnapshotIsOneTransaction` |
| `export_test.go` `TestExportSnapshotReadsOnlyRequested` | kept | `api/internal/store/export_test.go` `TestExportSnapshotReadsOnlyRequested` |
| `export_test.go` `TestExportSnapshotRowCap` | kept | `api/internal/store/export_test.go` `TestExportSnapshotRowCap` |
| `export_test.go` `TestExportSnapshotRangeIsKidLocalDays` | kept | `api/internal/store/export_test.go` `TestExportSnapshotRangeIsKidLocalDays` |
| `export_test.go` `TestExportSnapshotMedication` | kept | `api/internal/store/export_test.go` `TestExportSnapshotMedication` |
| `export_test.go` `TestExportSnapshotSymptoms` | kept | `api/internal/store/export_test.go` `TestExportSnapshotSymptoms` |
| `export_test.go` `TestExportEntriesMatchTimeline` | kept | `api/internal/store/export_test.go` `TestExportEntriesMatchTimeline` |
| `export_test.go` `TestExportSnapshotDismissalTimes` | kept | `api/internal/store/export_test.go` `TestExportSnapshotDismissalTimes` |
| `growth_test.go` `TestGrowthCRUD` | kept | `api/internal/store/growth_test.go` `TestGrowthCRUD` |
| `growth_test.go` `TestGrowthBelongsToItsKid` | kept | `api/internal/store/growth_test.go` `TestGrowthBelongsToItsKid` |
| `growth_test.go` `TestGrowthWriteByDisabledActor` | kept | `api/internal/store/growth_test.go` `TestGrowthWriteByDisabledActor` |
| `growth_test.go` `TestTypedValuesStayExact` | kept | `api/internal/store/growth_test.go` `TestTypedValuesStayExact` |
| `growth_test.go` `TestListNewestFirstTieByID` | kept | `api/internal/store/growth_test.go` `TestListNewestFirstTieByID` |
| `growth_test.go` `TestRowCap` | kept | `api/internal/store/growth_test.go` `TestRowCap` |
| `identities_test.go` `TestOIDCLoginParentAndAdmin` | kept | `api/internal/store/identities_test.go` `TestOIDCLoginParentAndAdmin` |
| `identities_test.go` `TestOIDCLoginNeverMatchesALocalRow` | kept | `api/internal/store/identities_test.go` `TestOIDCLoginNeverMatchesALocalRow` |
| `identities_test.go` `TestOIDCLoginDisabledParentPurges` | kept | `api/internal/store/identities_test.go` `TestOIDCLoginDisabledParentPurges` |
| `identities_test.go` `TestRedeemInviteOIDC` | moved | `api/internal/service/invites_test.go` `TestRedeemSSOModes`; B10, with store.RedeemInviteOIDC gone (RedeemInviteSSO, B8): the session's label is TestSSOSessionsListTheDeviceLabel |
| `identities_test.go` `TestRedeemInviteOIDCRefusals` | moved | `api/internal/service/invites_sso_test.go` `TestRedeemInviteOIDCRefusals`; B10, through RedeemInviteSSO |
| `identities_test.go` `TestRedeemInviteOIDCAlreadyLinked` | moved | `api/internal/service/invites_sso_test.go` `TestRedeemInviteOIDCAlreadyLinked`; B10, through RedeemInviteSSO; the parent already linked at the issuer is not retried at another issuer: RedeemInviteSSO accepts OIDC_ISSUER only (B8) |
| `identities_test.go` `TestRedeemInviteOIDCEndsOtherSessions` | moved | `api/internal/service/invites_test.go` `TestRedeemSSOEndsOtherSessions`; B10; a refusal ending no session is `service` TestRedeemInviteOIDCAlreadyLinked |
| `identities_test.go` `TestPairBelongsToOnePrincipal` | kept | `api/internal/store/identities_test.go` `TestPairBelongsToOnePrincipal` |
| `identities_test.go` `TestLinkIdentity` | kept | `api/internal/store/identities_test.go` `TestLinkIdentity` |
| `identities_test.go` `TestParentSSOLinked` | kept | `api/internal/store/identities_test.go` `TestParentSSOLinked` |
| `identities_test.go` `TestUnlinkParentSSO` | kept | `api/internal/store/identities_test.go` `TestUnlinkParentSSO` |
| `identities_test.go` `TestUnlinkParentSSOWithoutIdentityStillPurges` | kept | `api/internal/store/identities_test.go` `TestUnlinkParentSSOWithoutIdentityStillPurges` |
| `identities_test.go` `TestUnlinkParentSSOUnknownParent` | kept | `api/internal/store/identities_test.go` `TestUnlinkParentSSOUnknownParent` |
| `meals_test.go` `TestMealCRUD` | kept | `api/internal/store/meals_test.go` `TestMealCRUD` |
| `meals_test.go` `TestMealBelongsToItsKidAndItsWriter` | kept | `api/internal/store/meals_test.go` `TestMealBelongsToItsKidAndItsWriter` |
| `meals_test.go` `TestMealListNewestFirstWithEqualTimestamps` | kept | `api/internal/store/meals_test.go` `TestMealListNewestFirstWithEqualTimestamps` |
| `medications_test.go` `TestMedicationCRUD` | kept | `api/internal/store/medications_test.go` `TestMedicationCRUD` |
| `medications_test.go` `TestMedicationNoScheduleStoresNoColumns` | kept | `api/internal/store/medications_test.go` `TestMedicationNoScheduleStoresNoColumns` |
| `medications_test.go` `TestMedicationRefusesAnInvalidSchedule` | kept | `api/internal/store/medications_test.go` `TestMedicationRefusesAnInvalidSchedule` |
| `medications_test.go` `TestMedicationBelongsToItsKid` | kept | `api/internal/store/medications_test.go` `TestMedicationBelongsToItsKid` |
| `medications_test.go` `TestMedicationWriteByDisabledActor` | kept | `api/internal/store/medications_test.go` `TestMedicationWriteByDisabledActor` |
| `medications_test.go` `TestMedicationCap` | kept | `api/internal/store/medications_test.go` `TestMedicationCap` |
| `medications_test.go` `TestCreateMaterialisesNext` | kept | `api/internal/store/medications_test.go` `TestCreateMaterialisesNext` |
| `medications_test.go` `TestCreateLateOccurrenceWindow` | kept | `api/internal/store/medications_test.go` `TestCreateLateOccurrenceWindow` |
| `medications_test.go` `TestMaterialiseCourseIsIdempotentAndSkipsDone` | kept | `api/internal/store/medications_test.go` `TestMaterialiseCourseIsIdempotentAndSkipsDone` |
| `medications_test.go` `TestMaterialiseCourseRefusesANilZone` | kept | `api/internal/store/medications_test.go` `TestMaterialiseCourseRefusesANilZone` |
| `medications_test.go` `TestEditReplacesPendingRows` | kept | `api/internal/store/medications_test.go` `TestEditReplacesPendingRows` |
| `medications_test.go` `TestEditKeepsDoneAndDeliveredRows` | kept | `api/internal/store/medications_test.go` `TestEditKeepsDeliveredRows` (a done row ahead goes too: the doses say anew what is done) |
| `medications_test.go` `TestNoteOnlyEditRewritesNothing` | kept | `api/internal/store/medications_test.go` `TestNoteOnlyEditRewritesNothing` |
| `medications_test.go` `TestInactiveHasNoNextDue` | kept | `api/internal/store/medications_test.go` `TestInactiveHasNoNextDue` |
| `medications_test.go` `TestKidZoneChangeRematerialises` | kept | `api/internal/store/medications_test.go` `TestKidZoneChangeRematerialises` |
| `medications_test.go` `TestKidZoneChangeWithoutCoursesNeedsNoZone` | kept | `api/internal/store/medications_test.go` `TestKidZoneChangeWithoutCoursesNeedsNoZone` |
| `medications_test.go` `TestDeleteCascadesDoses` | kept | `api/internal/store/medications_test.go` `TestDeleteCascadesDoses` |
| `medications_test.go` `TestMedicationLastDoseAndCount` | kept | `api/internal/store/medications_test.go` `TestMedicationLastDoseAndCount` |
| `medications_test.go` `TestListMedicationsOrderAndQueries` | kept | `api/internal/store/medications_test.go` `TestListMedicationsOrderAndQueries` |
| `medications_test.go` `TestCourseReadIsOneSnapshot` | kept | `api/internal/store/medications_test.go` `TestCourseReadIsOneSnapshot` |
| `medications_test.go` `TestEditDropsAnUndeliveredOldRowInTheLookback` | kept | `api/internal/store/medications_test.go` `TestEditDropsAnUndeliveredOldRowInTheLookback` |
| `medications_test.go` `TestZoneChangeDropsAnUndeliveredOldRowInTheLookback` | kept | `api/internal/store/medications_test.go` `TestZoneChangeDropsAnUndeliveredOldRowInTheLookback` |
| `medications_test.go` `TestNoopEditRewritesNoRowInTheLookback` | kept | `api/internal/store/medications_test.go` `TestNoopEditRewritesNoRowInTheLookback` |
| `milestones_test.go` `TestMilestoneCRUD` | kept | `api/internal/store/milestones_test.go` `TestMilestoneCRUD` |
| `milestones_test.go` `TestMilestoneUpdateKeepsTheItem` | kept | `api/internal/store/milestones_test.go` `TestMilestoneUpdateKeepsTheItem` |
| `milestones_test.go` `TestMilestonesNewestFirstTieByID` | kept | `api/internal/store/milestones_test.go` `TestMilestonesNewestFirstTieByID` |
| `milestones_test.go` `TestMilestoneBelongsToItsKid` | kept | `api/internal/store/milestones_test.go` `TestMilestoneBelongsToItsKid` |
| `milestones_test.go` `TestMilestoneWriteByDisabledActor` | kept | `api/internal/store/milestones_test.go` `TestMilestoneWriteByDisabledActor` |
| `milestones_test.go` `TestDuplicateCatalogItem` | kept | `api/internal/store/milestones_test.go` `TestDuplicateCatalogItem` |
| `milestones_test.go` `TestMilestoneCap` | kept | `api/internal/store/milestones_test.go` `TestMilestoneCap` |
| `milestones_test.go` `TestMilestoneChecks` | kept | `api/internal/store/milestones_test.go` `TestMilestoneChecks` |
| `milestones_test.go` `TestMilestonesCascadeWithKid` | kept | `api/internal/store/milestones_test.go` `TestMilestonesCascadeWithKid` |
| `milestones_test.go` `TestKidMilestones` | kept | `api/internal/store/milestones_test.go` `TestKidMilestones` |
| `modules_test.go` `TestDefaultsFollowTheTable` | kept | `api/internal/store/modules_test.go` `TestDefaultsFollowTheTable` |
| `modules_test.go` `TestOverrideWinsEitherWay` | kept | `api/internal/store/modules_test.go` `TestOverrideWinsEitherWay` |
| `modules_test.go` `TestSetModuleNeedsGuardian` | kept | `api/internal/store/modules_test.go` `TestSetModuleNeedsGuardian` |
| `modules_test.go` `TestBandCrossingKeepsModuleWithRecentEntry` | kept | `api/internal/store/modules_test.go` `TestBandCrossingKeepsModuleWithRecentEntry` |
| `modules_test.go` `TestBandCrossingCountsEntriesSinceTheBandStarted` | kept | `api/internal/store/modules_test.go` `TestBandCrossingCountsEntriesSinceTheBandStarted` |
| `modules_test.go` `TestBandCrossingIsIdempotentAndNotRepeatedAfterGuardianTurnsItOff` | kept | `api/internal/store/modules_test.go` `TestBandCrossingIsIdempotentAndNotRepeatedAfterGuardianTurnsItOff` |
| `modules_test.go` `TestGuardiansOffBeforeTheCrossingBlocksTheOverride` | kept | `api/internal/store/modules_test.go` `TestGuardiansOffBeforeTheCrossingBlocksTheOverride` |
| `modules_test.go` `TestOffByDefaultModuleIsReEnabledByALaterEntryOnceAndAnOffIsFinal` | kept | `api/internal/store/modules_test.go` `TestOffByDefaultModuleIsReEnabledByALaterEntryOnceAndAnOffIsFinal` |
| `modules_test.go` `TestModulesWithNothingToWriteStayOnTheReadPool` | kept | `api/internal/store/modules_test.go` `TestModulesWithNothingToWriteStayOnTheReadPool` |
| `modules_test.go` `TestMilestonesKeepModuleOnAt24Months` | kept | `api/internal/store/modules_test.go` `TestMilestonesKeepModuleOnAt24Months` |
| `ntfy_test.go` `TestNtfyTopicShapeAndUniqueness` | kept | `api/internal/store/ntfy_test.go` `TestNtfyTopicShapeAndUniqueness` |
| `ntfy_test.go` `TestSetNtfyTopic` | kept | `api/internal/store/ntfy_test.go` `TestSetNtfyTopic` |
| `ntfy_test.go` `TestSetNtfyTopicRefusesADisabledParent` | kept | `api/internal/store/ntfy_test.go` `TestSetNtfyTopicRefusesADisabledParent` |
| `ntfy_test.go` `TestRegenerateKeepsOptins` | kept | `api/internal/store/ntfy_test.go` `TestRegenerateKeepsOptins` |
| `ntfy_test.go` `TestDeleteNtfyTopicDeletesOptins` | kept | `api/internal/store/ntfy_test.go` `TestDeleteNtfyTopicDeletesOptins` |
| `ntfy_test.go` `TestNtfyOptins` | kept | `api/internal/store/ntfy_test.go` `TestNtfyOptins`; B10 |
| `ntfy_test.go` `TestNtfyTargetsExcludeRevokedDisabledAndNotOptedIn` | kept | `api/internal/store/ntfy_test.go` `TestNtfyTargetsExcludeRevokedDisabledAndNotOptedIn` |
| `ntfy_test.go` `TestRevokeRemovesOnlyThatKidsNtfyOptin` | kept | `api/internal/store/ntfy_test.go` `TestRevokeRemovesOnlyThatKidsNtfyOptin` |
| `ntfy_test.go` `TestLeaveRemovesOnlyThatKidsNtfyOptin` | kept | `api/internal/store/ntfy_test.go` `TestLeaveRemovesOnlyThatKidsNtfyOptin` |
| `ntfy_test.go` `TestDisableRemovesNtfyTopic` | kept | `api/internal/store/ntfy_test.go` `TestDisableRemovesNtfyTopic` |
| `ntfy_test.go` `TestDeleteKidCascadesNtfyOptins` | kept | `api/internal/store/ntfy_test.go` `TestDeleteKidCascadesNtfyOptins` |
| `nursing_test.go` `TestNursingCRUD` | kept | `api/internal/store/nursing_test.go` `TestNursingCRUD` |
| `nursing_test.go` `TestNursingBelongsToItsKidAndItsWriter` | kept | `api/internal/store/nursing_test.go` `TestNursingBelongsToItsKidAndItsWriter` |
| `nursing_test.go` `TestNursingStartSetsSideSince` | kept | `api/internal/store/nursing_test.go` `TestNursingStartSetsSideSince` |
| `nursing_test.go` `TestNursingSwitchAccumulatesSeconds` | kept | `api/internal/store/nursing_test.go` `TestNursingSwitchAccumulatesSeconds` |
| `nursing_test.go` `TestSwitchOnFinishedSession` | kept | `api/internal/store/nursing_test.go` `TestSwitchOnFinishedSession` |
| `nursing_test.go` `TestSwitchBeforeSideSinceRefused` | kept | `api/internal/store/nursing_test.go` `TestSwitchBeforeSideSinceRefused` |
| `nursing_test.go` `TestFinishedNursingSecondsCannotExceedDuration` | kept | `api/internal/store/nursing_test.go` `TestFinishedNursingSecondsCannotExceedDuration` |
| `nursing_test.go` `TestNursingSideIsSetIffRunning` | kept | `api/internal/store/nursing_test.go` `TestNursingSideIsSetIffRunning` |
| `nursing_test.go` `TestRestartedUnswitchedNursingCreditsTheShownDuration` | kept | `api/internal/store/nursing_test.go` `TestRestartedUnswitchedNursingCreditsTheShownDuration` |
| `nursing_test.go` `TestNursingWeightsRoundTrip` | kept | `api/internal/store/nursing_test.go` `TestNursingWeightsRoundTrip` |
| `nursing_test.go` `TestRunningNursingKeepsWeightsThroughSideAndEnd` | kept | `api/internal/store/nursing_test.go` `TestRunningNursingKeepsWeightsThroughSideAndEnd` |
| `nursing_test.go` `TestNoteOnlyUpdateKeepsWeights` | kept | `api/internal/store/nursing_test.go` `TestNoteOnlyUpdateKeepsWeights` |
| `parents_test.go` `TestListParents` | kept | `api/internal/store/parents_test.go` `TestListParents` |
| `parents_test.go` `TestUpdateParentProfile` | kept | `api/internal/store/parents_test.go` `TestUpdateParentProfile` |
| `parents_test.go` `TestLocalSecret` | kept | `api/internal/store/parents_test.go` `TestLocalSecret` |
| `pumping_test.go` `TestPumpingCRUD` | kept | `api/internal/store/pumping_test.go` `TestPumpingCRUD` |
| `pumping_test.go` `TestPumpingBelongsToItsKidAndItsWriter` | kept | `api/internal/store/pumping_test.go` `TestPumpingBelongsToItsKidAndItsWriter` |
| `pumping_test.go` `TestPumpingListNewestFirstByStartWithEqualTimestamps` | kept | `api/internal/store/pumping_test.go` `TestPumpingListNewestFirstByStartWithEqualTimestamps` |
| `pumping_test.go` `TestPumpingSidesRoundTrip` | kept | `api/internal/store/pumping_test.go` `TestPumpingSidesRoundTrip` |
| `pumping_test.go` `TestPumpingSidesReplacedOnUpdate` | kept | `api/internal/store/pumping_test.go` `TestPumpingSidesReplacedOnUpdate` |
| `pumping_test.go` `TestDeletePumpingRemovesItsSides` | kept | `api/internal/store/pumping_test.go` `TestDeletePumpingRemovesItsSides` |
| `pumping_test.go` `TestSidesMustMatchSide` | kept | `api/internal/store/pumping_test.go` `TestSidesMustMatchSide` |
| `pumping_test.go` `TestListLoadsSidesWithOneExtraQuery` | kept | `api/internal/store/pumping_test.go` `TestListLoadsSidesWithOneExtraQuery` |
| `pumping_test.go` `TestTimelinePumpingCarriesSides` | kept | `api/internal/store/pumping_test.go` `TestTimelinePumpingCarriesSides` |
| `pumping_test.go` `TestPumpingReadIsOneSnapshot` | kept | `api/internal/store/pumping_test.go` `TestPumpingReadIsOneSnapshot` |
| `push_test.go` `TestUpsertDeviceCreatesThenUpdates` | kept | `api/internal/store/push_test.go` `TestUpsertDeviceCreatesThenUpdates` |
| `push_test.go` `TestUpsertDeviceWithoutALabelKeepsTheStoredOne` | kept | `api/internal/store/push_test.go` `TestUpsertDeviceWithoutALabelKeepsTheStoredOne` |
| `push_test.go` `TestUpsertDeviceMovesToTheNewParent` | kept | `api/internal/store/push_test.go` `TestUpsertDeviceMovesToTheNewParent` |
| `push_test.go` `TestUpsertDeviceCap` | kept | `api/internal/store/push_test.go` `TestUpsertDeviceCap` |
| `push_test.go` `TestUpsertDeviceRefusesADisabledParent` | kept | `api/internal/store/push_test.go` `TestUpsertDeviceRefusesADisabledParent` |
| `push_test.go` `TestRenameAndDeleteDeviceAreOwnerOnly` | kept | `api/internal/store/push_test.go` `TestRenameAndDeleteDeviceAreOwnerOnly` |
| `push_test.go` `TestPushOptins` | kept | `api/internal/store/push_test.go` `TestPushOptins` |
| `push_test.go` `TestPushTargetsExcludeRevokedDisabledAndNotOptedIn` | kept | `api/internal/store/push_test.go` `TestPushTargetsExcludeRevokedDisabledAndNotOptedIn` |
| `push_test.go` `TestRevokeRemovesOptins` | kept | `api/internal/store/push_test.go` `TestRevokeRemovesOptins` |
| `push_test.go` `TestLeaveRemovesOptins` | kept | `api/internal/store/push_test.go` `TestLeaveRemovesOptins` |
| `push_test.go` `TestDisableRemovesDevices` | kept | `api/internal/store/push_test.go` `TestDisableRemovesDevices` |
| `push_test.go` `TestDisableRefusedKeepsDevices` | kept | `api/internal/store/push_test.go` `TestDisableRefusedKeepsDevices` |
| `push_test.go` `TestDeleteKidCascadesOptins` | kept | `api/internal/store/push_test.go` `TestDeleteKidCascadesOptins` |
| `registry_test.go` `TestKidModulesCheckMatchesRegistry` | kept | `api/internal/store/registry_test.go` `TestKidModulesCheckMatchesRegistry` |
| `registry_test.go` `TestEveryTimelineTypeHasAQuery` | kept | `api/internal/store/registry_test.go` `TestEveryTimelineTypeHasAQuery` |
| `registry_test.go` `TestEveryTimelineTypeHasASummary` | kept | `api/internal/store/registry_test.go` `TestEveryTimelineTypeHasASummary` |
| `reminders_test.go` `TestMedicationIsOnInEveryBand` | kept | `api/internal/store/reminders_test.go` `TestMedicationIsOnInEveryBand` |
| `reminders_test.go` `TestMaterialiseIsIdempotent` | kept | `api/internal/store/reminders_test.go` `TestMaterialiseIsIdempotent` |
| `reminders_test.go` `TestMaterialiseNeverCreatesAnOccurrenceMoreThan30MinutesOld` | kept | `api/internal/store/reminders_test.go` `TestMaterialiseNeverCreatesAnOccurrenceMoreThan30MinutesOld` |
| `reminders_test.go` `TestMaterialiseSkipsAKidWithTheModuleOff` | kept | `api/internal/store/reminders_test.go` `TestMaterialiseSkipsAKidWithTheModuleOff` |
| `reminders_test.go` `TestOpenDueCreatesOneDeliveryPerAllowedTarget` | kept | `api/internal/store/reminders_test.go` `TestOpenDueCreatesOneDeliveryPerAllowedTarget` |
| `reminders_test.go` `TestOpenDueGates` | kept | `api/internal/store/reminders_test.go` `TestOpenDueGates` |
| `reminders_test.go` `TestNoChannelNoDelivery` | kept | `api/internal/store/reminders_test.go` `TestNoChannelNoDelivery` |
| `reminders_test.go` `TestClaimDeliveriesReturnsWhatTheSenderNeeds` | kept | `api/internal/store/reminders_test.go` `TestClaimDeliveriesReturnsWhatTheSenderNeeds` |
| `reminders_test.go` `TestClaimDeliveriesNeverReturnsARowTwice` | kept | `api/internal/store/reminders_test.go` `TestClaimDeliveriesNeverReturnsARowTwice` |
| `reminders_test.go` `TestRetrySchedule` | kept | `api/internal/store/reminders_test.go` `TestRetrySchedule` |
| `reminders_test.go` `TestClaimStopsAtTheExpiry` | kept | `api/internal/store/reminders_test.go` `TestClaimStopsAtTheExpiry` |
| `reminders_test.go` `TestSettleOutcomes` | kept | `api/internal/store/reminders_test.go` `TestSettleOutcomes` |
| `reminders_test.go` `TestSettleGoneDeletesExactlyThatSubscription` | kept | `api/internal/store/reminders_test.go` `TestSettleGoneDeletesExactlyThatSubscription` |
| `reminders_test.go` `TestMarkUnconfirmed` | kept | `api/internal/store/reminders_test.go` `TestMarkUnconfirmed` |
| `reminders_test.go` `TestExpire` | kept | `api/internal/store/reminders_test.go` `TestExpire` |
| `reminders_test.go` `TestExpireNeverTouchesDoneOrCancelled` | kept | `api/internal/store/reminders_test.go` `TestExpireNeverTouchesDoneOrCancelled` |
| `reminders_test.go` `TestDeliveryTargetGivesWhatTheSenderNeeds` | kept | `api/internal/store/reminders_test.go` `TestDeliveryTargetGivesWhatTheSenderNeeds` |
| `reminders_test.go` `TestDeliveryTargetRefusesADoneReminder` | kept | `api/internal/store/reminders_test.go` `TestDeliveryTargetRefusesADoneReminder` |
| `reminders_test.go` `TestDeliveryTargetRefusesADeletedDevice` | kept | `api/internal/store/reminders_test.go` `TestDeliveryTargetRefusesADeletedDevice` |
| `reminders_test.go` `TestDeliveryTargetRefusesAMovedDevice` | kept | `api/internal/store/reminders_test.go` `TestDeliveryTargetRefusesAMovedDevice` |
| `reminders_test.go` `TestDeliveryTargetRefusesARevokedOptin` | kept | `api/internal/store/reminders_test.go` `TestDeliveryTargetRefusesARevokedOptin` |
| `reminders_test.go` `TestDeliveryTargetRefusesAfterARevokeBetweenClaimAndSend` | kept | `api/internal/store/reminders_test.go` `TestDeliveryTargetRefusesAfterARevokeBetweenClaimAndSend` |
| `reminders_test.go` `TestDeliveryTargetRechecksTheReminderGates` | kept | `api/internal/store/reminders_test.go` `TestDeliveryTargetRechecksTheReminderGates` |
| `reminders_test.go` `TestRemindersHealthy` | kept | `api/internal/store/reminders_test.go` `TestRemindersHealthy` |
| `reminders_test.go` `TestRemindersHealthyIgnoresAPendingDeliveryOfADoneReminder` | kept | `api/internal/store/reminders_test.go` `TestRemindersHealthyIgnoresAPendingDeliveryOfADoneReminder` |
| `reminders_test.go` `TestDueEntriesTakeTheLatestPastRowInAnyState` | kept | `api/internal/store/reminders_test.go` `TestDueEntriesTakeTheLatestPastRowInAnyState` |
| `sessions_test.go` `TestSessionRoundTrip` | kept | `api/internal/store/sessions_test.go` `TestSessionRoundTrip` |
| `sessions_test.go` `TestSessionByTokenRefusals` | kept | `api/internal/store/sessions_test.go` `TestSessionByTokenRefusals` |
| `sessions_test.go` `TestCreateSessionRefusesInconsistentKind` | kept | `api/internal/store/sessions_test.go` `TestCreateSessionRefusesInconsistentKind` |
| `sessions_test.go` `TestTouchSession` | kept | `api/internal/store/sessions_test.go` `TestTouchSession` |
| `sessions_test.go` `TestDeleteSessions` | kept | `api/internal/store/sessions_test.go` `TestDeleteSessions` |
| `sessions_test.go` `TestCreateParent` | kept | `api/internal/store/sessions_test.go` `TestCreateParent` |
| `sessions_test.go` `TestParentLookups` | kept | `api/internal/store/sessions_test.go` `TestParentLookups` |
| `sessions_test.go` `TestSessionDeviceLabel` | kept | `api/internal/store/sessions_test.go` `TestSessionDeviceLabel` |
| `sessions_test.go` `TestSetPassword` | kept | `api/internal/store/sessions_test.go` `TestSetPassword` |
| `sessions_test.go` `TestPasswordChangedAt` | dropped | no password change time is carried (OQ-8; B5) |
| `sessions_test.go` `TestSetParentDisabled` | kept | `api/internal/store/sessions_test.go` `TestSetParentDisabled` |
| `sessions_test.go` `TestInstantsAreStoredAsUnixSeconds` | kept | `api/internal/store/sessions_test.go` `TestInstantsAreStoredAsUnixSeconds` |
| `sessions_test.go` `TestListSessions` | kept | `api/internal/store/sessions_test.go` `TestListSessions` |
| `sessions_test.go` `TestDeleteParentSession` | kept | `api/internal/store/sessions_test.go` `TestDeleteParentSession` |
| `sessions_test.go` `TestParentActivity` | kept | `api/internal/store/sessions_test.go` `TestParentActivity` |
| `sessions_test.go` `TestStampReauth` | dropped | the re-auth stamp went (OQ-5; B5) |
| `sleep_test.go` `TestSleepCRUD` | kept | `api/internal/store/sleep_test.go` `TestSleepCRUD` |
| `sleep_test.go` `TestSleepBelongsToItsKidAndItsWriter` | kept | `api/internal/store/sleep_test.go` `TestSleepBelongsToItsKidAndItsWriter` |
| `sleep_test.go` `TestSecondStartIsAlreadyRunning` | kept | `api/internal/store/sleep_test.go` `TestSecondStartIsAlreadyRunning` |
| `sleep_test.go` `TestSecondKidMayRunOneToo` | kept | `api/internal/store/sleep_test.go` `TestSecondKidMayRunOneToo` |
| `sleep_test.go` `TestRunningIsNilWhenNoneRuns` | kept | `api/internal/store/sleep_test.go` `TestRunningIsNilWhenNoneRuns` |
| `sleep_test.go` `TestEndNotRunningIsNotRunning` | kept | `api/internal/store/sleep_test.go` `TestEndNotRunningIsNotRunning` |
| `sleep_test.go` `TestEndBeforeStartRefused` | kept | `api/internal/store/sleep_test.go` `TestEndBeforeStartRefused` |
| `sleep_test.go` `TestMaxSessionDuration` | kept | `api/internal/store/sleep_test.go` `TestMaxSessionDuration` |
| `sleep_test.go` `TestFinishedSleepIsNeverReopened` | kept | `api/internal/store/sleep_test.go` `TestFinishedSleepIsNeverReopened` |
| `sleep_test.go` `TestUpdateSleepEditSeesStoredRowAndCanRefuse` | kept | `api/internal/store/sleep_test.go` `TestUpdateSleepEditSeesStoredRowAndCanRefuse` |
| `sleep_test.go` `TestConcurrentStarts` | kept | `api/internal/store/sleep_test.go` `TestConcurrentStarts` |
| `sleep_test.go` `TestRunningIndexMapsToAlreadyRunning` | kept | `api/internal/store/sleep_test.go` `TestRunningIndexMapsToAlreadyRunning` |
| `sleep_test.go` `TestSleepListByStart` | kept | `api/internal/store/sleep_test.go` `TestSleepListByStart` |
| `store_test.go` `TestOpenAppliesMigrations` | kept | `api/internal/store/store_test.go` `TestOpenAppliesMigrations` |
| `store_test.go` `TestOpenIsIdempotent` | kept | `api/internal/store/store_test.go` `TestOpenIsIdempotent` |
| `store_test.go` `TestOpenRefusesNewerSchema` | kept | `api/internal/store/store_test.go` `TestOpenRefusesNewerSchema` |
| `store_test.go` `TestForeignKeysOn` | kept | `api/internal/store/store_test.go` `TestForeignKeysOn` |
| `store_test.go` `TestAdminSessionShape` | dropped | the legacy sessions CHECK; `CreateSession` refuses a kind the user lacks (B5; `store` TestCreateSessionRefusesInconsistentKind) |
| `store_test.go` `TestOpenMemoryIsolatedAndRemoved` | kept | `api/internal/store/store_test.go` `TestOpenMemoryIsolatedAndRemoved` |
| `store_test.go` `TestMetaRoundTrip` | dropped | `meta` is not carried; `schema_version` identifies the source (OQ-8; B5; `legacy` TestSchemaVersion12Identified) |
| `store_test.go` `TestAutoVacuumIncremental` | kept | `api/internal/store/store_test.go` `TestAutoVacuumIncremental` |
| `store_test.go` `TestTrackerTablesCascadeWithKid` | kept | `api/internal/store/store_test.go` `TestTrackerTablesCascadeWithKid` |
| `store_test.go` `TestOneRunningRowPerKid` | kept | `api/internal/store/store_test.go` `TestOneRunningRowPerKid` |
| `store_test.go` `TestChecksRejectBadEnums` | kept | `api/internal/store/store_test.go` `TestChecksRejectBadEnums` |
| `store_test.go` `TestEveryModelModuleIsAcceptedByKidModules` | kept | `api/internal/store/store_test.go` `TestEveryModelModuleIsAcceptedByKidModules` |
| `store_test.go` `TestGrowthTableChecks` | kept | `api/internal/store/store_test.go` `TestGrowthTableChecks` |
| `store_test.go` `TestGrowthCascadesWithKid` | kept | `api/internal/store/store_test.go` `TestGrowthCascadesWithKid` |
| `store_test.go` `TestExistingKidsReadTheDefaultSource` | kept | `api/internal/store/store_test.go` `TestExistingKidsReadTheDefaultSource` |
| `store_test.go` `TestVaccineTableChecks` | kept | `api/internal/store/store_test.go` `TestVaccineTableChecks` |
| `store_test.go` `TestVaccineTablesCascadeWithKid` | kept | `api/internal/store/store_test.go` `TestVaccineTablesCascadeWithKid` |
| `store_test.go` `TestUpgradeFrom0003KeepsEveryRow` | kept | `api/internal/store/store_test.go` `TestUpgradeFrom0003KeepsEveryRow` |
| `store_test.go` `TestAdvancedColumnsCascadeWithKid` | kept | `api/internal/store/store_test.go` `TestAdvancedColumnsCascadeWithKid` |
| `store_test.go` `TestSourceChecks` | kept | `api/internal/store/store_test.go` `TestSourceChecks` |
| `store_test.go` `TestPumpingSideChecks` | kept | `api/internal/store/store_test.go` `TestPumpingSideChecks` |
| `store_test.go` `TestMigration0005KeepsRows` | kept | `api/internal/store/store_test.go` `TestMigration0005KeepsRows` |
| `store_test.go` `TestMigration0006KeepsRows` | kept | `api/internal/store/store_test.go` `TestMigration0006KeepsRows` |
| `store_test.go` `TestMigration0007KeepsRows` | kept | `api/internal/store/store_test.go` `TestMigration0007KeepsRows` |
| `store_test.go` `TestMigration0008KeepsRows` | kept | `api/internal/store/store_test.go` `TestMigration0008KeepsRows` |
| `store_test.go` `TestVisitLinkIsSetNullOnDelete` | kept | `api/internal/store/store_test.go` `TestVisitLinkIsSetNullOnDelete` |
| `store_test.go` `TestReminderChecks` | kept | `api/internal/store/store_test.go` `TestReminderChecks` |
| `store_test.go` `TestCascades` | kept | `api/internal/store/store_test.go` `TestCascades` |
| `store_test.go` `TestMigration0009KeepsRows` | kept | `api/internal/store/store_test.go` `TestMigration0009KeepsRows` |
| `store_test.go` `TestProviderNPICheck` | kept | `api/internal/store/store_test.go` `TestProviderNPICheck` |
| `store_test.go` `TestMigration0010KeepsRows` | kept | `api/internal/store/store_test.go` `TestMigration0010KeepsRows` |
| `store_test.go` `TestMigration0011KeepsRows` | kept | `api/internal/store/store_test.go` `TestMigration0011KeepsRows` |
| `store_test.go` `TestMigration0012KeepsRowsAndDefaultsTheGoal` | kept | `api/internal/store/store_test.go` `TestMigration0012KeepsRowsAndDefaultsTheGoal` |
| `summary_test.go` `TestSummaryAcrossDSTDay` | kept | `api/internal/store/summary_test.go` `TestSummaryAcrossDSTDay` |
| `summary_test.go` `TestSummarySleepClippedAtMidnightAndNow` | kept | `api/internal/store/summary_test.go` `TestSummarySleepClippedAtMidnightAndNow` |
| `summary_test.go` `TestSummaryCountsAndSums` | kept | `api/internal/store/summary_test.go` `TestSummaryCountsAndSums` |
| `summary_test.go` `TestSummariesBoundTheirRange` | kept | `api/internal/store/summary_test.go` `TestSummariesBoundTheirRange` |
| `summary_test.go` `TestSummaryTummyCountsOnItsStartDay` | kept | `api/internal/store/summary_test.go` `TestSummaryTummyCountsOnItsStartDay` |
| `symptoms_test.go` `TestSymptomCRUD` | kept | `api/internal/store/symptoms_test.go` `TestSymptomCRUD` |
| `symptoms_test.go` `TestSymptomRefusesRowsTheTableForbids` | kept | `api/internal/store/symptoms_test.go` `TestSymptomRefusesRowsTheTableForbids` |
| `symptoms_test.go` `TestSymptomBelongsToItsKid` | kept | `api/internal/store/symptoms_test.go` `TestSymptomBelongsToItsKid` |
| `symptoms_test.go` `TestSymptomWriteByDisabledActor` | kept | `api/internal/store/symptoms_test.go` `TestSymptomWriteByDisabledActor` |
| `symptoms_test.go` `TestEditingNoteKeepsTypedTemperature` | kept | `api/internal/store/symptoms_test.go` `TestEditingNoteKeepsTypedTemperature` |
| `symptoms_test.go` `TestSymptomListWindowAndCursor` | kept | `api/internal/store/symptoms_test.go` `TestSymptomListWindowAndCursor` |
| `timers_test.go` `TestEveryRegistryExclusionHasATimerTable` | kept | `api/internal/store/timers_test.go` `TestEveryRegistryExclusionHasATimerTable` |
| `tokens_test.go` `TestPeekToken` | kept | `api/internal/store/tokens_test.go` `TestPeekToken` |
| `tokens_test.go` `TestIssueTokenReplacesUnusedOfTheSameKind` | kept | `api/internal/store/tokens_test.go` `TestIssueTokenReplacesUnusedOfTheSameKind` |
| `tokens_test.go` `TestIssueTokenStoresOnlyTheHash` | kept | `api/internal/store/tokens_test.go` `TestIssueTokenStoresOnlyTheHash` |
| `tokens_test.go` `TestRedeemToken` | moved | `api/internal/store/tokens_test.go` `TestSpendTokenTx`; B10, with store.RedeemToken gone: the spend; the password and the sessions it ended are `service` TestInviteRedeem and TestResetEndsSessions (RedeemLink, B8) |
| `tokens_test.go` `TestRedeemTokenRefusalsLeaveTheTokenUsable` | moved | `api/internal/store/tokens_test.go` `TestSpendTokenTxRefusalsLeaveTheTokenUsable`; B10; that a refusal sets no password is `service` TestTokenRefusals |
| `tokens_test.go` `TestRedeemTokenRace` | moved | `api/internal/store/tokens_test.go` `TestSpendTokenTxRace`; B10: one spend wins; the winner's password is the one RedeemLink sets in the same transaction |
| `tokens_test.go` `TestPendingLinks` | kept | `api/internal/store/tokens_test.go` `TestPendingLinks` |
| `tummy_test.go` `TestTummyCRUD` | kept | `api/internal/store/tummy_test.go` `TestTummyCRUD` |
| `tummy_test.go` `TestTummyBelongsToItsKidAndItsWriter` | kept | `api/internal/store/tummy_test.go` `TestTummyBelongsToItsKidAndItsWriter` |
| `tummy_test.go` `TestSecondTummyStartIsAlreadyRunning` | kept | `api/internal/store/tummy_test.go` `TestSecondTummyStartIsAlreadyRunning` |
| `tummy_test.go` `TestFinishedTummyIsNeverReopened` | kept | `api/internal/store/tummy_test.go` `TestFinishedTummyIsNeverReopened` |
| `tummy_test.go` `TestTummyListByStart` | kept | `api/internal/store/tummy_test.go` `TestTummyListByStart` |
| `tummy_test.go` `TestTummyRefusedWhileSleepRuns` | kept | `api/internal/store/tummy_test.go` `TestTummyRefusedWhileSleepRuns` |
| `tummy_test.go` `TestSleepRefusedWhileTummyRuns` | kept | `api/internal/store/tummy_test.go` `TestSleepRefusedWhileTummyRuns` |
| `tummy_test.go` `TestConcurrentTummyAndSleepStarts` | kept | `api/internal/store/tummy_test.go` `TestConcurrentTummyAndSleepStarts` |
| `tummy_test.go` `TestKidTummyGoalDefaultAndUpdate` | kept | `api/internal/store/tummy_test.go` `TestKidTummyGoalDefaultAndUpdate` |
| `tummy_test.go` `TestTummyIsOnlyOnByDefaultInTheFirstYear` | kept | `api/internal/store/tummy_test.go` `TestTummyIsOnlyOnByDefaultInTheFirstYear` |
| `tummy_test.go` `TestRunningTummyKeepsTheModuleOnPastTheFirstYear` | kept | `api/internal/store/tummy_test.go` `TestRunningTummyKeepsTheModuleOnPastTheFirstYear` |
| `tummy_test.go` `TestEntryCountIncludesTummy` | kept | `api/internal/store/tummy_test.go` `TestEntryCountIncludesTummy` |
| `vaccines_test.go` `TestAdministrationCRUD` | kept | `api/internal/store/vaccines_test.go` `TestAdministrationCRUD` |
| `vaccines_test.go` `TestAdministrationAntigenSet` | kept | `api/internal/store/vaccines_test.go` `TestAdministrationAntigenSet` |
| `vaccines_test.go` `TestListAdministrationsNewestFirst` | kept | `api/internal/store/vaccines_test.go` `TestListAdministrationsNewestFirst` |
| `vaccines_test.go` `TestAdministrationBelongsToItsKid` | kept | `api/internal/store/vaccines_test.go` `TestAdministrationBelongsToItsKid` |
| `vaccines_test.go` `TestVaccineWriteByDisabledActor` | kept | `api/internal/store/vaccines_test.go` `TestVaccineWriteByDisabledActor` |
| `vaccines_test.go` `TestAdministrationCap` | kept | `api/internal/store/vaccines_test.go` `TestAdministrationCap` |
| `vaccines_test.go` `TestDismissalsPerSchema` | kept | `api/internal/store/vaccines_test.go` `TestDismissalsPerSchema` |
| `vaccines_test.go` `TestDismissLinesIsAtomic` | kept | `api/internal/store/vaccines_test.go` `TestDismissLinesIsAtomic` |
| `vaccines_test.go` `TestCaregiverCannotDismiss` | kept | `api/internal/store/vaccines_test.go` `TestCaregiverCannotDismiss` |
| `vaccines_test.go` `TestVaccineSchemaRoundTrip` | kept | `api/internal/store/vaccines_test.go` `TestVaccineSchemaRoundTrip` |
| `visits_test.go` `TestVisitCRUD` | kept | `api/internal/store/visits_test.go` `TestVisitCRUD` |
| `visits_test.go` `TestListVisitsBothOrders` | kept | `api/internal/store/visits_test.go` `TestListVisitsBothOrders` |
| `visits_test.go` `TestListVisitsCountsLinkedRows` | kept | `api/internal/store/visits_test.go` `TestListVisitsCountsLinkedRows` |
| `visits_test.go` `TestOutcomeRulesOnUpdate` | kept | `api/internal/store/visits_test.go` `TestOutcomeRulesOnUpdate` |
| `visits_test.go` `TestDeleteVisitLinked` | kept | `api/internal/store/visits_test.go` `TestDeleteVisitLinked` |
| `visits_test.go` `TestVisitAccess` | kept | `api/internal/store/visits_test.go` `TestVisitAccess` |
| `visits_test.go` `TestVisitCapAndCascade` | kept | `api/internal/store/visits_test.go` `TestVisitCapAndCascade` |
| `visits_test.go` `TestUpdateAdministrationKeepsVisitID` | kept | `api/internal/store/visits_test.go` `TestUpdateAdministrationKeepsVisitID` |
| `visits_test.go` `TestOutcomeCreatesLinkedRows` | kept | `api/internal/store/visits_test.go` `TestOutcomeCreatesLinkedRows` |
| `visits_test.go` `TestOutcomeSecondSubmitWritesNothing` | kept | `api/internal/store/visits_test.go` `TestOutcomeSecondSubmitWritesNothing` |
| `visits_test.go` `TestOutcomeRollsBackOnLimit` | kept | `api/internal/store/visits_test.go` `TestOutcomeRollsBackOnLimit` |
| `visits_test.go` `TestOutcomeRefusals` | kept | `api/internal/store/visits_test.go` `TestOutcomeRefusals` |
| `visits_test.go` `TestUpdateVisitMergesOnTheRowReadInTheWrite` | kept | `api/internal/store/visits_test.go` `TestUpdateVisitMergesOnTheRowReadInTheWrite` |
| `visits_test.go` `TestVisitProviderNPIRoundTrip` | kept | `api/internal/store/visits_test.go` `TestVisitProviderNPIRoundTrip` |

### `api/internal/testlog`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `testlog_test.go` `TestLeaksUsesTheCallersAllowlist` | kept | `api/internal/testlog/testlog_test.go` `TestLeaksUsesTheCallersAllowlist` |

### `api/internal/units`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `length_test.go` `TestNewLength` | kept | `api/internal/units/length_test.go` `TestNewLength` |
| `length_test.go` `TestLengthRoundingIsHalfUp` | kept | `api/internal/units/length_test.go` `TestLengthRoundingIsHalfUp` |
| `length_test.go` `TestLengthRejects` | kept | `api/internal/units/length_test.go` `TestLengthRejects` |
| `length_test.go` `TestLengthAcceptsMax` | kept | `api/internal/units/length_test.go` `TestLengthAcceptsMax` |
| `length_test.go` `TestLengthTypedValueIsExact` | kept | `api/internal/units/length_test.go` `TestLengthTypedValueIsExact` |
| `milk_test.go` `TestMilkTransfer` | kept | `api/internal/units/milk_test.go` `TestMilkTransfer` |
| `milk_test.go` `TestMilkRoundsHalfUpOnceFromGrams` | kept | `api/internal/units/milk_test.go` `TestMilkRoundsHalfUpOnceFromGrams` |
| `milk_test.go` `TestMilkOuncesComeFromTheColumns` | kept | `api/internal/units/milk_test.go` `TestMilkOuncesComeFromTheColumns` |
| `temperature_test.go` `TestNewTemperatureC` | kept | `api/internal/units/temperature_test.go` `TestNewTemperatureC` |
| `temperature_test.go` `TestNewTemperatureF` | kept | `api/internal/units/temperature_test.go` `TestNewTemperatureF` |
| `temperature_test.go` `TestTemperatureBounds` | kept | `api/internal/units/temperature_test.go` `TestTemperatureBounds` |
| `temperature_test.go` `TestTemperatureRounding` | kept | `api/internal/units/temperature_test.go` `TestTemperatureRounding` |
| `temperature_test.go` `TestRoundHalfUpTies` | kept | `api/internal/units/temperature_test.go` `TestRoundHalfUpTies` |
| `temperature_test.go` `TestTemperatureRoundTripWithinOneHundredth` | kept | `api/internal/units/temperature_test.go` `TestTemperatureRoundTripWithinOneHundredth` |
| `volume_test.go` `TestNewVolumeML` | kept | `api/internal/units/volume_test.go` `TestNewVolumeML` |
| `volume_test.go` `TestNewVolumeFlOz` | kept | `api/internal/units/volume_test.go` `TestNewVolumeFlOz` |
| `volume_test.go` `TestRoundingIsHalfUp` | kept | `api/internal/units/volume_test.go` `TestRoundingIsHalfUp` |
| `volume_test.go` `TestRejects` | kept | `api/internal/units/volume_test.go` `TestRejects` |
| `volume_test.go` `TestAcceptsMax` | kept | `api/internal/units/volume_test.go` `TestAcceptsMax` |
| `volume_test.go` `TestTypedValueIsExact` | kept | `api/internal/units/volume_test.go` `TestTypedValueIsExact` |
| `weight_test.go` `TestNewWeight` | kept | `api/internal/units/weight_test.go` `TestNewWeight` |
| `weight_test.go` `TestWeightRoundingIsHalfUp` | kept | `api/internal/units/weight_test.go` `TestWeightRoundingIsHalfUp` |
| `weight_test.go` `TestWeightRejects` | kept | `api/internal/units/weight_test.go` `TestWeightRejects` |
| `weight_test.go` `TestWeightAcceptsMax` | kept | `api/internal/units/weight_test.go` `TestWeightAcceptsMax` |
| `weight_test.go` `TestWeightTypedValueIsExact` | kept | `api/internal/units/weight_test.go` `TestWeightTypedValueIsExact` |

### `api/internal/vaccines`

| Legacy test | Disposition | Where, and basis |
|---|---|---|
| `age_test.go` `TestParseAge` | kept | `api/internal/vaccines/age_test.go` `TestParseAge` |
| `age_test.go` `TestParseAgeCaps` | kept | `api/internal/vaccines/age_test.go` `TestParseAgeCaps` |
| `age_test.go` `TestAgeCapsAreAbout130Years` | kept | `api/internal/vaccines/age_test.go` `TestAgeCapsAreAbout130Years` |
| `catalogue_test.go` `TestAntigenCatalogue` | kept | `api/internal/vaccines/catalogue_test.go` `TestAntigenCatalogue` |
| `catalogue_test.go` `TestProductCatalogue` | kept | `api/internal/vaccines/catalogue_test.go` `TestProductCatalogue` |
| `catalogue_test.go` `TestNoBrandNames` | kept | `api/internal/vaccines/catalogue_test.go` `TestNoBrandNames` |
| `catalogue_test.go` `TestValidAntigens` | kept | `api/internal/vaccines/catalogue_test.go` `TestValidAntigens` |
| `catalogue_test.go` `TestParseCatalogueRefusals` | kept | `api/internal/vaccines/catalogue_test.go` `TestParseCatalogueRefusals` |
| `data_test.go` `TestShippedSchedulesLoad` | kept | `api/internal/vaccines/data_test.go` `TestShippedSchedulesLoad` |
| `data_test.go` `TestUSKnownLines` | kept | `api/internal/vaccines/data_test.go` `TestUSKnownLines` |
| `data_test.go` `TestUSLineIDsUnique` | kept | `api/internal/vaccines/data_test.go` `TestUSLineIDsUnique` |
| `data_test.go` `TestUSEvaluatesTwoMonthVisit` | kept | `api/internal/vaccines/data_test.go` `TestUSEvaluatesTwoMonthVisit` |
| `data_test.go` `TestUSAtFifteenYears` | kept | `api/internal/vaccines/data_test.go` `TestUSAtFifteenYears` |
| `data_test.go` `TestUKKnownLines` | kept | `api/internal/vaccines/data_test.go` `TestUKKnownLines` |
| `data_test.go` `TestUKHasNoBrandNames` | kept | `api/internal/vaccines/data_test.go` `TestUKHasNoBrandNames` |
| `data_test.go` `TestUKCohortBoundaries` | kept | `api/internal/vaccines/data_test.go` `TestUKCohortBoundaries` |
| `data_test.go` `TestUKEvaluatesEightWeekVisit` | kept | `api/internal/vaccines/data_test.go` `TestUKEvaluatesEightWeekVisit` |
| `data_test.go` `TestUKAtFifteenYears` | kept | `api/internal/vaccines/data_test.go` `TestUKAtFifteenYears` |
| `data_test.go` `TestMXKnownLines` | kept | `api/internal/vaccines/data_test.go` `TestMXKnownLines` |
| `data_test.go` `TestMXHasNoBrandNames` | kept | `api/internal/vaccines/data_test.go` `TestMXHasNoBrandNames` |
| `data_test.go` `TestMXCohortBoundaries` | kept | `api/internal/vaccines/data_test.go` `TestMXCohortBoundaries` |
| `data_test.go` `TestMXEvaluatesTwoMonthVisit` | kept | `api/internal/vaccines/data_test.go` `TestMXEvaluatesTwoMonthVisit` |
| `data_test.go` `TestMXAtFifteenYears` | kept | `api/internal/vaccines/data_test.go` `TestMXAtFifteenYears` |
| `data_test.go` `TestMXHepatitisBNeverOverdue` | kept | `api/internal/vaccines/data_test.go` `TestMXHepatitisBNeverOverdue` |
| `evaluate_test.go` `TestDosesFrom` | kept | `api/internal/vaccines/evaluate_test.go` `TestDosesFrom` |
| `evaluate_test.go` `TestEvaluateStatuses` | kept | `api/internal/vaccines/evaluate_test.go` `TestEvaluateStatuses` |
| `evaluate_test.go` `TestEvaluateOrder` | kept | `api/internal/vaccines/evaluate_test.go` `TestEvaluateOrder` |
| `evaluate_test.go` `TestCountMatching` | kept | `api/internal/vaccines/evaluate_test.go` `TestCountMatching` |
| `evaluate_test.go` `TestOrphanDismissals` | kept | `api/internal/vaccines/evaluate_test.go` `TestOrphanDismissals` |
| `evaluate_test.go` `TestCohorts` | kept | `api/internal/vaccines/evaluate_test.go` `TestCohorts` |
| `evaluate_test.go` `TestWindowsInTheKidsZone` | kept | `api/internal/vaccines/evaluate_test.go` `TestWindowsInTheKidsZone` |
| `evaluate_test.go` `TestDueGroups` | kept | `api/internal/vaccines/evaluate_test.go` `TestDueGroups` |
| `evaluate_test.go` `TestEmptyWindowIsAnError` | kept | `api/internal/vaccines/evaluate_test.go` `TestEmptyWindowIsAnError` |
| `evaluate_test.go` `TestEvaluateBadDates` | kept | `api/internal/vaccines/evaluate_test.go` `TestEvaluateBadDates` |
| `evaluate_test.go` `TestDefaultWindowRunsFromTheFromDate` | kept | `api/internal/vaccines/evaluate_test.go` `TestDefaultWindowRunsFromTheFromDate` |
| `evaluate_test.go` `TestEmptySchemaSendsEverythingToOther` | kept | `api/internal/vaccines/evaluate_test.go` `TestEmptySchemaSendsEverythingToOther` |
| `evaluate_test.go` `TestStatusAvailableIsNotTheZeroValue` | kept | `api/internal/vaccines/evaluate_test.go` `TestStatusAvailableIsNotTheZeroValue` |
| `load_test.go` `TestLoadIsIdempotent` | kept | `api/internal/vaccines/load_test.go` `TestLoadIsIdempotent` |
| `load_test.go` `TestSchemasInShippedOrder` | kept | `api/internal/vaccines/load_test.go` `TestSchemasInShippedOrder` |
| `load_test.go` `TestLoadTurnsAPanicIntoAnError` | kept | `api/internal/vaccines/load_test.go` `TestLoadTurnsAPanicIntoAnError` |
| `load_test.go` `TestLoadRefusesAnUnshippedScheduleFile` | kept | `api/internal/vaccines/load_test.go` `TestLoadRefusesAnUnshippedScheduleFile` |
| `load_test.go` `TestAccessorsReturnCopies` | kept | `api/internal/vaccines/load_test.go` `TestAccessorsReturnCopies` |
| `review_test.go` `TestReviewDocsAreCurrent` | kept | `api/internal/vaccines/review_test.go` `TestReviewDocsAreCurrent` |
| `review_test.go` `TestRenderMarkdown` | kept | `api/internal/vaccines/review_test.go` `TestRenderMarkdown` |
| `schema_test.go` `TestParseValidSchema` | kept | `api/internal/vaccines/schema_test.go` `TestParseValidSchema` |
| `schema_test.go` `TestParseCohortSeries` | kept | `api/internal/vaccines/schema_test.go` `TestParseCohortSeries` |
| `schema_test.go` `TestParseRefusals` | kept | `api/internal/vaccines/schema_test.go` `TestParseRefusals` |
| `schema_test.go` `TestParseRefusesUnshippedID` | kept | `api/internal/vaccines/schema_test.go` `TestParseRefusesUnshippedID` |
| `schema_test.go` `TestParseErrorsNeverEchoValues` | kept | `api/internal/vaccines/schema_test.go` `TestParseErrorsNeverEchoValues` |
| `schema_test.go` `TestMixedUnitWindowsAreNonEmptyForEveryBirthDate` | kept | `api/internal/vaccines/schema_test.go` `TestMixedUnitWindowsAreNonEmptyForEveryBirthDate` |
| `schema_test.go` `TestParseOmitted` | kept | `api/internal/vaccines/schema_test.go` `TestParseOmitted` |
