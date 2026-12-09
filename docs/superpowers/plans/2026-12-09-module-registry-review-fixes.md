# Module registry review fixes (round 1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land exactly the triage's FIX items F1–F4 on branch `ccr-e44f237b-t1bku0` (PR #46): pin the
sleep/tummy exclusivity across both containers, move a test-only helper out of production code, drop a
duplicate UI literal test, and exercise the smoke module-list guard's failure path.

**Architecture:** `model.ModuleInfo` gains `Excludes Module`; the golden file `testdata/modules.json` gains an
`excludes` field per module that the existing UI pin test (`matches the API registry field for field`) also
renders, and the Go timer store derives both its tables from the registry. Everything else is a move, a
deletion or a scratch-only check.

**Tech Stack:** Go (module toolchain, `GOTOOLCHAIN=auto`) + SQLite; SvelteKit/TypeScript + vitest (Node 24); bash.

**Authority (read both with this plan):**
- Spec: `docs/superpowers/specs/2026-12-09-module-registry-design.md`.
- Triage (the design of this round; implement its FIX items only, nothing from its DEFER list):
  `/tmp/claude-0/s/572822288849/scratchpad/review/hbt/triage-1.md`, from the review
  `/tmp/claude-0/s/572822288849/scratchpad/review/hbt/review-1.md` (findings M1, M2, M4, M5).

## Global Constraints

- The spec's non-goals still bind: no migration; no API or wire change; no codegen and no runtime endpoint;
  no visible UI change; `routes.go` and `httpapi/matrix_test.go` stay hand-wired and untouched.
- DEFER items stay untouched: `httpapi/timeline.go#newTimelineView` fallback, export `note()` and tracker
  titles, `entry-form` `timeKey`, `POINT_KINDS`, `TIMELINE_KINDS` `'visit'`.
- CLAUDE.md Rules 1–10 and AGENTS.md bind. Rule 9: every comment states a constraint, at most 2 lines.
  Rule 5: new error strings carry only module ids.
- Behaviour is identical: `ErrAlreadyRunning`/`already_running` and `ErrOtherTimerRunning`/
  `other_timer_running` keep every existing test green with no edit to an expected value.
- `api/internal/store/sleep_test.go` stays byte-identical (F2).
- `scripts/smoke.sh` is not edited (F4).
- Go commands run with `export GOTOOLCHAIN=auto`; UI commands with `export PATH=/opt/node24/bin:$PATH`.
- Every task leaves both pipelines green. Commit messages end with exactly these two lines:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01NpS3HSgjwqKwRaS5wGhkd1
  ```
- Never push. Negative checks run after the task's commit and are restored with `git checkout -- <file>`;
  `git status --porcelain` must be empty after each one.

## Rulings (judgment calls; none asked)

1. Ruling: Go's `Excludes` holds a module id (`Module`), and the golden file renders the excluded module's
   route kind — why: the UI's `excludes` is a `TimerKind` (route kind, the `running` key space) and
   `tracker_order` already renders route kinds — cost if wrong: none today (sleep and tummy have id = route);
   a future timer whose id differs from its route would show its route in the golden file.
2. Ruling: every golden module carries `"excludes"`, `""` when it excludes nothing — why: the other fields
   already use `""`/`false` rather than omission, and the UI renders `''` the same way — cost if wrong:
   13 lines of golden churn instead of 2.
3. Ruling: `TestRegistryInvariants` gains a symmetry check (an excluded module must be a timer that excludes
   back) — why: the triage's pass condition needs a Go-only edit of one entry to fail a test that names the
   pair; the stale-golden message only dumps the file — cost if wrong: a future one-way exclusion must relax
   this check.
4. Ruling: `newTimerTable` derives `table` as well as `other` — why: it is the same registry lookup, and a
   literal table beside a derived `other` would keep a hand-kept copy — cost if wrong: one extra derived
   field, covered by every sleep/tummy store test.
5. Ruling: no fallback for a timer table whose module excludes nothing (`other == ""`) — why: only sleep and
   tummy use `timerTable` and both are exclusive by design; removing one entry fails `TestRegistryInvariants`,
   and removing both entries (a deliberate un-exclusion) passes `TestRegistryInvariants` and then every sleep
   and tummy start test fails with an SQL error (`near "WHERE": syntax error`); no code guard — cost if wrong:
   a deliberate future un-exclusion answers 500 on start until `timers.go` skips an empty `other`; the tests
   show it before merge.
6. Ruling: F2's helper lives in a new `api/internal/store/timers_test.go` — why: it sits beside `timers.go`,
   which held it, and `sleep_test.go` stays byte-identical — cost if wrong: none.
7. Ruling (controller, plan review 1 Minor 1): F3 deletes from the `derives the constants with their former
   values` block only the assertions whose values the golden pin already carries: `MODULES` (the
   `MODULE_REGISTRY` ids the first test pins) and `TRACKER_KINDS` (it is `TRACKER_ORDER`, pinned as
   `tracker_order`). It keeps every exact assertion the golden file does not carry: `TIMER_KINDS`,
   `TIMELINE_TYPE`, `TRACKER_ROUTE`, `MODULE_LABEL`, `TRACKER_LABEL` and `TRACKER_TITLE` (the derived exports
   of `constants.ts`, the labels and titles, and the edit titles `Edit bottle`, `Edit nursing`, `Edit pumping`,
   `Edit sleep` and `Edit meal`, which e2e checks only as `/^Edit /`) — why: the golden pin reads
   `MODULE_REGISTRY` and `TRACKER_ORDER`, not these exports, so the block is their only direct value check —
   cost if wrong: two lists stay that a later change to `MODULES` or `TRACKER_KINDS` need not touch.
8. Ruling: F4 runs a scratch harness, not committed, and `smoke.sh` is not edited — why: the triage allows
   it, `smoke.sh` cannot be sourced (it starts Docker at top level), and extracting a function edits the
   script for no runtime gain — cost if wrong: the failure-path check is not repeatable from the repo; this
   plan carries the harness text.
9. Ruling: the harness `sed`-extracts the five guard lines from the committed `smoke.sh` and `eval`s them
   with `api_call` and `fail` stubbed — why: it tests the committed lines, not a copy — cost if wrong: if
   the lines move or change shape the harness exits 2 (`HARNESS: guard lines not found`), never a false pass.
10. Ruling: smoke runs on images built from the scratch CA Dockerfiles
    (`/tmp/claude-0/s/572822288849/scratchpad/{api,ui}.Dockerfile`), which differ from the committed ones only
    by the build-stage proxy CA lines — why: the committed Dockerfiles fail here with x509 unknown authority
    — cost if wrong: smoke ran on a build environment CI does not use; CI's `images` job is the check of the
    committed Dockerfiles.

## Review Focus

1. A sleep start while tummy time runs, and the reverse, still answers `ErrOtherTimerRunning` and HTTP 409
   `other_timer_running` after the derivation (existing `TestTummyRefusedWhileSleepRuns`,
   `TestSleepRefusedWhileTummyRuns`, `httpapi/tummy_test.go`; Task 1 Step 7).
2. Concurrent sleep and tummy starts still give one start and one `ErrOtherTimerRunning`
   (`TestConcurrentTummyAndSleepStarts`; Task 1 Step 7 and the `-race` run in Task 5).
3. Nursing, a timer that excludes nothing, is unaffected: golden `"excludes": ""`, and a running nursing
   session still hides only the nursing tile (`src/lib/quick-log.test.ts`; Task 1 Step 7).
4. `-update` is byte-stable: running it twice leaves no diff (Task 1 Step 4).
5. Smoke's golden grep (`"id": *"…"`) ignores the new `excludes` key, so its 13 ids are unchanged: the
   harness passes against the post-F1 golden file (Task 4 Step 2).

---

### Task 1: F1 — the sleep/tummy exclusivity is pinned on both sides

**Files:**
- Modify: `api/internal/model/registry.go:7-16` (struct; the field goes after `:12`), `:30-31` (sleep and tummy
  entries)
- Modify: `api/internal/model/registry_test.go:17-23` (`goldenModule`), `:33-35` (`renderGolden` loop),
  `:106-108` (invariant, after the timer check)
- Regenerate: `api/internal/model/testdata/modules.json`
- Modify: `api/internal/store/timers.go:19-22`
- Modify: `ui/src/lib/registry.test.ts:18-27` (`Golden`), `:49` (`rendered`)

**Interfaces:**
- Produces (package `model`): `ModuleInfo.Excludes Module`, set to `"tummy"` on sleep and `"sleep"` on tummy.
- Produces (package `store`, unexported):
  `func newTimerTable[T model.SleepSession | model.TummySession](m model.Module) timerTable[T]`.
- Golden module shape: `{id, route, timeline_type, feed_only, timer, excludes}`; `excludes` is the excluded
  module's route kind or `""`.

- [ ] **Step 1: Write the failing Go tests** in `registry_test.go`

```go
type goldenModule struct {
	ID           string `json:"id"`
	Route        string `json:"route"`
	TimelineType string `json:"timeline_type"`
	FeedOnly     bool   `json:"feed_only"`
	Timer        bool   `json:"timer"`
	Excludes     string `json:"excludes"`
}
```

```go
	for _, m := range Registry {
		excluded, _ := Info(m.Excludes)
		g.Modules = append(g.Modules, goldenModule{ID: string(m.ID), Route: m.Route, TimelineType: m.TimelineType, FeedOnly: m.FeedOnly, Timer: m.Timer, Excludes: excluded.Route})
	}
```

In `TestRegistryInvariants`, right after the `timer module %q is not a tracker` check:

```go
		if other, ok := Info(m.Excludes); m.Excludes != "" && (!ok || !m.Timer || !other.Timer || other.Excludes != m.ID) {
			t.Errorf("timer %q excludes %q, which must be a timer that excludes it back", m.ID, m.Excludes)
		}
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd api && go test ./internal/model -count=1`
Expected: build FAIL containing `m.Excludes undefined (type ModuleInfo has no field or method Excludes)`.

- [ ] **Step 3: Add the field and the two values** in `registry.go`

Field, between `Timer` and `Route` (gofmt aligns it):

```go
	Excludes       Module // the timer whose running row refuses this one's start, and the reverse
```

Entries: sleep gets `Timer: true, Excludes: "tummy", Route: "sleep"`; tummy gets
`Timer: true, Excludes: "sleep", Route: "tummy"`. No other entry changes.

Run: `go test ./internal/model -count=1`
Expected: FAIL, `--- FAIL: TestRegistryGolden` with
`testdata/modules.json is stale (go test ./internal/model -run TestRegistryGolden -update)`; the `got:` dump
shows `"excludes": ""` after each `"timer"`.

- [ ] **Step 4: Regenerate the golden file and check it**

Run:
```bash
go test ./internal/model -run TestRegistryGolden -update -count=1
go test ./internal/model -run TestRegistryGolden -update -count=1
git diff --stat internal/model/testdata/modules.json
git diff internal/model/testdata/modules.json | grep '^+.*excludes' | grep -v '""'
go test ./internal/model -count=1
```
Expected: `1 file changed, 26 insertions(+), 13 deletions(-)`; exactly two non-empty lines,
`+      "excludes": "tummy"` (in the `sleep` object) and `+      "excludes": "sleep"` (in `tummy`); the second
`-update` changes nothing; `ok  	github.com/davcs86/happybabytracker/api/internal/model`.

- [ ] **Step 5: Run the UI pin to verify it now fails**

Run: `cd ui && pnpm test src/lib/registry.test.ts`
Expected: `× matches the API registry field for field`, diff with `-       "excludes": "",` in every module
(`"excludes": "tummy"` under `"id": "sleep"`, `"excludes": "sleep"` under `"id": "tummy"`);
`Tests  1 failed | 4 passed (5)`.

- [ ] **Step 6: Render `excludes` in the UI pin** (`registry.test.ts`)

Add `excludes: string;` after `timer: boolean;` in `Golden.modules`, and in `rendered`:

```ts
				timer: 'tracker' in m ? m.tracker.timer : false,
				excludes: 'tracker' in m && 'excludes' in m.tracker ? m.tracker.excludes : ''
```

Run: `pnpm test src/lib/registry.test.ts && pnpm exec prettier --check src/lib/registry.test.ts && pnpm exec eslint src/lib/registry.test.ts`
Expected: `Tests  5 passed (5)`; prettier `All matched files use Prettier code style!`; eslint prints nothing.

- [ ] **Step 7: Derive the timer tables from the registry** (`timers.go:19-22`)

```go
var (
	sleepTimers = newTimerTable[model.SleepSession]("sleep")
	tummyTimers = newTimerTable[model.TummySession]("tummy")
)

// newTimerTable is module m's table; other is the table of the module the registry says m excludes.
func newTimerTable[T model.SleepSession | model.TummySession](m model.Module) timerTable[T] {
	info, _ := model.Info(m)
	excluded, _ := model.Info(info.Excludes)
	return timerTable[T]{table: info.Table, other: excluded.Table}
}
```

Run:
```bash
cd api && gofmt -l . && go vet ./internal/model ./internal/store
go test ./internal/model ./internal/store -run 'Registry|Derived|Sleep|Tummy|Timer|Running|Export' -count=1
go test ./internal/httpapi -run 'Sleep|Tummy|Timer|Home' -count=1
cd ../ui && pnpm test src/lib/quick-log.test.ts src/lib/registry.test.ts
```
Expected: `gofmt -l` prints nothing; every package `ok`; vitest all passed, 0 failed.

- [ ] **Step 8: Commit**

```bash
git add api/internal/model/registry.go api/internal/model/registry_test.go api/internal/model/testdata/modules.json api/internal/store/timers.go ui/src/lib/registry.test.ts
git commit -m "fix: pin the sleep/tummy exclusivity in the registry and the golden file

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01NpS3HSgjwqKwRaS5wGhkd1"
```

- [ ] **Step 9: Negative checks** (each restored with `git checkout -- <file>`, then `git status --porcelain` empty)

  - **N1a, Go only, one entry:** remove `Excludes: "sleep", ` from the tummy entry in `registry.go`. Run
    `go test ./internal/model -count=1; go test ./internal/store -run 'Refused' -count=1`. Expected:
    `timer "sleep" excludes "tummy", which must be a timer that excludes it back` (TestRegistryInvariants),
    `testdata/modules.json is stale`, then in the store run
    `--- FAIL: TestTummyRefusedWhileSleepRuns` with
    `tummy_test.go:141: tummy start while asleep: SQL logic error: near "WHERE": syntax error (1), want ErrOtherTimerRunning`
    and `--- FAIL: TestSleepRefusedWhileTummyRuns` with
    `tummy_test.go:150: SQL logic error: near "WHERE": syntax error (1)` (every tummy start fails).
  - **N1b, Go only, both entries, golden regenerated** (the careless `-update`): remove both `Excludes`
    values, run `go test ./internal/model -run TestRegistryGolden -update -count=1`, then
    `cd ui && pnpm test src/lib/registry.test.ts`. Expected: `× matches the API registry field for field`
    with `-       "excludes": "",` / `+       "excludes": "tummy",` above `"id": "sleep"` and
    `-       "excludes": "",` / `+       "excludes": "sleep",` above `"id": "tummy"`. Restore
    `registry.go` and `testdata/modules.json`.
  - **N1c, UI only:** in `ui/src/lib/registry.ts` delete `excludes: 'sleep'` (and the comma before it) from
    the tummy tracker. Run `pnpm test src/lib/registry.test.ts`. Expected: `× matches the API registry field
    for field` with `-       "excludes": "sleep",` / `+       "excludes": "",` above `"id": "tummy"`.

---

### Task 2: F2 — `insertSleep` moves out of production code

**Files:**
- Modify: `api/internal/store/timers.go:75-77` (delete `insertSleep` and its trailing blank line)
- Create: `api/internal/store/timers_test.go`
- Unchanged: `api/internal/store/sleep_test.go` (its line 355 calls `insertSleep`)

- [ ] **Step 1: Delete `insertSleep` from `timers.go` and verify the build of the tests fails**

Run: `cd api && go vet ./internal/store`
Expected: FAIL, `vet: internal/store/sleep_test.go:355:10: undefined: insertSleep`.

- [ ] **Step 2: Create `api/internal/store/timers_test.go`**

```go
package store

import (
	"context"
	"database/sql"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// insertSleep inserts past create's checks, for the running-index backstop test.
func insertSleep(ctx context.Context, tx *sql.Tx, v model.SleepSession) error {
	return sleepTimers.insert(ctx, tx, v)
}
```

- [ ] **Step 3: Verify**

Run:
```bash
gofmt -l . && go vet ./... && go build ./...
go test ./internal/store -run 'TestRunningIndexMapsToAlreadyRunning|Sleep|Tummy' -count=1
grep -n insertSleep internal/store/*.go | grep -v _test.go
git diff --quiet HEAD -- internal/store/sleep_test.go && echo sleep_test-unchanged
```
Expected: `gofmt -l` prints nothing; `ok  	github.com/davcs86/happybabytracker/api/internal/store`; the grep
prints nothing; `sleep_test-unchanged`.

- [ ] **Step 4: Commit**

```bash
git add api/internal/store/timers.go api/internal/store/timers_test.go
git commit -m "refactor(api): move the test-only insertSleep into a store test helper

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01NpS3HSgjwqKwRaS5wGhkd1"
```

- [ ] **Step 5: Negative check** — delete `api/internal/store/timers_test.go`; run `go vet ./internal/store`.
  Expected: `vet: internal/store/sleep_test.go:355:10: undefined: insertSleep`. Restore with
  `git checkout -- internal/store/timers_test.go`.

---

### Task 3: F3 — drop the duplicate UI literal list; keep and explain the Go one

**Files:**
- Modify: `ui/src/lib/registry.test.ts:3-14` (imports), the `MODULES` and `TRACKER_KINDS` assertions in the
  `derives the constants with their former values` block (Ruling 7)
- Modify: `api/internal/model/registry_test.go`, the line above `func TestDerivedLists`

- [ ] **Step 1: Delete the golden-covered assertions and the now-unused import**

In `it('derives the constants with their former values', …)` delete `expect(MODULES).toEqual([…])` and
`expect(TRACKER_KINDS).toEqual([…])`; keep every other assertion. Drop `TRACKER_KINDS` from the import
(`MODULES` stays: other tests in the file use it).

Run: `cd ui && pnpm test src/lib/registry.test.ts && pnpm exec prettier --check src/lib/registry.test.ts && pnpm exec eslint src/lib/registry.test.ts`
Expected: `Tests  5 passed (5)`; prettier clean; eslint prints nothing.

- [ ] **Step 2: Add the Go comment** (one line, Rule 9) directly above `func TestDerivedLists`:

```go
// TestDerivedLists keeps hand-written literals: a careless -update rewrites testdata/modules.json, never these.
```

Run: `cd api && gofmt -l . && go test ./internal/model -count=1`
Expected: nothing from `gofmt -l`; `ok  	github.com/davcs86/happybabytracker/api/internal/model`.

- [ ] **Step 3: Commit**

```bash
git add ui/src/lib/registry.test.ts api/internal/model/registry_test.go
git commit -m "test: drop the UI literal list the golden pin covers; keep the Go one as the -update guard

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01NpS3HSgjwqKwRaS5wGhkd1"
```

- [ ] **Step 4: Negative checks** (restore each with `git checkout -- <file>`)

  - **N3a, the UI pin still catches what the deleted block caught:** swap `'sleep'` and `'tummy'` in
    `TRACKER_ORDER` (`ui/src/lib/registry.ts`). Run `pnpm test src/lib/registry.test.ts`. Expected:
    `× matches the API registry field for field` with, under `"tracker_order"`, `-     "sleep",` before
    `"tummy",` and `+     "sleep",` after it; `Tests  1 failed | 4 passed (5)`.
  - **N3b, the kept Go literals catch a careless `-update`:** swap `"sleep", "tummy"` in Go's `TrackerOrder`,
    run `go test ./internal/model -run TestRegistryGolden -update -count=1`, then
    `go test ./internal/model -count=1`. Expected: `--- FAIL: TestDerivedLists` with
    `TimelineTypes = ["bottle" "nursing" "pumping" "tummy" "sleep" "diaper" "meal" "symptom"], want ["bottle" "nursing" "pumping" "sleep" "tummy" "diaper" "meal" "symptom"]`
    and
    `TimelineFeedTypes = ["bottle" "nursing" "pumping" "tummy" "sleep" "diaper" "meal" "symptom" "visit"], want ["bottle" "nursing" "pumping" "sleep" "tummy" "diaper" "meal" "symptom" "visit"]`.
    Restore `registry.go` and `testdata/modules.json`.
  - **N3c, a kept edit title still fails a unit test by name (Ruling 7):** in `ui/src/lib/registry.ts` change
    `edit: 'Edit bottle'` to `edit: 'Edit bottles'`. Run `pnpm test src/lib/registry.test.ts`. Expected:
    `FAIL  |server| src/lib/registry.test.ts > the module registry > derives the constants with their former values`
    with `-     "edit": "Edit bottle",` / `+     "edit": "Edit bottles",`; `Tests  1 failed | 4 passed (5)`.

---

### Task 4: F4 — exercise the smoke module-list guard's failure path (no commit)

**Files:** none in the repo. Scratch only: `/tmp/claude-0/s/572822288849/scratchpad/f4/` (harness and
canned bodies). `scripts/smoke.sh` is not edited.

- [ ] **Step 1: Write the harness** `/tmp/claude-0/s/572822288849/scratchpad/f4/guard-harness.sh` (chmod +x)

```bash
#!/usr/bin/env bash
# usage: guard-harness.sh <repo> <status> <canned-body-file>: runs smoke.sh's 4n module-list guard, verbatim, on a canned API answer.
set -euo pipefail
REPO="$1" STATUS="$2" CANNED="$3"
WORK="$(mktemp -d)" SESSION_A=- KID_ID=kid
trap 'rm -rf "$WORK"' EXIT
GUARD="$(sed -n '/^code="\$(api_call modules-all /,/^  fail "4n module list"/p' "$REPO/scripts/smoke.sh")"
[ "$(printf '%s\n' "$GUARD" | wc -l)" = 5 ] || { echo "HARNESS: guard lines not found" >&2; exit 2; }
api_call() { cp "$CANNED" "$WORK/$1.body"; echo "$STATUS"; }
fail() { echo "FAIL: $1${2:+: $2}" >&2; exit 1; }
eval "$GUARD"
echo "GUARD PASSED: ${ALL_MODULES[*]}"
```

Canned bodies, in the API's compact shape (`{"modules":[{"module":"…","enabled":…,"default":…,"overridden":…}]}`):

```bash
cd /tmp/claude-0/s/572822288849/scratchpad/f4
body() { printf '{"modules":['; local first=1; for m in "$@"; do [ $first = 1 ] || printf ','; first=0; printf '{"module":"%s","enabled":true,"default":true,"overridden":false}' "$m"; done; printf ']}\n'; }
ALL="bottles nursing pumping diapers sleep tummy feeding milestones growth vaccination sickness medication visits"
body $ALL > match.json
body ${ALL/ tummy/} > missing-tummy.json
body ${ALL/sleep tummy/tummy sleep} > swapped.json
echo '{"modules":[]}' > empty.json
```

- [ ] **Step 2: Run every case against the committed `smoke.sh` and the post-F1 golden file**

Run (`R=/home/user/happybabytracker`):
```bash
for c in "200 match.json" "200 missing-tummy.json" "200 swapped.json" "200 empty.json" "500 match.json"; do
  set -- $c; echo "== $1 $2"; ./guard-harness.sh "$R" "$1" "$2"; echo "exit $?"; done 2>&1
```
Then the vacuous case, both sides empty, in a fake repo whose golden file lists no module:
```bash
F=$(mktemp -d -p .) && mkdir -p $F/scripts $F/api/internal/model/testdata && cp $R/scripts/smoke.sh $F/scripts/ &&
  echo '{"modules":[]}' > $F/api/internal/model/testdata/modules.json && ./guard-harness.sh "$F" 200 empty.json; echo "exit $?"; rm -rf "$F"
```

Expected (verification notes; recorded from a dry run of this harness on d673b6d and on the post-F1 golden):

```
== 200 match.json
GUARD PASSED: bottles nursing pumping diapers sleep tummy feeding milestones growth vaccination sickness medication visits
exit 0
== 200 missing-tummy.json
FAIL: 4n module list: status 200, API 'bottles nursing pumping diapers sleep feeding milestones growth vaccination sickness medication visits' vs golden 'bottles nursing pumping diapers sleep tummy feeding milestones growth vaccination sickness medication visits'
exit 1
== 200 swapped.json
FAIL: 4n module list: status 200, API 'bottles nursing pumping diapers tummy sleep feeding milestones growth vaccination sickness medication visits' vs golden 'bottles nursing pumping diapers sleep tummy feeding milestones growth vaccination sickness medication visits'
exit 1
== 200 empty.json
FAIL: 4n module list: status 200, API '' vs golden 'bottles nursing pumping diapers sleep tummy feeding milestones growth vaccination sickness medication visits'
exit 1
== 500 match.json
FAIL: 4n module list: status 500, API 'bottles nursing pumping diapers sleep tummy feeding milestones growth vaccination sickness medication visits' vs golden 'bottles nursing pumping diapers sleep tummy feeding milestones growth vaccination sickness medication visits'
exit 1
FAIL: 4n module list: status 200, API '' vs golden ''
exit 1
```

- [ ] **Step 3: Negative check of the harness itself** — in a fake repo copy of `smoke.sh`, change
  `fail "4n module list"` to `fail "4n modules"`; run the harness. Expected: `HARNESS: guard lines not found`,
  exit 2 (the harness cannot pass on lines it did not find). Then `git -C /home/user/happybabytracker status
  --porcelain` prints nothing and `git diff --quiet d673b6d -- scripts/smoke.sh` succeeds.

---

### Task 5: Final verification on the final HEAD (no commit)

Logs go to `.superpowers/sdd/2026-12-09-module-registry-review-fixes/` (git-excluded). The `-race`
store/httpapi tests take about 7 minutes and e2e about 15; run each pipeline in the background and wait on
its `exit` line.

- [ ] **Step 1: API pipeline** (CLAUDE.md Commands)

```bash
cd api && export GOTOOLCHAIN=auto && gofmt -l . && go vet ./... && GOTOOLCHAIN=$(go env GOVERSION) go run honnef.co/go/tools/cmd/staticcheck@v0.8.2 ./... && go test ./... -race -count=1; echo "exit $?"
```
Expected: `gofmt -l` prints nothing, staticcheck prints nothing, every package `ok` (21 `ok` lines, the rest
`[no test files]`), `exit 0`.

- [ ] **Step 2: UI pipeline**

```bash
cd ui && export PATH=/opt/node24/bin:$PATH && pnpm install --frozen-lockfile && pnpm check && pnpm lint && pnpm test && PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm test:e2e --trace off; echo "exit $?"
```
Expected: svelte-check `0 ERRORS 0 WARNINGS`; lint clean; vitest `Tests  1786 passed (1786)` (no test
is deleted: Ruling 7); e2e `1413 passed`, `12 skipped`, 0 failed; `exit 0`.

- [ ] **Step 3: Images and smoke** (Ruling 10)

```bash
diff api/Dockerfile /tmp/claude-0/s/572822288849/scratchpad/api.Dockerfile
diff ui/Dockerfile /tmp/claude-0/s/572822288849/scratchpad/ui.Dockerfile
docker build -t hbt-api:dev -f /tmp/claude-0/s/572822288849/scratchpad/api.Dockerfile --build-context ccr=/root/.ccr api
docker build -t hbt-ui:dev -f /tmp/claude-0/s/572822288849/scratchpad/ui.Dockerfile --build-context ccr=/root/.ccr ui
shellcheck scripts/smoke.sh && scripts/smoke.sh hbt-api:dev hbt-ui:dev; echo "exit $?"
```
Expected: the diffs show only the CA lines (api: `COPY --from=ccr ca-bundle.crt /ccr-ca.crt` and
`RUN SSL_CERT_FILE=/ccr-ca.crt go mod download`; ui: the `COPY` and `ENV NODE_EXTRA_CA_CERTS=/ccr-ca.crt`);
both builds succeed; smoke prints 28 lines, every one `PASS:`, and `exit 0`. If the scratch Dockerfiles are
gone, recreate them from the committed ones with exactly those lines. CI's `images` job is the check of the
committed Dockerfiles.

- [ ] **Step 4: Scope check**

```bash
git diff --stat d673b6d..HEAD
git status --porcelain
```
Expected: only `api/internal/model/registry.go`, `api/internal/model/registry_test.go`,
`api/internal/model/testdata/modules.json`, `api/internal/store/timers.go`,
`api/internal/store/timers_test.go`, `ui/src/lib/registry.test.ts` (and this plan's own commit); a clean tree.

**Release note for the PR (the controller writes the PR body):** this round changes `api/` production
sources (`model/registry.go`, `store/timers.go`), so the API image content changes; the UI change is a test
file only, so the UI build output does not change in this round (the branch as a whole changes both images).
The edge still needs its pins bumped and a deploy after merge.
