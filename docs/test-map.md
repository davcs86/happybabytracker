# Test map

Every test of the legacy suite at `eed1177` and where it went in the port (Phase 6). Task B10 owns this file; each
task fills its own section.

## UI (B9)

The legacy UI's 42 end-to-end spec files (`ui/e2e/*.spec.ts`) and 50 unit test files (`ui/src/**/*.test.ts`), read
with `git show eed1177:ui/...`. Each is one of:

- **ported now**: moved in Task B9 (this section's first pull request), with the file it went to;
- **B9b**: needs the RPCs of Tasks B6–B8, so it moves with the data pages, the account sections and
  `ui/src/lib/server/hbt-api.ts` (Task B9b);
- **replaced**: the kit does that work now, and the kit's test that covers it is named.

A file split across those says which of its tests went where. Paths under `ui/` are this repository's; `kit:` paths are
homelab-tenant-kit `v1.4.0`'s: `ui/packages/tenant-kit-server/tests/` (`kit-server:`), `ui/packages/tenant-kit-ui/tests/`
(`kit-ui:`), and the kit-owned end-to-end specs it generates here (`ui/e2e/*.spec.ts` with the kit header).

The unit tests now run on Playwright's runner through `ui/e2e/unit/vitest.ts`, which gives them vitest's `describe`,
`it` and `it.each`: the kit's CI job runs `pnpm test:e2e` and no unit runner, and `ui/package.json`'s scripts are the
only way in. They need no browser and no server.

### End-to-end (42)

| Legacy file | Disposition | Where, and notes |
|---|---|---|
| `access.spec.ts` | B9b | Sharing a child (guardian grants). |
| `account.spec.ts` | B9b | Profile and units, sessions: account sections. The password change is the kit's account page (`ui/e2e/account.spec.ts`, kit-owned); its tests move with the sections. |
| `admin.spec.ts` | B9b | `/admin/parents`. |
| `drawer-profile.spec.ts` | B9b | Needs the child profile's sheets. The sheet machinery is the kit's (`kit-ui: patterns.browser.test.ts` "DrawerHost and FormSheet"); `ui/src/lib/drawer.ts` lists the pages. |
| `drawer.spec.ts` | B9b | As `drawer-profile.spec.ts`. |
| `export.spec.ts` | B9b | PDF export (B7's RPC). |
| `growth-forms.spec.ts` | B9b | |
| `growth.spec.ts` | B9b | |
| `home.spec.ts` | B9b | |
| `invite.spec.ts` | ported now (one test), B9b | "a link that is malformed shows …" → `ui/e2e/links.spec.ts` ("a malformed invite link shows …"). Valid, used, expired, disabled, unknown and reset-kind links, the form and its redemption need the token RPCs (B8). |
| `kids.spec.ts` | B9b | |
| `login.spec.ts` | replaced, B9b, open | `/login` is the kit's: sign-in, wrong password, blank fields, a signed-in visit, no-JS and `oidc` refusals are `ui/e2e/auth.spec.ts`, `nojs.spec.ts`, `sso.spec.ts` (kit-owned) and `kit-server: auth.test.ts`. "the admin lands on /admin/parents with a 12-hour cookie": B9b (the admin's home). "next is honoured" and "next=… is ignored": open, the kit's sign-in redirect carries no `next` (question in the B9 pull request). |
| `logout.spec.ts` | replaced, B9b | "a parent signs out …" and "an expired session clears the cookie …": `ui/e2e/auth.spec.ts` ("signing out returns to /login …", "signing in again ends the session …") and `kit-server: auth.test.ts`. "the admin is kept inside /admin/ …": B9b. |
| `medication.spec.ts` | B9b | |
| `milestones.spec.ts` | B9b | |
| `notifications.spec.ts` | B9b | |
| `profile.spec.ts` | B9b | |
| `pwa.spec.ts` | ported now | `ui/e2e/pwa.spec.ts`, all four tests, Task B3's golden comparison among them. |
| `reset.spec.ts` | ported now (one test), B9b | The malformed case → `ui/e2e/links.spec.ts` ("a malformed reset link shows …"); the rest needs the token RPCs (B8). |
| `service-worker.spec.ts` | ported now | `ui/e2e/service-worker.spec.ts`, every test. |
| `shell.spec.ts` | ported now (two tests), replaced, B9b | "/ is sent with Cache-Control: no-store" and "a parent gets the 404 page on /admin/*" → `ui/e2e/areas.spec.ts` (as a person without a role). "the page fits a phone without horizontal scroll" → `ui/e2e/targets.spec.ts` (kit-owned, sideways scroll at 390 px). "a foreign host gets 400 Bad origin …": replaced by the kit's origin guard and the adapter's fixed `ORIGIN` (`kit-server: origin.test.ts`, `ui/e2e/auth.spec.ts` "a cross-origin POST to a form action is refused"); a GET with a foreign `Host` now renders under `ORIGIN` instead of answering 400. The tab bar, More, side navigation, child switcher and Change theme tests need a parent with children: B9b. |
| `sso-invite.spec.ts` | B9b | `/invite/[token]/confirm` on the tenant SSO purpose (A7, B8). |
| `sso-link.spec.ts` | replaced, B9b | Linking is the kit's `/account` (`ui/e2e/sso.spec.ts`, kit-owned). The admin's unlinking of a parent: B9b (B6's `UnlinkParent`). |
| `sso-login.spec.ts` | ported now (one test), replaced, B9b | "referrer-policy is same-origin on the callback, invite and reset pages" → `ui/e2e/areas.spec.ts`. The provider sign-in and its refusals are `ui/e2e/sso.spec.ts` and `kit-server: oidc.test.ts`. "an admin linked by SSO lands on /admin/parents …": B9b. |
| `stub-export.spec.ts` | B9b | Each stub-API spec becomes adapter unit tests or kit-harness specs against the real API (plan, Task B9). |
| `stub-growth.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `stub-medication.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `stub-milestones.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `stub-notifications.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `stub-providers.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `stub-sso.spec.ts` | B9b | As `stub-export.spec.ts`; its REST routes are replaced (§4.2), so B9b maps each to B6's or the kit's RPC test. |
| `stub-trackers.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `stub-vaccines.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `stub-visits.spec.ts` | B9b | As `stub-export.spec.ts`. |
| `theme.spec.ts` | ported now | `ui/e2e/theme-choice.spec.ts`, every test; the cookie is the kit's `tenantkit_theme` (was `hbt_theme`). |
| `timeline.spec.ts` | B9b | |
| `trackers.spec.ts` | B9b | |
| `unavailable.spec.ts` | replaced, B9b | "/healthz/api passes the API status through …" → `ui/e2e/health.spec.ts` and `api-down.spec.ts` (kit-owned). "/healthz/reminders …": B9b (B8's `GetRemindersHealth`). The unavailable page and the login while the API is down need the API stopped during the `api-up` run: B9b. |
| `vaccines.spec.ts` | B9b | |
| `visits-outcome.spec.ts` | B9b | |
| `visits-provider.spec.ts` | B9b | |
| `visits.spec.ts` | B9b | |

The legacy visual tests (`ui/tests/visual/pages.visual.spec.ts`, `visits.visual.spec.ts`) and their baselines: B9b.
The generated CI workflow has no visual job, so no baseline is generated here (Task B9's item 7).

### Unit (50)

| Legacy file | Disposition | Where, and notes |
|---|---|---|
| `src/lib/admin-lines.test.ts` | B9b | |
| `src/lib/delete-kid.test.ts` | B9b | |
| `src/lib/due.test.ts` | B9b | |
| `src/lib/entry-edit.test.ts` | B9b | |
| `src/lib/format.test.ts` | B9b | |
| `src/lib/growth-chart.test.ts` | B9b | |
| `src/lib/growth-units.test.ts` | B9b | |
| `src/lib/growth.test.ts` | B9b | |
| `src/lib/manifest.test.ts` | ported now | `ui/e2e/unit/manifest.spec.ts`, unchanged. |
| `src/lib/medication.test.ts` | B9b | |
| `src/lib/milestones.test.ts` | B9b | |
| `src/lib/nav.test.ts` | B9b | The navigation needs the child and its modules. |
| `src/lib/password.test.ts` | replaced, B9b | The length and match rules are the kit's `passwordProblem` (`kit-ui: patterns.browser.test.ts`), given 12 here (`SetPasswordPage.svelte`); the 256 maximum is the redemption action's (B9b). |
| `src/lib/push.test.ts` | ported now | `ui/e2e/unit/push.spec.ts`, unchanged. |
| `src/lib/quick-log.test.ts` | B9b | |
| `src/lib/registry.test.ts` | B9b | |
| `src/lib/switch-target.test.ts` | ported now | `ui/e2e/unit/switch-target.spec.ts`, unchanged. |
| `src/lib/time-zone.test.ts` | B9b | |
| `src/lib/timeline.test.ts` | B9b | |
| `src/lib/today.test.ts` | B9b | |
| `src/lib/vaccines.test.ts` | B9b | |
| `src/lib/visits.test.ts` | B9b | |
| `src/lib/server/api.test.ts` | B9b | The REST client becomes `hbt-api.ts` over the Connect clients. |
| `src/lib/server/cookie.test.ts` | replaced, B9b | Session cookie → `kit-server: cookie.test.ts` ("session cookie attributes"); theme cookie → `kit-ui: theme.browser.test.ts` ("the cookie is site-wide, lasts a year, …") and `ui/e2e/theme-choice.spec.ts`; OIDC transaction cookie → `kit-server: oidc.test.ts` ("the transaction cookie is sealed, …"); kid and push-device cookies: B9b. |
| `src/lib/server/current-kid.test.ts` | B9b | |
| `src/lib/server/device-label.test.ts` | replaced | `kit-server: device-label.test.ts`. |
| `src/lib/server/entry-failure.test.ts` | B9b | |
| `src/lib/server/entry-form.test.ts` | B9b | |
| `src/lib/server/entry-submit.test.ts` | B9b | |
| `src/lib/server/env.test.ts` | replaced | `kit-server: env.test.ts` and the kit-owned `ui/src/lib/server/api.ts`, which reads only the kit's variables. |
| `src/lib/server/export-form.test.ts` | B9b | |
| `src/lib/server/growth-form.test.ts` | B9b | |
| `src/lib/server/kid-form.test.ts` | B9b | |
| `src/lib/server/medication-form.test.ts` | B9b | |
| `src/lib/server/milestone-form.test.ts` | B9b | |
| `src/lib/server/next.test.ts` | B9b, open | "keeps the admin inside /admin/": B9b. `safeNext`: open, the kit's sign-in carries no `next`. |
| `src/lib/server/notification-form.test.ts` | B9b | |
| `src/lib/server/oidc/link.test.ts` | replaced | `kit-server: oidc.test.ts` (the kit's relying party, `link` purpose). |
| `src/lib/server/oidc/relying-party.test.ts` | replaced | `kit-server: oidc.test.ts` and `issuer.test.ts`. |
| `src/lib/server/oidc/seal.test.ts` | replaced | `kit-server: oidc.test.ts` ("the transaction cookie is sealed, …"). |
| `src/lib/server/oidc/start.test.ts` | replaced, B9b | `kit-server: oidc.test.ts`; the invite purpose: B9b (A7). |
| `src/lib/server/outcome-form.test.ts` | B9b | |
| `src/lib/server/provider-form.test.ts` | B9b | |
| `src/lib/server/push-renew.test.ts` | B9b | |
| `src/lib/server/theme.test.ts` | ported now | `ui/e2e/unit/theme.spec.ts`. `themeOrAuto` is the kit's `parseTheme` now ("defaults to auto" calls it); one test added: the app's `THEMES` equal the kit's. |
| `src/lib/server/time-zones.test.ts` | B9b | |
| `src/lib/server/vaccine-form.test.ts` | B9b | |
| `src/lib/server/visit-form.test.ts` | B9b | |
| `src/params/tracker.test.ts` | B9b | The `[tracker=tracker]` matcher; the kit's `drawerRoutes` refuses a matcher (question in the B9 pull request). |
| `src/routes/(app)/account/notifications/subscribe/server.test.ts` | B9b | |
