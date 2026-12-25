# happybabytracker

`CLAUDE.md` links here. This file is yours: add the repository's own rules below.

Read `.agents/tenantkit.md` first: the tenant kit's rules for this repository, kept current by `tenantkit upgrade`.
For a common task, follow its skill in `.agents/skills/` (`.claude/skills` links there).

## How to Act

Read this first — it governs *how* you work here; everything below is the *what* you work with.
These four behaviors are the operating defaults; the rest of this file is context you load per task.

1. **Don't assume — ask, and surface tradeoffs.** Before acting, always list every assumption you
   are making on your own — scope, interpretation, defaults, a choice between options — each with
   its basis, or say "none". On ambiguity, a missing detail, or a design fork, stop and raise it.
   *Red flag:* "it's obvious" / "too small to ask" — that *is* the assumption; list it.
   *(Enforced by the contract with the edge in Rule 1, where a one-sided guess breaks
   the deployment, and by the design spec's **(owner)** items.)*
2. **Write the minimum that solves the stated problem.** Nothing speculative — no abstraction,
   option, or "while I'm here" scaffolding. *Red flag:* "might need it later", "for flexibility".
   *(Enforced by the plans in `docs/superpowers/plans/`: a later plan's feature does not land early.)*
3. **Touch only what the task requires.** Surgical, auditable diffs; clean up only orphans *you*
   introduced. *Red flag:* "cleaner if I also…" — propose it, don't do it.
   *(Enforced by the access matrix: the proto's access options and the pinned `rpcClasses` in
   `api/internal/service/matrix_test.go` must agree, so an RPC edit ripples into both.)*
4. **Define success up front, then loop until verified.** State the pass condition before you
   start; claim done only with the check's output from this session in hand.
   *Red flag:* "should work", "looks right", "probably passes".
   *(Enforced by the `Commands` pipelines and `scripts/smoke.sh`: the UI tests run against a stub
   API and stay green on a broken contract, so smoke is the real check.)*

No exceptions for small or obvious tasks — honoring the letter while dodging the intent is a violation.

> Litmus test for any future line in this file: *does it shape how the agent thinks (a behavior), or
> restate a fact the agent can read from the code?* If it's a fact already in the repo, leave it out.


The UI design rules below ("UI design rules") bind as much as the rest of this file: read them before touching `ui/`.

Two containers built from one repo. `api/` (Go; one module at the root, `github.com/davcs86/happybabytracker`;
main in `api/cmd/happybabytracker-api`, the kit's): one listener on 9210, SQLite under `DATA_DIR` (`/data`). `ui/`
(SvelteKit, Node adapter): the only thing the browser talks to, on 9212; it calls the API server-side
with `INTERNAL_API_TOKEN` and the person's session token. Design:
`docs/superpowers/specs/2026-11-20-happybabytracker-design.md`; plans: `docs/superpowers/plans/`.

## Commands

From the repository root (one Go module, `go.mod`):
- API: `gofmt -l .` (must print nothing), `go vet ./...`, `GOTOOLCHAIN=$(go env GOVERSION) go run
  honnef.co/go/tools/cmd/staticcheck@v0.8.2 ./...`, `go test -race ./...`, `go test ./api/internal/store`
  (its walks at full depth, which the race detector makes too slow), `go tool tenantkit check` and
  `scripts/platform-manifest-test.sh`
- UI: `cd ui && pnpm install --frozen-lockfile && pnpm check && pnpm test:e2e` (e2e needs
  `pnpm exec playwright install chromium`)
- Images and smoke (needs Docker): `docker build -f api/Dockerfile -t hbt-api:dev .` then
  `scripts/smoke.sh hbt-api:dev`; `docker build -t hbt-ui:dev ui` then `scripts/ui-smoke.sh hbt-ui:dev`; both, then
  `scripts/contract-smoke.sh hbt-api:dev hbt-ui:dev` (the public contract end to end)

## Rules

1. **Contract with the edge** (`davcs86/homelab-platform`, deploying from the owner's private config repo): API port 9210 (never published), UI port 9212, the env
   var names of spec 13.1/13.2, health paths `/healthz` and `/healthz/api`, data path `/data`, image
   names `ghcr.io/davcs86/happybabytracker-api` and `-ui`, uid 10001, read-only root filesystem. The
   edge declares them in this repo's `platform-tenant.yml` (checked by `scripts/platform-manifest-test.sh`); a change to one
   changes the other in the same PR.
2. **The admin never sees a kid.** The admin is not a row in `parents` and never holds a `kid_access`
   row; admin sessions are refused by every route outside `/v1/admin/*` and `/v1/session`.
3. **No grant is 404**, byte-identical to an unknown kid. A disabled actor counts as having no grant.
4. **A kid always has an active guardian.** The last-guardian check lives inside the store
   transaction that makes the change (revoke, downgrade, leave, the admin's disable), never in a
   handler's pre-check.
5. **No PII in logs or errors.** Logs are JSON lines of ids and enumerated facts: never a name,
   username, note, value, token or secret. No secret, name or username in an error string either.
   Invite and reset tokens travel in the URL path and must never reach OTEL (traces, metrics or logs):
   scrub `/invite/*` and `/reset/*` before any export. Caddy's own access log may keep them.
6. **Secrets are server-only and compared in constant time.** Read only in server-only code (`api/`,
   `ui/src/lib/server/`); never in a fixture.
7. **Limits live in two files only**: `api/internal/constants/constants.go` (API) and
   `ui/src/lib/server/constants.ts` (UI); `ui/src/lib/constants.ts` mirrors the client-safe ones. No
   literal elsewhere.
8. **Instants are unix seconds UTC** in INTEGER columns; RFC3339 UTC strings on the wire.
9. **Comments state constraints only, at most 2 lines.** How and why belong in the PR or the spec.
10. **Pins**: base images by digest, workflow actions by SHA; bump them deliberately, never invent a
    SHA.

## Release

Merging to `main` deploys nothing; CI publishes both images and prints their digests, and the edge
pins digests in the owner's private config repo. When you finish a change, say in your report which image
content changed (`api/` or `ui/` sources, Dockerfile, dependencies) and that the edge still needs its
pins bumped and a deploy.

## UI design rules

Until the UI is ported onto the kit (Phase 6 Task B9), `ui/` is the kit's generated UI; these rules bind that port.

Binding for every change under `ui/` (markup, CSS, components, copy, e2e selectors), for people and agents,
together with the rest of this file. Where the two meet, the stricter rule wins. The design system is a contract, not
a reference: it is followed, not approximated.

### Sources, in order of authority

1. `docs/plans/ui-redesign/design-system/DESIGN.md` (rules and **owner decisions**),
   `components/COMPONENTS.md` (sizes), `patterns/PATTERNS.md` (flows and wording).
2. The page spec `docs/plans/ui-redesign/pages/<page>.md`, its prototype
   `prototype/<Page>.dc.html` and the measured `specs/*.layout.json`.
3. `docs/plans/ui-redesign/IMPLEMENTATION.md` (how it maps onto SvelteKit).

A number in a spec beats prose; the prototype beats the legacy UI; an owner decision beats all three.
Read the sources that cover your change **before** you write markup, and compare the result with the
baseline pictures in `docs/plans/ui-redesign/screenshots/`.

### Rules

1. **Forms live in floating bottom sheets.** Every Add or Edit of a record, and every sheet the design
   names (Edit details, Access, Modules, Add a child), is a link with a real `href` and a `data-drawer`
   title that opens the same page, in embed mode, in a `FormSheet` (SvelteKit shallow routing, DESIGN 4.1,
   IMPLEMENTATION 5). The page is the no-JS and new-tab route. Never add an inline form or a page-only
   form for such a job. Sheet anatomy, failure handling and toasts follow DESIGN 4.2, 4.3 and PATTERNS P1.
   Pages that are not records (Notifications, My profile, sign-in) stay pages.
   To add one: wrap the page in `FormFrame`, use `FormCancel`, `savedAs('…')` and `isEmbed()`; add its path
   to `ROUTES` in `ui/src/lib/drawer.ts`; put `data-drawer="<h1 text>"` on every link to it. The full
   description is IMPLEMENTATION 5; `ui/e2e/drawer.spec.ts` is the spec to copy.
2. **One component, one definition.** Use `ui/src/lib/components/ui/*` and the app components
   (`FormSheet`, `AppShell`, the `navModel` function). No second copy of a nav list, a sheet, a chip, an
   age line or a field set. Native `input/select/textarea` keep the styling layer of DESIGN 4.3.
3. **Tokens and sizes only.** Colours through tokens, never a raw hex/oklch or a `dark:` utility. Sizes,
   radii and type from DESIGN 5 (targets at least 44 px, text at least 12 px, buttons 48, sheet Done
   56). No new transition except the sheet and the chevron turn, and none under `prefers-reduced-motion`.
4. **Words are part of the design.** Fixed sentences, titles and accessible names are copied from the
   prototype and the page spec, not reworded. A renamed accessible name updates its e2e specs in the same
   change.
5. **No silent deviation.** If the design is silent, contradicts itself or cannot be built as drawn, stop
   and ask (CLAUDE.md rule 1); do not pick a look. If an element needs data the app lacks, omit it and
   list it in `docs/wiki/Not-built-yet.md`; never fake it.
6. **The design is not edited to fit the code.** `docs/plans/ui-redesign/**` changes only when the owner
   decides a change, and the commit says which decision.

### Done means

A UI change is done only with output from this session of: `pnpm check`, `pnpm lint`, `pnpm test`,
`pnpm test:e2e` (axe clean in light and dark, at 390 and 1280 px), and `scripts/smoke.sh` when the
markup the smoke reads changed. A visible change also regenerates `pnpm screenshots`, the visual
baselines (`pnpm test:visual`) and the affected `docs/wiki` pages in the same PR.

The PR description has a **Deviations from the design** section: "none", or each deviation with the
owner decision that allows it.
