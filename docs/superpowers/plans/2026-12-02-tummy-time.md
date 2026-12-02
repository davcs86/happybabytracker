# Tummy time, timeline range and growth-chart interaction — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tummy-time timer tracker with a per-child daily goal and progress bar, make the timeline open
on the 7-day strip's range, and rebuild the growth chart on LayerChart with zoom, pan and a shared tooltip.

**Architecture:** Tummy time is a copy of the sleep tracker through every layer (migration, store, HTTP,
summary, timeline, export, UI), plus one cross-table rule: a running tummy and a running sleep exclude each
other, checked inside the create transaction. The goal is a `kids` column edited through the existing kid
PATCH. The two UI-only changes touch `readFilter` and `GrowthChart.svelte`.

**Tech Stack:** Go 1.x + SQLite (modernc) API; SvelteKit 3 + Svelte 5 + Tailwind 4 + shadcn-svelte/bits-ui;
`layerchart@2.15.0`; Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-02-tummy-time-design.md` (read it with this plan).

## Global Constraints

- CLAUDE.md rules 1–10 and AGENTS.md rules 1–6. Comments state constraints only, ≤ 2 lines.
- Limits only in `api/internal/constants/constants.go` and `ui/src/lib/server/constants.ts`; client-safe
  mirrors in `ui/src/lib/constants.ts`.
- Goal: default 30, min 5, max 120, step 5 minutes; wire field `tummy_goal_minutes`.
- Module id `tummy`; timeline type `tummy`; route segment `tummy`; UI label "Tummy time"; titles
  "Log tummy time" / "Edit tummy time".
- 409 codes: `already_running` (same table), `other_timer_running` (the other table).
- Hue `--hue-tummy: 300`; icon lucide `turtle`.
- Copy fixed by the spec: "WHO recommends at least 30 minutes a day for babies who aren't crawling yet."
  and the tooltip link "Show this measurement".
- Design sources under `docs/plans/ui-redesign/**` change only in Task 8, each commit citing "owner decision
  2026-12-02".

## Review Focus

1. A tummy session that starts 23:50 and runs past midnight counts wholly on its start day (Task 2 test).
2. Starting tummy and sleep at the same instant from two clients: exactly one wins (Task 1 race test).
3. A 12-month-old with a running tummy timer keeps the tummy module on (carry-over) (Task 1 test).
4. Goal PATCH of 33, 0, 125 or a string is `invalid` on `tummy_goal_minutes`; 120 and 5 pass (Task 2 test).
5. Growth chart with zero or one measurement still renders, and zoom controls do not throw (Task 7 test).

---

### Task 1: Store — table, goal column, module and exclusivity

**Files:**
- Create: `api/internal/store/migrations/0012_tummy_time.sql`, `api/internal/store/tummy.go`,
  `api/internal/store/tummy_test.go`
- Modify: `api/internal/constants/constants.go`, `api/internal/model/tracker.go` (TummySession, Modules,
  Kid gains `TummyGoalMinutes int`), `api/internal/store/{entries.go,sleep.go,modules.go,kids.go,errors or
  wherever ErrAlreadyRunning lives}`, `api/internal/store/sleep_test.go`, `api/internal/store/modules_test.go`

**Interfaces:**
- Produces: `model.TummySession{Entry; StartedAt time.Time; EndedAt *time.Time}` with `InvalidField()`
  (via `durationField`); `store.ErrOtherTimerRunning`; `(*Store).CreateTummy/Tummy/RunningTummy/ListTummy/
  UpdateTummy/EndTummy/DeleteTummy` with exactly the sleep signatures; `constants.DefaultTummyGoalMinutes=30,
  MinTummyGoalMinutes=5, MaxTummyGoalMinutes=120, TummyGoalStepMinutes=5`; `model.Kid.TummyGoalMinutes`;
  `"tummy"` in `model.Modules` after `"sleep"` and in `constants.ExportModules` at the same place.

- [ ] **Step 1: Failing tests** in `tummy_test.go`, mirroring `sleep_test.go` names with `Tummy`
  (`TestTummyCRUD`, `TestTummyBelongsToItsKidAndItsWriter`, second start → `ErrAlreadyRunning`,
  `TestFinishedTummyIsNeverReopened`, `TestTummyListByStart`), plus:
  - `TestTummyRefusedWhileSleepRuns`: running sleep → `CreateTummy(nil end)` is `ErrOtherTimerRunning`;
    a *finished* tummy entry is still accepted.
  - `TestSleepRefusedWhileTummyRuns`: the mirror.
  - `TestConcurrentTummyAndSleepStarts`: 20 goroutine pairs on fresh kids; per kid exactly one of the two
    succeeds and the other is `ErrOtherTimerRunning`.
  - `TestKidTummyGoalDefaultAndUpdate`: a new kid reads 30; `UpdateKid` with 45 reads back 45.
  - In `modules_test.go`: `tummy` default on at 0–11, off at 12–23 and 24+; a 12-month kid with a running
    tummy timer gets an enabled override; a 12-month kid with no tummy rows has it off.
  - Kid count (`kids.go:136` query) includes tummy rows.
- [ ] **Step 2:** `cd api && go test ./internal/store/ -run 'Tummy|Modules|Sleep' -race` → FAIL (undefined).
- [ ] **Step 3: Migration `0012_tummy_time.sql`**: `tummy_sessions` identical to `sleep_sessions`
  (0002 lines 69–83: columns, `tummy_sessions_kid_started` index, `tummy_one_running` partial unique
  index); `ALTER TABLE kids ADD COLUMN tummy_goal_minutes INTEGER NOT NULL DEFAULT 30 CHECK
  (tummy_goal_minutes BETWEEN 5 AND 120 AND tummy_goal_minutes % 5 = 0)`; rebuild `kid_modules` as 0008
  lines 27–39 with `'tummy'` added to the CHECK.
- [ ] **Step 4: Implement.** `tummy.go` = `sleep.go` over `tummy_sessions`. In `CreateSleep` and
  `CreateTummy`, when `EndedAt == nil`, after `checkNoneRunning(own table)` call
  `checkOtherNotRunning(ctx, tx, otherTable, kidID) error` (new, in `entries.go`, returns
  `ErrOtherTimerRunning`). `DefaultEnabled`: `tummy` is on only in `Band0to11`. `moduleTables["tummy"] =
  {"tummy_sessions","started_at",true}`. `kidColumns`, insert and update gain `tummy_goal_minutes`;
  `CreateKid` stores `DefaultTummyGoalMinutes` when zero. Delete-kid cascade covers the table via FK.
- [ ] **Step 5:** same command → PASS; then the full API pipeline from CLAUDE.md → green.
- [ ] **Step 6: Commit** `feat(api): tummy_sessions, kids.tummy_goal_minutes and timer exclusivity`.

### Task 2: HTTP — routes, kid goal, home, summary, timeline

**Files:**
- Create: `api/internal/httpapi/tummy.go`, `api/internal/httpapi/tummy_test.go`
- Modify: `httpapi/{routes.go,matrix_test.go,entries.go,kids.go,kids_test.go,home.go,home_test.go,
  summary.go,summary_test.go,timeline.go,timeline_test.go}`, `store/{summary.go,summary_test.go,timeline.go,
  export.go}`

**Interfaces:**
- Consumes: Task 1.
- Produces (wire): `tummyView{id,started_at,ended_at,note}`; routes `GET|POST /v1/kids/{kid}/tummy`,
  `GET|PATCH|DELETE /v1/kids/{kid}/tummy/{entry}`, `POST /v1/kids/{kid}/tummy/{entry}/end`, all Caregiver;
  kid view/PATCH `tummy_goal_minutes` (int); `home.running.tummy` (tummyView|null); `home.last.tummy`;
  day summary `tummy: {count, seconds}`; `store.DaySummary.Tummy struct{Count, Seconds int64}`; timeline and
  export type `"tummy"` in `store.TimelineTypes` after `"sleep"`; `ErrOtherTimerRunning` → 409
  `other_timer_running`.

- [ ] **Step 1: Failing tests.** `tummy_test.go` mirrors `TestSleepLifecycle`, `TestSleepEndAt`,
  `TestSleepCreateValidation`, `TestSleepPatch`; plus `TestTummyStartWhileSleepRunsIs409` asserting body
  `{"error":"other_timer_running"}` and the mirror on `POST /sleep`. Pin the six routes in `routeClasses`.
  `kids_test.go`: PATCH 5, 120, 45 → 200 and echoed; 0, 4, 33, 125, `"30"` → 400 invalid
  `tummy_goal_minutes`; a caregiver PATCH → the existing guardian refusal. `summary_test.go` (store):
  sessions 23:50→00:20 and 10:00→10:15 on day D give D `{count 2, seconds 2700}` and D+1 `{0,0}`; a running
  session started 10:00 with now 10:12 gives 720 seconds. `home_test.go`: running tummy appears under
  `running.tummy`. `timeline_test.go`: `types=tummy` lists it.
- [ ] **Step 2:** `go test ./internal/httpapi/ ./internal/store/ -race` → FAIL.
- [ ] **Step 3: Implement.** `tummy.go` = `sleep.go` with Tummy names. Kid input field
  `TummyGoalMinutes` validated against the four constants (copy the `reminderMinutes` type's pattern).
  Summary query row: `{"tummy", "COUNT(*), SUM(MIN(COALESCE(t.ended_at, ?), t.started_at + 86400) -
  t.started_at)", "tummy_sessions t ON t.kid_id = ? AND t.started_at >= d.s AND t.started_at < d.e",
  []any{now.Unix()}, ...}` — use `constants.MaxSessionDuration` seconds, not a literal. Extend
  `timeline.go` map `"tummy": "tummy"`, timeline/export item switches, `entryOK` mapping.
- [ ] **Step 4:** API pipeline → green.
- [ ] **Step 5: Commit** `feat(api): tummy routes, goal on the kid, home, summary and timeline`.

### Task 3: PDF export

**Files:** Modify `api/internal/export/{export.go,trackers.go}` and their tests.

- [ ] **Step 1: Failing test** (copy the sleep case in the trackers export test): a finished session prints
  "Tummy time until HH:MM (duration)"; a running one prints "Tummy time, " + the running text; the daily
  total line is `FormatDuration(seconds)`; the section title is "Tummy time".
- [ ] **Step 2:** `go test ./internal/export/` → FAIL.
- [ ] **Step 3:** add `tummy` tracker beside `sleep` in `trackers.go`; module label and items map in
  `export.go`.
- [ ] **Step 4:** API pipeline → green. **Step 5: Commit** `feat(api): tummy time in the PDF export`.

### Task 4: UI — tracker plumbing, Quick log, running card, tokens and icon

**Files:**
- Modify: `ui/src/lib/{types.ts,constants.ts,quick-log.ts,today.ts,timeline.ts,entry-edit.ts}`,
  `ui/src/lib/server/{api.ts,entry-form.ts,entry-submit.ts,entry-failure.ts,constants.ts}`,
  `ui/src/params/tracker.ts`, `ui/src/lib/components/{QuickLog,RunningTimer,TimelineRow}.svelte`,
  `ui/src/lib/components/entry/TrackerFields.svelte`, `ui/src/routes/(app)/kids/[kid]/+page.{server.ts,svelte}`,
  the app token stylesheet that defines `--hue-sleep` (add `--hue-tummy: 300` and `.tracker-tummy`), and the
  matching `*.test.ts` files.

**Interfaces:**
- Consumes: Task 2 wire shapes.
- Produces: `TrackerKind` and `TimelineKind` gain `'tummy'`; `TimerKind = 'sleep' | 'nursing' | 'tummy'`;
  `TIMER_KINDS` gains `'tummy'`; `ModuleId` gains `'tummy'` after `'sleep'` in `MODULES`;
  `QUICK_LOG_FIRST['0-11'] = ['bottles','nursing','diapers','sleep','tummy']`; `DaySummary.tummy:
  {count, seconds}`; `Home.running.tummy`; `Kid.tummyGoalMinutes: number`; `TUMMY_GOAL = {min:5, max:120,
  step:5, default:30}` in `ui/src/lib/constants.ts`; Home actions `startTummy`, `endTummy`.

- [ ] **Step 1: Failing unit tests.** `quick-log.test.ts`: 0–11 order ends `…sleep, tummy`; with
  `running.sleep` set, neither `sleep` nor `tummy` is listed; with `running.tummy` set, neither is listed.
  `api.test.ts`: `toTummy`, summary and home parsing incl. `tummy`. `tracker.test.ts`: `tummy` matches.
  `timeline.test.ts`: `weekCells` has a `tummy` segment with `count` 1 when seconds > 0.
- [ ] **Step 2:** `cd ui && pnpm test` → FAIL.
- [ ] **Step 3: Implement** by following every `sleep` occurrence in the files above. `quickLog()`'s busy
  rule: a timer kind is hidden when it runs, and `sleep`/`tummy` are each hidden while the other runs.
  `startTummy` mirrors `startSleep`, settling on `already_running`; `other_timer_running` falls to
  `failAction`. Icon `@lucide/svelte/icons/turtle`; LOOK hue `tracker-tummy`.
- [ ] **Step 4: e2e** — extend the Home timer spec: start tummy, sleep tile hidden, running card "Tummy
  time" with End, end it, Today shows the entry. Run `pnpm check && pnpm lint && pnpm test && pnpm test:e2e`
  → green.
- [ ] **Step 5: Commit** `feat(ui): tummy time tracker, quick log and running timer`.

### Task 5: UI — Today progress and the goal in Child settings

**Files:**
- Create (CLI): `ui/src/lib/components/ui/progress/*`, `ui/src/lib/components/ui/field/*` via
  `pnpm dlx shadcn-svelte@latest add progress field` (then restyle to tokens only).
- Modify: `ui/src/lib/components/TodaySummary.svelte`, `ui/src/lib/today.ts`, the Child settings sheet/page
  field set and its shared validator (find via the existing `reminder_overdue_minutes` field), timeline day
  totals in `timeline/+page.svelte`, tests.

**Interfaces:**
- Consumes: Task 4 `Kid.tummyGoalMinutes`, `DaySummary.tummy`, `TUMMY_GOAL`.
- Produces: `tummyProgress(seconds: number, goalMinutes: number): {text: string; value: number}` in
  `ui/src/lib/today.ts` — `text` "18 / 30 min" (whole minutes, floor), `value` 0–100 capped.

- [ ] **Step 1: Failing tests.** `today.test.ts`: `tummyProgress(1080,30)` → `{text:'18 / 30 min',
  value:60}`; `(2520,30)` → `{'42 / 30 min',100}`; `(0,30)` → `{'0 / 30 min',0}`. Settings validator:
  33 and 125 refused with the field error, 45 accepted; PATCH body carries `tummy_goal_minutes`.
- [ ] **Step 2:** `pnpm test` → FAIL.
- [ ] **Step 3: Implement.** Today: tummy is the last `dl` cell with `col-span-2`, `dt` "Tummy time", `dd`
  the text, then `<Progress value aria-labelledby=dt-id>`, inside `Field` as in the shadcn "Label" example.
  Shown only when the tummy module is on. Settings: number input label "Daily tummy time goal (minutes)",
  `min/max/step` from `TUMMY_GOAL`, the WHO sentence beneath. Timeline day totals show the text only.
- [ ] **Step 4:** UI pipeline incl. e2e (settings edit round-trip; Home bar has `aria-valuenow`; axe clean
  light/dark, 390/1280) → green.
- [ ] **Step 5: Commit** `feat(ui): tummy time goal and progress`.

### Task 6: Timeline default range

**Files:** Modify `ui/src/lib/timeline.ts` (`readFilter`), `ui/src/lib/timeline.test.ts`, the timeline e2e.

- [ ] **Step 1: Failing test:** `readFilter(new URLSearchParams(), {zone, today:'2026-12-02', defaults})`
  → `filter.from === '2026-11-26'`, `filter.to === '2026-12-02'`; explicit `from=to=2026-12-01` unchanged;
  a lone `from` or `to` keeps today's behaviour (the absent one defaults to today). Assert those cases.
- [ ] **Step 2:** `pnpm test` → FAIL. **Step 3:** use `weekDates(ctx.today)[0]` for `from` when both are
  absent. **Step 4:** e2e: `/kids/{id}/timeline` shows entries from 3 days ago; no strip cell has
  `aria-current`. UI pipeline → green. **Step 5: Commit** `feat(ui): the timeline opens on the strip's 7 days`.

### Task 7: Growth chart on LayerChart

**Files:**
- Modify: `ui/package.json` + lockfile (`layerchart` pinned `2.15.0`), `ui/src/lib/components/GrowthChart.svelte`,
  `ui/src/lib/growth-chart.ts` (+ tests; drop helpers LayerChart replaces), growth e2e specs.

- [ ] **Step 1: Gate (no-JS).** Install, render the chart with fixed `width`/`height` 340×250 on the server
  and write an e2e with `javaScriptEnabled: false` asserting the `svg` contains the percentile paths and
  one point per measurement. If it cannot pass, **stop and report to the owner**.
- [ ] **Step 2: Failing e2e** (JS on): hovering the plot shows a tooltip with the date, the child's value,
  its percentile and every percentile label; it contains a link "Show this measurement" to `?sel=<id>`;
  the transform controls exist with accessible names and ≥ 44 px; zoom-in then reset restores the x-ticks;
  a wheel event over the chart changes `window.scrollY` and not the ticks; with zero and with one
  measurement the page renders and the controls do not throw.
- [ ] **Step 3: Implement** with LayerChart `Chart` (x = age, transform on x only, `scrollMode` none,
  scale extent min 1), `Spline` per percentile and the child, `Points`, `Axis`, `Tooltip` in shared/bisect-x
  mode snapping to measurements, `TransformControls`. y-domain recomputed from what is visible. Keep the
  `<title>`/`<desc>`, selected ring, legend and data table.
- [ ] **Step 4:** UI pipeline → green. **Step 5: Commit** `feat(ui): growth chart on LayerChart with zoom and tooltip`.

### Task 8: Design sources, docs, visuals and smoke

**Files:** `docs/superpowers/specs/2026-11-20-happybabytracker-design.md` (6.3, 6.4, 7.2, 7.3 amended
2026-12-02), `docs/plans/ui-redesign/design-system/{DESIGN.md,preset-happybaby/BRAND.md,tokens/tokens.css,
tokens/tokens.json,icons/turtle.svg}`, `docs/plans/ui-redesign/pages/{home,timeline,growth,<child settings>}.md`,
`docs/wiki/*` pages that list trackers, screenshots and visual baselines.

- [ ] **Step 1:** amend the sources with the exact words and looks from the spec; commit citing "owner
  decision 2026-12-02".
- [ ] **Step 2:** re-run the BRAND.md contrast table for hue 300 → every row passes.
- [ ] **Step 3:** `pnpm screenshots`, `pnpm test:visual` (update baselines), wiki pages; commit.
- [ ] **Step 4:** `docker build -t hbt-api:dev api && docker build -t hbt-ui:dev ui && scripts/smoke.sh
  hbt-api:dev hbt-ui:dev` → every line `PASS:` (if Docker is unavailable here, report it, do not claim it).
- [ ] **Step 5:** push; PR body lists Deviations ("none" or each with its owner decision) and the release
  note (both images; edge pins and deploy).
