# Legacy fixtures

These SQLite databases were written by happybabytracker's own code at the commit named in `../goldens/SOURCE`: the
store (`api/internal/store`: `Open`, its 12 migrations) for accounts, and the API in process
(`httpapi.NewHandler`) for everything else. Each one is `schema_version` 12. The kit importer (Phase 6 Task B11) reads
them as it will read the edge's legacy volume. They hold no real data: every name is `Fixture …` or `parent-…`, every
address is under `example.test` or `legacy.example`, and every password, token and key is a test value.

## Regenerate

They cannot be regenerated from this tree. The writer was `api/tools/record-goldens` (`legacy.go`, `fixtures.go`) at the
commit `../goldens/SOURCE` names, run as `go run ./tools/record-goldens` (and `--self-test`) from `api/`; Phase 6 Task
B10 removed it with the legacy REST API it wrote through. Record from that commit if they must change.
Each file starts from an empty store with a fake
clock at `2026-12-01T09:00:00Z`, moved a minute per write, and ends before the goldens' `T0`. Closing the store
checkpoints the WAL into the file, and no `-wal` or `-shm` is kept. Regenerating changes every id, so the ids below,
the goldens and `logical.sha256` are rewritten together; update the tables here from the new files.

**Bytes vs content.** The files are not byte-reproducible:
- ids are UUIDv7 (`model.NewID`), whose first 48 bits are the wall clock when the fixture was written;
- argon2id salts are random;
- the store draws ntfy topics from `crypto/rand`.

Content is what is pinned. `logical.sha256` lists each file's `golden.LogicalSum`, the SHA-256 of a canonical dump:
- `sqlite_master` (type, name, table, SQL);
- every table's rows in rowid order, each value with its type;
- `identities.secret_hash` and `admin_identities.secret_hash` replaced by `<argon2id>` once each verifies the fixture
  password;
- `ntfy_topics.topic` replaced by `<ntfy-topic>` once it is checked to be `hbt-` and 22 base62 characters;
- then every UUID replaced by `<uuid:n>`, numbered by first appearance.

`TestLegacyFixturesMatchLogicalSums` and `TestLegacyFixturesCoverTheSchema` (`api/tools/record-goldens/golden`) hold the
files to it. The ids themselves are pinned by the goldens, whose paths, `UID`s and `URL`s carry the full fixture's
kid and visit ids.

| File | Logical SHA-256 |
|---|---|
| `hbt-v12-empty.db` | `db2c29b1e620e9e91b26ddd30fd4d6dab31c9d44d36a1665a1f5bb63a1ab4763` |
| `hbt-v12-full.db` | `5886af3609bd7bf0ccda0aebd4c4d58cd11b2dbcae8da7919ab13dfbce77e212` |
| `hbt-v12-accounts.db` | `8dfe190a083928abcabce03edd92e130e712d18f9736a31a6a07a992ea792ccc` |

The files are in WAL mode (header bytes 18–19 are 2), as the edge's volume is, with `auto_vacuum` INCREMENTAL. Opening
one in place writes `-wal` and `-shm` beside it, so tests should open a copy, or open it read-only with `immutable=1`.

## Test values

- Password of every local identity: `legacy-fixture-password-not-a-secret` (argon2id, `auth.HashPassword`; the admin's
  `auth.HashAdminPassword`).
- SSO identities: issuer `https://auth.legacy.example`, subject `sub-<username>`.
- Session token of `<username>`: `legacy-fixture-session-<username>`; invite and reset tokens:
  `legacy-fixture-invite-<username>` and `legacy-fixture-reset-<username>`. Each is stored as `auth.HashToken` (SHA-256),
  as today's tokens are. They are not 43 base64url characters like the tokens today's API issues.
- Sessions, tokens and reminders are dated on the fixture clock, so by now every one has expired.

## `hbt-v12-empty.db`

The schema and `meta.schema_version` = 12, with no other rows.

## `hbt-v12-full.db`

Every one of the 33 tables holds a row: `admin_identities` 2, `admins` 1, `bottle_feed_sources` 2, `bottle_feeds` 4,
`diapers` 5, `growth_measurements` 3, `identities` 4, `kid_access` 4, `kid_modules` 3, `kids` 2, `meals` 2,
`medication_doses` 3, `medications` 4, `meta` 1, `milestones_reached` 2, `ntfy_kid_optins` 1, `ntfy_topics` 1,
`nursing_sessions` 2, `one_time_tokens` 5, `parents` 4, `pumping_session_sides` 2, `pumping_sessions` 2,
`push_kid_optins` 1, `push_subscriptions` 1, `reminder_deliveries` 2, `reminders` 1, `sessions` 4, `sleep_sessions` 3,
`symptoms` 3, `tummy_sessions` 1, `vaccine_dismissals` 1, `vaccine_doses` 8, `visits` 6.

Accounts:
- `admin`: local password and an SSO identity; one admin session.
- `parent-one`: guardian; local password and SSO; metric units; a session; a Web Push device and an ntfy topic, both
  opted in for the kid.
- `parent-two`: guardian; local password; US units; a session; a pending reset token.
- `parent-three`: caregiver; SSO only (invite redeemed through SSO, which signed them in).
- `parent-four`: invited, never redeemed.

`Fixture Kid` (born 2026-02-10, `America/Los_Angeles`, schedule `us`) has each tracker's shapes:
- bottles: simple (ml, fl oz), advanced with two sources, and `other`;
- nursing: finished with both sides and weights, and one running, switched to the right side;
- pumping: simple, and advanced with two sides;
- diapers: every kind;
- sleep: two finished and one running;
- tummy time: one finished; its module also has an override row;
- meals, milestones (a catalog item and a custom one), growth (metric, US, and one from a visit outcome);
- vaccination: one antigen with a lot, a combination product, one from a visit outcome, and the line `rsv-1` dismissed;
- symptoms: cough, fever with a temperature, other;
- medication: a times course with an end, an every-6-hours course later stopped, a course with no schedule, one from a
  visit outcome; three doses;
- one reminder, opened on both channels: the Web Push delivery sent, the ntfy delivery waiting to retry.

Its six visits are one per kind, so the kind names each in the `.ics` goldens:

| Kind | Shape |
|---|---|
| `sick` | past, with an outcome (notes, growth, vaccination, medication); revision 1 |
| `emergency` | past, no provider |
| `well_child` | upcoming, provider, location and reason |
| `other` | upcoming, nothing optional; its kid-local date is a day before its UTC date |
| `dental` | upcoming, cancelled |
| `specialist` | upcoming, rescheduled (revision 1); text that needs escaping and lines that need folding |

`Fixture Kid Two` (parent-two's only) has `milestones` switched off, `bottles` switched on, and one diaper.

## `hbt-v12-accounts.db`

Every account shape the import carries. Each user's "kit name" is what `importer.RenameUsername` gives
(homelab-tenant-kit `go/importer/rename.go` at `v1.3.5`, decision 21): names the kit's pattern accepts are kept first,
then the others are renamed in rowid order, admins before parents (no result here depends on that order). This was
checked by running the kit's function on these ids.

| Username | Id | Disabled | Identities | Session | Grants | Tokens | Kit name |
|---|---|---|---|---|---|---|---|
| `admin` (admin) | `01a27b1d-b4cc-71d8-bdbd-9b309b564a52` | — | local, SSO | yes | none | — | `admin` |
| `parent-linked` | `01a27b1d-b4cf-70d3-98bf-96d65bbbfba5` | no | local, SSO | yes | Kid A guardian | invite used | `parent-linked` |
| `parent-local` | `01a27b1d-b4ee-7278-8baf-2ec7aa426dcb` | no | local | yes | Kid A guardian | invite used | `parent-local` |
| `parent-sso` | `01a27b1d-b50e-7bf4-9d35-6e3395b9d9e2` | no | SSO | yes | Kid B guardian | invite used | `parent-sso` |
| `parent-caregiver` | `01a27b1d-b512-76bc-9523-b13443bf11b6` | no | local | no | Kid A caregiver | invite used, reset pending | `parent-caregiver` |
| `parent-invited` | `01a27b1d-b535-76ab-90c6-2cbcd53d0671` | no | none | no | Kid B guardian | invite pending | `parent-invited` |
| `parent-disabled-sso` | `01a27b1d-b536-7644-88c7-bd23c8fa9c95` | yes | SSO | no | Kid A caregiver | invite used | `parent-disabled-sso` |
| `parent-disabled-local` | `01a27b1d-b538-70bf-af9c-a91ebb949af2` | yes | local | no | Kid B guardian | invite used | `parent-disabled-local` |
| `_parent-local` | `01a27b1d-b556-75b5-8bd3-d4d3f8d5167d` | no | local | no | none | invite used | `parent-local-01a27b` (strip, then collides with `parent-local`) |
| `.dotted` | `01a27b1d-b576-7ce7-b23b-59baea54ca84` | no | SSO | yes | none | invite used | `dotted` (strip) |
| `-admin` | `01a27b1d-b578-7aa4-b111-3d1e77068a5c` | no | none | no | none | invite pending | `admin-01a27b` (strip, then collides with the admin) |

So `Fixture Kid A` has two guardians, a caregiver-only parent and a disabled caregiver; `Fixture Kid B` has an
SSO-only guardian, a guardian who never redeemed an invite, and a disabled guardian. Disabling ended the disabled
parents' sessions, as it does today.

No user here is one the rule cannot resolve, such as `___`, which today's pattern accepts and the strip empties. Such a
user would make the import refuse this whole fixture, so a separate fixture should cover it if Task B11 wants that
case. Note that the rule's suffix is the first 6, then 8, characters of the id, and these ids are UUIDv7: those
characters are the top of a millisecond timestamp, shared by every id written within about 4.7 hours (6) or 65 seconds
(8). Two users whose stripped names collide with each other and with a kept name, created that close together, cannot
be resolved by the rule.
