# record-goldens

**Since Phase 6 Task B10 only the replay is here** (`golden/`): the recorder (`main.go`, `legacy.go`, `fixtures.go`,
`corpus.go`, `ui.go`) is gone with the legacy REST API it wrote the fixtures through. It could no longer record since
Task B5 (see below). The goldens and fixtures stay as the commit `testdata/goldens/SOURCE` names recorded them; record
from that commit if they must change. What follows describes that recorder.

Records the legacy SQLite fixtures (`testdata/legacy`) and the goldens of what spec §4.1 and §8.3 keep for
happybabytracker (`testdata/goldens`): the `.ics` download of each visit shape, the PDF export, and the built UI's
`/service-worker.js` and `/manifest.webmanifest`. The kit port (Phase 6 Tasks B4–B12) is held to them. The REST API is
not a contract (§4.2), so there are no REST goldens. It records in process from this commit's own `api/internal`
packages, with no image and no container (Phase 5b OQ-1's method); the UI files come from `pnpm build` of this
commit's `ui/`. Hand-run only: CI runs the replay tests, never the recorder, and the API image's Dockerfile copies
only `cmd/` and `internal/`.

```bash
cd api
go run ./tools/record-goldens               # rewrites ../testdata/goldens and ../testdata/legacy (README.md stays)
go run ./tools/record-goldens --self-test   # records twice into a temp dir and compares
```

It needs `pnpm` and `node` on the PATH and `ui/node_modules` installed. It refuses to run when non-test code under
`api/internal`, `api/cmd` or `ui`, or `go.mod`/`go.sum`, differs from `HEAD`; `testdata/goldens/SOURCE` then names
`HEAD`.

**Since Phase 6 Task B5** the store is the kit's: the replay loads each fixture copy into the kit's store
(`golden.LoadLegacy`, until the importer of Task B11) and serves it through today's `httpapi`. The recorder now writes
the kit's schema, which `checkVersion` refuses, so only the commit `testdata/goldens/SOURCE` names can record.

**Why `api/tools/`, not the plan's `tools/record-goldens/`.** Go lets only code under `api/` import `api/internal/...`.
`go.mod` is at `api/`, so a program at the repository root cannot build from those packages.

## What runs

1. The three fixtures (`testdata/legacy/README.md`), each from an empty `store.Open`: accounts through the store calls
   the CLI, the admin routes and the token routes make, so every token is a known test value; everything else through
   `httpapi.NewHandler` in process, so today's validation shapes every row.
2. The API goldens, each on a fresh copy of `hbt-v12-full.db`:
   - `httpapi.NewHandler` as the edge runs it (`AUTH_MODE` oidc; no Web Push, ntfy or NPI search), `PUBLIC_ORIGIN`
     `https://hbt.example.test`, the clock fixed at `T0` = `2026-12-02T18:00:00Z`;
   - the request carries the internal token and the fixture session of the golden's `as` user.
3. `pnpm build` in `ui/`, then `build/client/service-worker.js` and `build/client/manifest.webmanifest`.

## Golden format

- `ics/<case>.json` and `pdf/<case>.json`: `{fixture, as, request {method, path, body?}, response {status, headers},
  body_file}`. `headers` is every response header, names lower-cased (the recorder has no `Date`, and refuses one).
  `body_file` is the sibling file holding the body byte for byte: `<case>.ics` (CRLF line ends, as served) or
  `<case>.pdf`.
- `ui/service-worker.js` and `ui/manifest.webmanifest`: the built files, the worker normalised as below. The manifest's
  `name` and `short_name` were changed by hand after the recording (UX audit, 2026-12-23, HB-46).
- `pdf/*.pdf` were replaced by the replay's answers on 2026-12-24, when the owner chose "Vaccines", "Symptoms", "Happy baby",
  "2-month vaccines" and curved apostrophes for the app and the PDF alike; nothing else in them changed. The two
  `all_modules_*.pdf` again on 2026-12-25, for "15-month vaccines" and "18-month vaccines" (ages below two years in months)
  and for "Birth vaccines", as on the page.
- `SOURCE`: the commit, how it was recorded, and `T0`.

`.gitattributes` marks `testdata/**` `-text`, so git never converts a line end.

**ics.** One visit per kind in the full fixture, each with `?detail=full` and `?detail=generic` (what the UI sends), and
the well-child visit with no `detail` too (the API's default). The shapes: upcoming with every field, upcoming with none
(its kid-local date is a day before its UTC date, so the file name shows the kid's date), cancelled (no alarm), past
with an outcome (outcome notes never enter the file), past with no provider, and rescheduled (sequence 1) with text that
needs escaping and lines that need folding at 75 octets, a multi-byte character among them.

**pdf.** All export modules as `parent-one` (metric) and as `parent-two` (US units), 2026-09-03 to 2026-12-02; and
`visits` and `medication` as the caregiver `parent-three`, 2026-11-01 to 2026-11-30. Two recordings gave the same bytes
(the export sets its creation date from the clock and sorts its catalog), so the PDFs are compared as bytes, not as
extracted text.

## Normalisation

The recordings are deterministic but for these:
- **Ids.** Every id is a UUIDv7 whose first 48 bits are the wall clock when the fixture was written. The checked-in
  goldens hold the checked-in fixture's real ids, and the replay compares them exactly. `--self-test`, which writes the
  fixtures twice, compares `.json` and `.ics` files after numbering every UUID by first appearance (`<uuid:n>`).
- **Fixtures.** `--self-test` compares the `.db` files by `golden.LogicalSum`; see `testdata/legacy/README.md` for what
  it masks (password hashes, ntfy topics, ids) and why.
- **The service worker's build version.** SvelteKit sets `kit.version.name` to the build's `Date.now()` and names the
  worker's global after a hash of it. The golden has `globalThis.__sveltekit_{{version_hash}}={…version:`{{version}}`}`
  in their place; `ui/e2e/pwa.spec.ts` makes the same replacement, once, before comparing. Nothing else in the two files
  differed between two builds.

`--self-test` records twice into two temp dirs; every other file must be byte-identical.

## Replay

- `golden/replay_test.go` (`go test ./api/tools/...`, in CI's `api` job): `TestEveryGoldenReproduced` serves every API golden
  again and requires the `.json` and the body byte for byte; `TestLegacyFixturesMatchLogicalSums` and
  `TestLegacyFixturesCoverTheSchema` hold the fixtures.
- `ui/e2e/pwa.spec.ts` (CI's `ui` job, against the built UI the e2e stacks serve): the served `/service-worker.js` and
  `/manifest.webmanifest` must equal `testdata/goldens/ui` byte for byte after the replacement above.
