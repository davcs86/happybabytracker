-- Grows a copy of testdata/legacy/hbt-v12-full.db into the import smoke's source (scripts/import-smoke.sh), as
-- api/internal/legacy/memory_test.go's fillToMax grows it for TestImportOfMaxSizeFixtureUnderBudget: three synthetic kids,
-- guarded by the fixture's parent-one, each with three years of a heavy family's daily rows in the uncapped trackers and
-- the capped tables at their limits (api/internal/constants: MaxNoteLen 500, MaxGrowthPerKid 3000,
-- MaxVaccineAdministrationsPerKid 500, MaxMedicationsPerKid 50, MaxMedicationDosesPerKid 5000), every note
-- MaxNoteLen long. Synthetic only: "Load Kid <n>", and ids 00000000-0000-7000-8000-<kid><table><row>.
-- Run with the host's sqlite3 on a copy: sqlite3 <copy> <grow.sql.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TEMP TABLE load (by TEXT NOT NULL, base INTEGER NOT NULL, days INTEGER NOT NULL, note TEXT NOT NULL);
INSERT INTO load SELECT id, 1701388800, 3 * 365, replace(hex(zeroblob(250)), '0', 'n') FROM parents WHERE username = 'parent-one';
CREATE TEMP TABLE lk (k INTEGER PRIMARY KEY, id TEXT NOT NULL);
INSERT INTO lk VALUES (0, '00000000-0000-7000-8000-099000000000'), (1, '00000000-0000-7000-8000-199000000000'),
  (2, '00000000-0000-7000-8000-299000000000');
CREATE TEMP TABLE seq (i INTEGER PRIMARY KEY);
WITH RECURSIVE s(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM s WHERE i < 3 * 365 * 10 - 1) INSERT INTO seq SELECT i FROM s;
CREATE TEMP VIEW rows_of AS SELECT lk.k AS k, lk.id AS kid, seq.i AS i FROM lk, seq;

INSERT INTO kids (id, name, birth_date, sex, time_zone, created_by, updated_by, created_at, updated_at)
  SELECT lk.id, 'Load Kid ' || lk.k, '2023-12-01', 'female', 'UTC', load.by, load.by, load.base, load.base FROM lk, load;
INSERT INTO kid_access (kid_id, parent_id, role, created_at) SELECT lk.id, load.by, 'guardian', load.base FROM lk, load;

-- The uncapped trackers: <per day> rows a day for days days, at base + i * 86400 / <per day>.
INSERT INTO bottle_feeds (id, kid_id, note, created_by, updated_by, created_at, updated_at, at, has_breast_milk,
  has_formula, has_cow_milk, has_other, volume_ml, volume_floz_h, volume_typed)
  SELECT printf('00000000-0000-7000-8000-%d01%09d', k, i), kid, note, by, by, at, at, at, 0, 1, 0, 0, 120, 406, 'ml'
  FROM (SELECT r.*, load.base + r.i * 86400 / 10 AS at FROM rows_of r, load WHERE r.i < load.days * 10), load;
INSERT INTO diapers (id, kid_id, note, created_by, updated_by, created_at, updated_at, at, kind)
  SELECT printf('00000000-0000-7000-8000-%d02%09d', k, i), kid, note, by, by, at, at, at, 'both'
  FROM (SELECT r.*, load.base + r.i * 86400 / 10 AS at FROM rows_of r, load WHERE r.i < load.days * 10), load;
INSERT INTO sleep_sessions (id, kid_id, note, created_by, updated_by, created_at, updated_at, started_at, ended_at)
  SELECT printf('00000000-0000-7000-8000-%d03%09d', k, i), kid, note, by, by, at, at, at, at + 3600
  FROM (SELECT r.*, load.base + r.i * 86400 / 5 AS at FROM rows_of r, load WHERE r.i < load.days * 5), load;
INSERT INTO nursing_sessions (id, kid_id, note, created_by, updated_by, created_at, updated_at, started_at, ended_at,
  left_seconds, right_seconds)
  SELECT printf('00000000-0000-7000-8000-%d04%09d', k, i), kid, note, by, by, at, at, at, at + 900, 450, 450
  FROM (SELECT r.*, load.base + r.i * 86400 / 8 AS at FROM rows_of r, load WHERE r.i < load.days * 8), load;
INSERT INTO pumping_sessions (id, kid_id, note, created_by, updated_by, created_at, updated_at, started_at,
  duration_seconds, volume_ml, volume_floz_h, volume_typed, side)
  SELECT printf('00000000-0000-7000-8000-%d05%09d', k, i), kid, note, by, by, at, at, at, 900, 120, 406, 'ml', 'both'
  FROM (SELECT r.*, load.base + r.i * 86400 / 6 AS at FROM rows_of r, load WHERE r.i < load.days * 6), load;
INSERT INTO meals (id, kid_id, note, created_by, updated_by, created_at, updated_at, at, what, reaction)
  SELECT printf('00000000-0000-7000-8000-%d06%09d', k, i), kid, note, by, by, at, at, at, 'Load meal', NULL
  FROM (SELECT r.*, load.base + r.i * 86400 / 4 AS at FROM rows_of r, load WHERE r.i < load.days * 4), load;
INSERT INTO tummy_sessions (id, kid_id, note, created_by, updated_by, created_at, updated_at, started_at, ended_at)
  SELECT printf('00000000-0000-7000-8000-%d07%09d', k, i), kid, note, by, by, at, at, at, at + 600
  FROM (SELECT r.*, load.base + r.i * 86400 / 3 AS at FROM rows_of r, load WHERE r.i < load.days * 3), load;
INSERT INTO symptoms (id, kid_id, note, created_by, updated_by, created_at, updated_at, at, symptom)
  SELECT printf('00000000-0000-7000-8000-%d08%09d', k, i), kid, note, by, by, at, at, at, 'cough'
  FROM (SELECT r.*, load.base + r.i * 86400 AS at FROM rows_of r, load WHERE r.i < load.days), load;

-- The capped tables, at their limits.
INSERT INTO growth_measurements (id, kid_id, measured_on, weight_g, weight_oz_h, weight_typed, note, created_by,
  updated_by, created_at, updated_at)
  SELECT printf('00000000-0000-7000-8000-%d09%09d', k, i), kid, date(at, 'unixepoch'), 6400, 22575, 'kg', note, by, by,
    at, at
  FROM (SELECT r.*, load.base + r.i * 3600 AS at FROM rows_of r, load WHERE r.i < 3000), load;
INSERT INTO vaccine_doses (id, kid_id, administration, given_on, antigen, note, created_by, updated_by, created_at,
  updated_at)
  SELECT printf('00000000-0000-7000-8000-%d10%09d', k, i), kid, printf('00000000-0000-7000-8000-%d10%09d', k, i),
    date(at, 'unixepoch'), 'dtap', note, by, by, at, at
  FROM (SELECT r.*, load.base + r.i * 3600 AS at FROM rows_of r, load WHERE r.i < 500), load;
INSERT INTO medications (id, kid_id, note, created_by, updated_by, created_at, updated_at, name, dose, schedule_kind,
  start_at, active)
  SELECT printf('00000000-0000-7000-8000-%d11%09d', k, i), kid, note, by, by, base, base, 'Load medication', '1 ml', 'none',
    base, 0
  FROM rows_of, load WHERE i < 50;
INSERT INTO medication_doses (id, kid_id, note, created_by, updated_by, created_at, updated_at, medication_id, given_at,
  amount)
  SELECT printf('00000000-0000-7000-8000-%d12%09d', k, i), kid, note, by, by, at, at,
    printf('00000000-0000-7000-8000-%d11%09d', k, i % 50), at, '1 ml'
  FROM (SELECT r.*, load.base + r.i * 60 AS at FROM rows_of r, load WHERE r.i < 5000), load;
COMMIT;
PRAGMA foreign_key_check;
PRAGMA wal_checkpoint(TRUNCATE);
