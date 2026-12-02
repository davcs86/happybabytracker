# Tummy time, timeline range and growth-chart interaction — design

Date: 2026-12-02. Status: draft for owner approval (builder check folded in). Amends
`2026-11-20-happybabytracker-design.md` (6.3, 6.4, 7.2, 7.3) and the UI redesign sources named in 7.
Decisions marked **(owner)** were made by the owner in the brainstorm of 2026-12-02; **(call)** marks a
builder's call the owner can overturn.

## 1. Intent

Parents want to log tummy time the way they log sleep — a shared, start/stop timer — and see at a glance
how today's total compares with a daily goal. In the same change, the timeline opens on the same seven
days its bar chart shows, and the growth chart gains zoom and a shared tooltip.

## 2. Goals, non-goals, anti-goals

Goals
- G1. A **Tummy time** tracker: a timer with start, end (null while running) and note, shared across
  devices like sleep.
- G2. A per-child **daily goal** in minutes, default 30, with a progress display on Home.
- G3. Tummy time and sleep are **mutually exclusive while running**.
- G4. Timeline: tummy time appears as a filter, rows, day totals and a segment in the "Last 7 days" bars;
  the timeline's **default range** is the bar chart's seven days.
- G5. Growth chart rebuilt on **LayerChart**: zoom and pan on the age axis, a **shared tooltip**, the
  library's **transform controls**, and **no wheel zoom**.

Non-goals
- No reminders, push or ntfy for tummy time; no goal-met notification.
- No overlap check between *finished* tummy and sleep sessions **(owner: option A)**.
- No viewport change: pinch-zoom of the page stays **(owner: reverted, keep it accessible)**.
- No "no goal" state; no age-dependent goal.
- No LayerChart anywhere except the growth chart; the 7-day strip stays as it is built.

Anti-goals (a failure even if it works)
- A tummy-time timer and a sleep timer running at once for one kid, by any race between devices.
- The growth chart missing without JavaScript (the page spec's "server-built SVG").
- A fact available only in the tooltip (DESIGN §1 rule 7).
- Wheel over the chart hijacking page scroll on desktop.

## 3. Constraints

- CLAUDE.md rules 1–10 and AGENTS.md rules 1–6 bind. In particular: limits live in the two constants
  files (rule 7); no PII in logs (rule 5); the access matrix pins every new route; design sources change
  only by owner decision, named in the commit (AGENTS rule 6).
- Instants are unix seconds in INTEGER columns; RFC3339 UTC on the wire.
- The SQLite writer is one connection with `_txlock=immediate`, so a check inside a write transaction is
  serialised against every other write.

## 4. Sources for the default goal (30 minutes)

- WHO, *Guidelines on physical activity, sedentary behaviour and sleep for children under 5 years of
  age* (2019): infants not yet mobile, "at least 30 minutes in prone position (tummy time) spread
  throughout the day while awake". https://www.ncbi.nlm.nih.gov/books/NBK541173/ ,
  https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more
- AAP, HealthyChildren.org, *Back to Sleep, Tummy to Play*: start with 3–5 minutes 2–3 times a day and
  work up to 15–30 minutes a day by 7 weeks.
  https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/Back-to-Sleep-Tummy-to-Play.aspx
- NICHD Safe to Sleep, *Tummy Time*: 15–30 minutes total daily by about 2 months.
  https://safetosleep.nichd.nih.gov/reduce-risk/tummy-time

30 is WHO's floor and the top of the AAP/NICHD range. Bounds 5–120 in steps of 5 **(call)**.

## 5. Approaches considered

Exclusivity
1. **Store-transaction check (chosen).** `CreateSleep` and `CreateTummy` each check the *other* table for
   a running row inside the same write transaction as the insert. Serialised by the single immediate
   writer; same shape as Rule 4's last-guardian check.
2. SQLite triggers: enforced by the engine but hidden in SQL, weaker error mapping, no precedent in repo.
3. UI-only gating: racy across devices. Rejected.

Goal storage
1. **Column on `kids` (chosen)**, in minutes, mirroring `reminder_overdue_minutes`.
2. A generic per-kid settings table: scaffolding nothing else needs.

Growth chart
1. **LayerChart (owner)**, rendered with a fixed size so the server emits complete SVG.
2. Extending the hand-built SVG with custom pointer code: no library, but zoom, pan and tooltips by hand.

## 6. API (`api/`)

6.1 Data — migration `0012_tummy_time.sql`
- `tummy_sessions`: the `sleep_sessions` shape exactly (entry columns, `started_at`, nullable
  `ended_at`), the same index on `(kid_id, started_at)` and the same at-most-one-running uniqueness.
- `kids.tummy_goal_minutes INTEGER NOT NULL DEFAULT 30`, with a CHECK on the bounds.
- `constants.go`: `DefaultTummyGoalMinutes = 30`, `MinTummyGoalMinutes = 5`, `MaxTummyGoalMinutes = 120`,
  `TummyGoalStepMinutes = 5`. Sessions reuse `MaxSessionDuration`.

6.2 Store — `store/tummy.go`, a copy of `store/sleep.go` over `tummy_sessions`
(`CreateTummy`, `Tummy`, `RunningTummy`, `ListTummy`, `UpdateTummy`, `EndTummy`, `DeleteTummy`).
- New `ErrOtherTimerRunning`. `CreateTummy` with a nil end refuses when `sleep_sessions` has a running
  row; `CreateSleep` with a nil end refuses when `tummy_sessions` has one. Both checks inside the insert's
  transaction.
- `UpdateTummy`/`UpdateSleep` cannot re-open a finished session (existing rule), so only create needs the
  check.
- Registered in `moduleTables` as `"tummy": {"tummy_sessions", "started_at", true}`; counted in the kid
  row count (`kids.go`); included in kid deletion and export like sleep.

6.3 HTTP — `httpapi/tummy.go`, a copy of `httpapi/sleep.go`
- Routes, all Caregiver: `GET|POST /v1/kids/{kid}/tummy`, `GET|PATCH|DELETE /v1/kids/{kid}/tummy/{entry}`,
  `POST /v1/kids/{kid}/tummy/{entry}/end`; pinned in `matrix_test.go`.
- `ErrOtherTimerRunning` → `409 {"error":"other_timer_running"}` **(call)** on both tummy and sleep
  create.
- Kid view and kid PATCH gain `tummy_goal_minutes` (Guardian-only, like every kid field); out of bounds
  or off-step → `invalid` on that field.
- `home.running.tummy` beside `sleep` and `nursing`; `last` gains tummy.
- Summary: `tummy: {count, seconds}` per day; a session counts on the day it starts (the nursing rule),
  a running one up to now **(owner, 5)**.
- Timeline gains type `tummy`.

6.4 Modules and ages
- `model.Modules` gains `"tummy"` after `"sleep"`. Default on 0–11 months, off from 12 months
  **(owner)**; the existing "entry in the last 30 days or a running timer" carry-over applies.

6.5 PDF export
- A "Tummy time" tracker section shaped like sleep's: per entry "Tummy time until HH:MM (duration)" or
  running; daily total as a duration.

## 7. UI (`ui/`)

7.1 Tracker plumbing
- `constants.ts`: `tummy` in tracker kinds, `TIMER_KINDS`, labels ("Tummy time"; log/edit titles "Log
  tummy time"/"Edit tummy time"), timeline kinds and types, module labels, and the 0–11 quick-log order
  `['bottles','nursing','diapers','sleep','tummy']` **(owner: 5th button)**. No layout change: the grid
  flows as today, so the next enabled module (pumping, on at 0–11) fills the cell beside it **(owner)**.
- Tapping the tummy tile starts the timer at once, like sleep: a `?/startTummy` Home action beside
  `?/startSleep` **(owner)**. While sleep runs the tummy tile is hidden, and while tummy runs the sleep
  tile is hidden, extending `quickLog()`'s `busy` rule **(owner)**; the 409 path stays only as a race
  fallback and reuses the generic failure toast.
  Goal bounds mirrored client-side. Server constants as needed.
- The `[tracker=tracker]` param matcher, `entry-form`, `entry-submit`, `entry-failure`, `TrackerFields`,
  `QuickLog`, `RunningTimer`, `TimelineRow`, `today.ts`, `timeline.ts` (`weekCells` gains a `tummy`
  segment), `api.ts`, `types.ts`: tummy alongside sleep.
- `other_timer_running` maps to the generic failure toast (a race fallback; see Quick log).

7.2 Home progress
- The Today row for tummy time is the **full-width last row** of the `TodaySummary` grid (`col-span-2`;
  `dt` "Tummy time", `dd` the text, Progress beneath) **(owner)**, using shadcn-svelte **Progress** laid out
  as the docs' "Label" example **(owner)**: right-aligned muted tabular "18 / 30 min", bar value
  `min(total/goal, 1)`. Past the goal the text keeps counting ("42 / 30 min") and the bar stays full.
- Add Progress with the shadcn-svelte CLI, styled through tokens only. As built: Field is not used — its
  generated markup carries `dark:` utilities (AGENTS rule 3) and a label/group wrapper that would break
  Today's `dl`; the same layout is built with `dt`/`dd`.
- Timeline day totals show "18 / 30 min" as text, no bar.

7.3 Child settings
- A number input "Daily tummy time goal (minutes)", min 5, max 120, step 5, in the Child settings sheet
  and its page **(owner: number input)**, with the sentence under it: "WHO recommends at least 30 minutes
  a day for babies who aren't crawling yet." **(owner)**

7.4 Look — preset additions **(owner, via design review 2026-12-02)**
- `--hue-tummy: 300` (violet) in `tokens.css`/`tokens.json`, `.tracker-tummy` beside the other trackers;
  chip fill/text/bar from the BRAND.md (L, C) formulas. Re-run the contrast table. 200 was rejected: the
  Growth tile already uses it (`QuickLog.svelte`); 300 sits 25° from sleep and 30° from pumping in the
  bars and is used by no tile **(owner)**.
- Icon: lucide `turtle`; add `turtle.svg` to `design-system/icons/`.
- BRAND.md tracker table, DESIGN.md, and the Home, Timeline, Child settings and Growth page specs gain
  the new elements and their exact words, citing "owner decision 2026-12-02".

7.5 Timeline default range
- With no `from`/`to` in the URL, `readFilter` uses `today−6 … today` — the strip's `weekDates(today)` —
  instead of today alone **(owner)**. Explicit params are unchanged. Consequences: no strip cell is
  current by default; "Show all days" appears only after choosing one day.

7.6 Growth chart on LayerChart
- `GrowthChart.svelte` rebuilt with `layerchart@2.15.0` (peer `svelte ^5.57.0`): splines for percentile
  lines and the child's line, points, axes, labels, the selected ring.
- The chart-data table is unchanged and holds every value; its rows stay links to `?sel=<id>`.
- **Tooltip** in shared-x mode, on hover or tap anywhere in the plot: snaps to the nearest measurement and
  shows date, age, the child's value and percentile, each percentile line's value at that age, and a
  44 px link "Show this measurement" to `?sel=<id>`. This replaces "tapping a point is a link" in
  `pages/growth.md` **(owner)**; points themselves are not links.
- **Zoom/pan** on the age axis; the y-axis rescales to the points and percentile lines in view
  **(owner)**; zoom is not in the URL (kept while SvelteKit keeps the page mounted, reset on a measure
  change) **(owner)**; zoom-out clamped at the full view; **wheel zoom off** (wheel scrolls
  the page); drag pans; transform controls (zoom in, zoom out, reset; as built, three icon buttons calling
  LayerChart's transform state, since 2.15.0 ships no controls component) as 44 px targets for WCAG 2.5.1
  and 2.5.7 **(owner)**.
- Fixed width/height (340×250) until mounted so SSR emits the full SVG; as built the no-JS chart stays at
  that size, and once mounted it fills the column. **Gate:** the
  first chart task proves no-JS output; if impossible, stop and return to the owner.
- `growth-chart.ts` helpers that LayerChart replaces are removed; those it still needs stay with their
  tests.

## 8. Verification (pass condition)

- API pipeline from CLAUDE.md, green, including: exclusivity in both directions, a concurrent-start
  race test, goal bounds, summary counting, matrix pins, module defaults by band, export text.
- UI pipeline green; axe clean light/dark at 390 and 1280; screenshots, visual baselines and wiki pages
  regenerated.
- Docker images built and `scripts/smoke.sh` all `PASS:`.

## 9. Left to the builder

- Accessible names for the transform controls and the progress bar, written into the page specs before
  markup; any other new words come back to the owner.
- LayerChart component composition and the tooltip's layout within DESIGN tokens and sizes.

## 10. Release

Both images change (`api/`: migration, routes, export; `ui/`: sources and new dependencies `layerchart`
and shadcn `progress`/`field`). The edge still needs its pins bumped and a deploy.
