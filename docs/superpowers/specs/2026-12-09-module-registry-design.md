# Module registry — design

> Status: draft for owner approval · 2026-12-09
> Source: `docs/repo-surveyor/debt-radar-findings.md` (survey at `50df73b`) — the module-list, per-tracker
> switch and sleep/tummy findings.

## Intent

The owner wants a cleaner codebase, ready for new modules. Tummy time is the latest module (plan
`docs/superpowers/plans/2026-12-02-tummy-time.md`). Adding it touched:

- 19 Go files
- 22 UI files
- a migration that rebuilt `kid_modules` only to extend its `CHECK` list

Several touch points are lists kept by hand. A miss in any of them fails silently:

- `scripts/smoke.sh:1271` `ALL_MODULES` still omits `tummy`.
- `export.go#sectionWriters` drops a module that has no writer without saying so.
- The four per-tracker `switch`es in the UI have no exhaustiveness guard.

**Success** means adding the next tracker module works like this:

- Its own files (store, handlers, form fields, component, migration) are written once.
- Each container's registry gets one new entry.
- Every other place that must know about the module either derives from the registry or fails a test or
  type-check naming the module.

## Goals

1. **One Go registry** of modules (`model`), from which every Go per-module list derives:
   - `model.Modules`
   - `constants.ExportModules`
   - `export.moduleTitle`
   - `export.sectionWriters`
   - `httpapi.timelineModules`
   - `store.moduleTables`
   - `store.DefaultEnabled`
   - `store.TimelineTypes` / `TimelineFeedTypes`
2. **One UI registry** of modules and trackers (`ui/src/lib/`), from which every UI per-module map and union
   derives. The `ui/src/lib/constants.ts` maps:
   - `MODULES`, `MODULE_LABEL`, `TRACKER_ROUTE`
   - `TRACKER_KINDS`, `TIMER_KINDS`
   - `TIMELINE_TYPE`, `TRACKER_TITLE`, `TRACKER_LABEL`
   - `QUICK_LOG_FIRST`

   The `ui/src/lib/types.ts` unions:
   - `ModuleId`, `TrackerKind`, `TimerKind`, `TimelineType`
3. **The per-tracker switches become typed tables.** The compiler then rejects a tracker without an entry:
   - `ui/src/lib/entry-edit.ts` `createValues` / `editValues`
   - `ui/src/lib/server/entry-form.ts` `build`
   - `ui/src/lib/timeline.ts` `timelineLine`

   They become per-tracker entries in a table typed `satisfies Record<TrackerKind, …>`.
4. **The two registries are pinned to each other by tests in both containers, and to the database:**
   - The ids, order, tracker/route mapping, timeline types and timer flags must match.
   - The SQL `CHECK (module IN (…))` on `kid_modules` must equal the Go registry's ids.
5. **Smoke derives its module list from the API.** It reads `GET /v1/kids/{kid}/modules` instead of
   `ALL_MODULES`, so smoke covers every module, `tummy` included.
6. **Sleep and tummy share one generic timer-session implementation** in Go (store and handlers), over their
   two existing tables.

## Non-goals

- **No database migration.** Tables, columns, indexes and the `kid_modules` `CHECK` stay as they are (owner
  decision: "code only").
- **No API or wire change.** The JSON shapes, routes, status codes and the summary/home/kid views stay
  byte-identical. Rule 1 (contract with the edge) is untouched.
- **No runtime registry endpoint** and no codegen. The owner chose mirrored registries pinned by tests.
- **No new module, and no visible UI change.**
- **The bespoke pages of non-tracker modules keep their own code.** These are growth, vaccination,
  medication, visits and milestones. The registry carries only their id, order, label and defaults.
- **The other debt-radar findings are out of scope.** Examples: the `api.ts` split, duplicated messages, the
  drawer fallback. They belong to the next spec (the rest of happybabytracker's debt). The drawer table is
  also out of scope: tracker routes already match generically (`/log/[^/]+`), so a new tracker needs no
  drawer entry.

## Anti-goals (a failure even if it works)

- Reflection, string-keyed dynamic dispatch or code generation. The registries are plain typed literals.
- A generic tracker abstraction over the bespoke modules' pages.
- Any change in what users see or what the API returns. The existing e2e, visual baselines and smoke must
  pass unmodified, except for the smoke module-list change in Goal 5.
- A pin test that can be satisfied by editing only one side.

## Constraints

- **CLAUDE.md rules.**
  - Rule 7: limits stay in the constants files.
  - Rule 9: comments state constraints, at most 2 lines.
  - "Touch only what the task requires".
  - `AGENTS.md` binds any `ui/` change.
- **`ui/` is the UI image's build context** (`docker build ui`). Runtime UI code cannot import from `api/`.
  Only tests may read across the two directories.
- **The UI unit tests run against a stub API.** Smoke stays the real check that the two containers agree.
- **Both images change.** The edge needs a pin bump and a deploy after merge (CLAUDE.md, Release).

## Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | A Go registry and a TS registry, pinned by tests in both containers | Two literals to edit, but no new contract or tooling; matches the repo's existing "Mirrors … constants.go" pattern | **Chosen** (owner) |
| B | The API serves the registry; the UI reads it at runtime | One source of truth, but adds an API contract, and the UI still needs per-module Svelte code | Rejected |
| C | Generate the TS from Go | One source with no runtime contract, but adds a codegen step to both builds and CI | Rejected |

| | Database reach | Trade-off | Decision |
|---|---|---|---|
| Code only | No migration; the `CHECK` stays, pinned by a test; sleep/tummy share Go code over two tables | A new module still needs one `kid_modules` rebuild migration, made unforgettable by the pin | **Chosen** (owner) |
| Schema too | Drop the `CHECK`; merge sleep and tummy into `timer_sessions` | No migration per new timer module, but moves every live sleep/tummy row | Rejected |

## Design (decided parts)

### Go registry — `api/internal/model`

One ordered slice of module descriptors. Its order is the display order, which today is `model.Modules`. Each
descriptor carries what the scattered lists carry today:

| Field | Replaces | Notes |
|---|---|---|
| `ID model.Module` | `model.Modules`, `constants.ExportModules` | Order = display order |
| `Title string` | `export.moduleTitle` | |
| `DefaultOn func(kidtime.Band) bool` (or an equivalent band set) | `store.DefaultEnabled`, including its `tummy` special case | Spec §7.2 table |
| `Table`, `TimeCol string`, `Timer bool` (trackers and milestones only) | `store.moduleTables` | |
| `TimelineType string` (empty when not on the timeline) | `httpapi.timelineModules`, `store.TimelineTypes` | `sickness` → `symptom`, `feeding` → `meal` |

- **Export writers stay in `export`** (`model` must not import `export`). `sectionWriters` stays a map, but a
  test asserts it has exactly one writer per registry id. That closes the silent-drop path.
- **`visit` stays a timeline feed type outside `TimelineTypes`.** `TimelineTypes` stays the summary and
  export subset, exactly as today.
- **`constants.ExportModules`** derives from the registry or is pinned to it. Its existing test
  (`httpapi/export_test.go:292`) stays green either way.

### UI registry — `ui/src/lib/`

- **Client-safe registry.** One `as const` table of modules: id, label and, for trackers, the route kind,
  tracker label, titles, timeline type, timer flag and quick-log bands.
  - `MODULES`, `MODULE_LABEL`, `TRACKER_ROUTE`, `TRACKER_KINDS`, `TIMER_KINDS`, `TIMELINE_TYPE`,
    `TRACKER_TITLE`, `TRACKER_LABEL` and `QUICK_LOG_FIRST` become derived exports with the same names and
    values. Call sites don't change.
  - The `types.ts` unions derive from the table (`typeof …[number]['id']`, and so on).
- **Per-tracker behaviour tables.** Each table is typed `satisfies Record<TrackerKind, …>`:
  - In `ui/src/lib/`: the client-side `createValues`, `editValues` and `timelineLine` cases.
  - In `ui/src/lib/server/` (server-only, Rule 6): `entry-form.ts`'s `build` cases.
  - A missing tracker is a `pnpm check` error. Each existing `case` body moves unchanged into its entry.

### Pins

- **Go → golden file.** A Go test renders the registry's agreed fields to a checked-in JSON file under
  `api/internal/model/testdata/`:
  - ids in order
  - tracker route kind
  - timeline type
  - timer flag

  The test fails when the file is stale, with the usual `-update` flag to regenerate it.
- **UI → the same golden file.** A UI unit test reads that file by relative path from the repo and asserts the
  TS registry matches field for field. A one-sided edit fails CI in the container that wasn't edited.
- **Database.** A Go store test opens a migrated database, reads the `kid_modules` `CHECK` list from
  `sqlite_master`, and asserts it equals the registry ids. A new module without its rebuild migration fails
  this test.
- **Smoke.** `ALL_MODULES` is replaced by the ids `GET /v1/kids/{kid}/modules` returns. Smoke also asserts
  they equal the golden file's ids, which is the runtime check the stubbed UI tests can't give.

### Sleep and tummy

- `store/sleep.go` and `store/tummy.go` become one generic timer-session implementation, parameterised by
  table name. Likewise `httpapi/sleep.go` and `httpapi/tummy.go`.
- `model.SleepSession` and `model.TummySession` keep their names and JSON. The shared invariant
  (`InvalidField`) lives once.
- The cross-timer exclusivity (`ErrOtherTimerRunning`) keeps its current behaviour and tests.

## Left to the builder

- Go generics vs a small table-parameterised struct for the timer-session store, whichever reads cleaner. The
  exported method names on `*Store` may stay as thin wrappers if that keeps the call sites untouched.
- The exact descriptor field names and file placement inside `model` and `ui/src/lib/`.
- Whether `DefaultOn` is a function or a band set.
- The golden file's exact JSON shape.
- The task order, as long as every step leaves both pipelines green (`CLAUDE.md` Commands).

## Verification (pass conditions)

1. The API pipeline is green: `gofmt -l`, `go vet`, `staticcheck`, `go test -race`.
2. The UI pipeline is green: `pnpm check`, `lint`, `test`, `test:e2e`, with the visual baselines unchanged.
3. `scripts/smoke.sh` passes with every line `PASS:`, and its export step now includes `tummy`.
4. **Negative checks, run once and recorded in the PR.** Each of the following must fail with a message
   naming the module:
   - removing one module from only the Go registry
   - removing one module from only the TS registry
   - deleting one `sectionWriters` entry
   - deleting one tracker entry from a UI behaviour table
5. The API JSON is unchanged. The existing handler tests pass with no edits to their expected bodies.
