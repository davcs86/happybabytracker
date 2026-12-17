-- happybabytracker's tables, from the legacy schema version 12 (store/legacy) with each parents (id) reference made
-- users (id); profiles holds what parents held beyond the kit's users columns. Accounts, sessions and grants are the kit's.
CREATE TABLE profiles (
    user_id      TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    unit_weight  TEXT NOT NULL DEFAULT 'kg'   CHECK (unit_weight IN ('kg', 'lb')),
    unit_length  TEXT NOT NULL DEFAULT 'cm'   CHECK (unit_length IN ('cm', 'in')),
    unit_volume  TEXT NOT NULL DEFAULT 'ml'   CHECK (unit_volume IN ('ml', 'floz')),
    unit_temp    TEXT NOT NULL DEFAULT 'c'    CHECK (unit_temp IN ('c', 'f')),
    updated_at   INTEGER NOT NULL
) STRICT;

CREATE TABLE one_time_tokens (
    token_hash BLOB PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('invite', 'reset')),
    parent_id  TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    used_at    INTEGER
) STRICT;

CREATE TABLE kids (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    birth_date      TEXT NOT NULL,
    sex             TEXT NOT NULL CHECK (sex IN ('female', 'male')),
    gestation_weeks INTEGER,
    gestation_days  INTEGER,
    time_zone       TEXT NOT NULL,
    created_by      TEXT NOT NULL REFERENCES users (id),
    updated_by      TEXT NOT NULL REFERENCES users (id),
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL,
    growth_source   TEXT NOT NULL DEFAULT 'who' CHECK (growth_source IN ('who', 'cdc')),
    vaccine_schema  TEXT,
    reminder_overdue_minutes INTEGER NOT NULL DEFAULT 60 CHECK (reminder_overdue_minutes BETWEEN 5 AND 1440),
    tummy_goal_minutes       INTEGER NOT NULL DEFAULT 30
        CHECK (tummy_goal_minutes BETWEEN 5 AND 120 AND tummy_goal_minutes % 5 = 0)
) STRICT;

CREATE TABLE bottle_feeds (
    id              TEXT PRIMARY KEY,
    kid_id          TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note            TEXT,
    created_by      TEXT NOT NULL REFERENCES users (id),
    updated_by      TEXT NOT NULL REFERENCES users (id),
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL,
    at              INTEGER NOT NULL,
    has_breast_milk INTEGER NOT NULL CHECK (has_breast_milk IN (0, 1)),
    has_formula     INTEGER NOT NULL CHECK (has_formula IN (0, 1)),
    has_cow_milk    INTEGER NOT NULL CHECK (has_cow_milk IN (0, 1)),
    has_other       INTEGER NOT NULL CHECK (has_other IN (0, 1)),
    volume_ml       INTEGER NOT NULL,
    volume_floz_h   INTEGER NOT NULL,
    volume_typed    TEXT NOT NULL CHECK (volume_typed IN ('ml', 'floz')),
    CHECK (has_breast_milk + has_formula + has_cow_milk + has_other >= 1)
) STRICT;
CREATE INDEX bottle_feeds_kid_at ON bottle_feeds (kid_id, at);

CREATE TABLE diapers (
    id         TEXT PRIMARY KEY,
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note       TEXT,
    created_by TEXT NOT NULL REFERENCES users (id),
    updated_by TEXT NOT NULL REFERENCES users (id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    at         INTEGER NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('wet', 'dirty', 'both', 'dry'))
) STRICT;
CREATE INDEX diapers_kid_at ON diapers (kid_id, at);

CREATE TABLE meals (
    id         TEXT PRIMARY KEY,
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note       TEXT,
    created_by TEXT NOT NULL REFERENCES users (id),
    updated_by TEXT NOT NULL REFERENCES users (id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    at         INTEGER NOT NULL,
    what       TEXT NOT NULL,
    reaction   TEXT
) STRICT;
CREATE INDEX meals_kid_at ON meals (kid_id, at);

CREATE TABLE pumping_sessions (
    id               TEXT PRIMARY KEY,
    kid_id           TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note             TEXT,
    created_by       TEXT NOT NULL REFERENCES users (id),
    updated_by       TEXT NOT NULL REFERENCES users (id),
    created_at       INTEGER NOT NULL,
    updated_at       INTEGER NOT NULL,
    started_at       INTEGER NOT NULL,
    duration_seconds INTEGER NOT NULL,
    volume_ml        INTEGER NOT NULL,
    volume_floz_h    INTEGER NOT NULL,
    volume_typed     TEXT NOT NULL CHECK (volume_typed IN ('ml', 'floz')),
    side             TEXT NOT NULL CHECK (side IN ('left', 'right', 'both'))
) STRICT;
CREATE INDEX pumping_sessions_kid_started ON pumping_sessions (kid_id, started_at);

CREATE TABLE sleep_sessions (
    id         TEXT PRIMARY KEY,
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note       TEXT,
    created_by TEXT NOT NULL REFERENCES users (id),
    updated_by TEXT NOT NULL REFERENCES users (id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at   INTEGER,
    CHECK (ended_at IS NULL OR ended_at >= started_at)
) STRICT;
CREATE INDEX sleep_sessions_kid_started ON sleep_sessions (kid_id, started_at);
CREATE UNIQUE INDEX sleep_one_running ON sleep_sessions (kid_id) WHERE ended_at IS NULL;

CREATE TABLE growth_measurements (
    id           TEXT PRIMARY KEY,
    kid_id       TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    measured_on  TEXT NOT NULL,
    weight_g     INTEGER,
    weight_oz_h  INTEGER,
    weight_typed TEXT CHECK (weight_typed IN ('kg', 'lb')),
    length_mm    INTEGER,
    length_in_h  INTEGER,
    length_typed TEXT CHECK (length_typed IN ('cm', 'in')),
    head_mm      INTEGER,
    head_in_h    INTEGER,
    head_typed   TEXT CHECK (head_typed IN ('cm', 'in')),
    note         TEXT,
    created_by   TEXT NOT NULL REFERENCES users (id),
    updated_by   TEXT NOT NULL REFERENCES users (id),
    created_at   INTEGER NOT NULL,
    updated_at   INTEGER NOT NULL,
    visit_id     TEXT REFERENCES visits (id) ON DELETE SET NULL,
    CHECK (weight_g IS NOT NULL OR length_mm IS NOT NULL OR head_mm IS NOT NULL),
    CHECK ((weight_g IS NULL) = (weight_oz_h IS NULL) AND (weight_g IS NULL) = (weight_typed IS NULL)),
    CHECK ((length_mm IS NULL) = (length_in_h IS NULL) AND (length_mm IS NULL) = (length_typed IS NULL)),
    CHECK ((head_mm IS NULL) = (head_in_h IS NULL) AND (head_mm IS NULL) = (head_typed IS NULL))
) STRICT;
CREATE INDEX growth_measurements_kid_date ON growth_measurements (kid_id, measured_on, id);

CREATE TABLE vaccine_doses (
    id             TEXT PRIMARY KEY,
    kid_id         TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    administration TEXT NOT NULL,
    given_on       TEXT NOT NULL CHECK (given_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(given_on) = given_on),
    antigen        TEXT NOT NULL,
    lot            TEXT CHECK (lot <> ''),
    product        TEXT CHECK (product <> ''),
    note           TEXT CHECK (note <> ''),
    created_by     TEXT NOT NULL REFERENCES users (id),
    updated_by     TEXT NOT NULL REFERENCES users (id),
    created_at     INTEGER NOT NULL,
    updated_at     INTEGER NOT NULL,
    visit_id       TEXT REFERENCES visits (id) ON DELETE SET NULL,
    UNIQUE (administration, antigen)
) STRICT;
CREATE INDEX vaccine_doses_kid_date ON vaccine_doses (kid_id, given_on);
CREATE INDEX vaccine_doses_kid_administration ON vaccine_doses (kid_id, administration);

CREATE TABLE vaccine_dismissals (
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    schema     TEXT NOT NULL,
    line       TEXT NOT NULL,
    reason     TEXT NOT NULL CHECK (reason IN ('not_needed', 'given_unknown')),
    created_by TEXT NOT NULL REFERENCES users (id),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (kid_id, schema, line)
) STRICT;

CREATE TABLE bottle_feed_sources (
    bottle_id     TEXT NOT NULL REFERENCES bottle_feeds (id) ON DELETE CASCADE,
    source        TEXT NOT NULL CHECK (source IN ('breast_milk', 'formula', 'cow_milk', 'other')),
    volume_ml     INTEGER NOT NULL,
    volume_floz_h INTEGER NOT NULL,
    volume_typed  TEXT NOT NULL CHECK (volume_typed IN ('ml', 'floz')),
    PRIMARY KEY (bottle_id, source)
) STRICT;

CREATE TABLE pumping_session_sides (
    session_id    TEXT NOT NULL REFERENCES pumping_sessions (id) ON DELETE CASCADE,
    side          TEXT NOT NULL CHECK (side IN ('left', 'right')),
    volume_ml     INTEGER NOT NULL,
    volume_floz_h INTEGER NOT NULL,
    volume_typed  TEXT NOT NULL CHECK (volume_typed IN ('ml', 'floz')),
    PRIMARY KEY (session_id, side)
) STRICT;

CREATE TABLE nursing_sessions (
    id                  TEXT PRIMARY KEY,
    kid_id              TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note                TEXT,
    created_by          TEXT NOT NULL REFERENCES users (id),
    updated_by          TEXT NOT NULL REFERENCES users (id),
    created_at          INTEGER NOT NULL,
    updated_at          INTEGER NOT NULL,
    started_at          INTEGER NOT NULL,
    ended_at            INTEGER,
    left_seconds        INTEGER NOT NULL DEFAULT 0 CHECK (left_seconds >= 0),
    right_seconds       INTEGER NOT NULL DEFAULT 0 CHECK (right_seconds >= 0),
    side                TEXT CHECK (side IN ('left', 'right')),
    side_since          INTEGER,
    weight_before_g     INTEGER,
    weight_before_oz_h  INTEGER,
    weight_before_typed TEXT CHECK (weight_before_typed IN ('kg', 'lb')),
    weight_after_g      INTEGER,
    weight_after_oz_h   INTEGER,
    weight_after_typed  TEXT CHECK (weight_after_typed IN ('kg', 'lb')),
    CHECK (ended_at IS NULL OR ended_at >= started_at),
    CHECK ((weight_before_g IS NULL) = (weight_before_oz_h IS NULL) AND (weight_before_g IS NULL) = (weight_before_typed IS NULL)),
    CHECK ((weight_after_g IS NULL) = (weight_after_oz_h IS NULL) AND (weight_after_g IS NULL) = (weight_after_typed IS NULL))
) STRICT;
CREATE INDEX nursing_sessions_kid_started ON nursing_sessions (kid_id, started_at);
CREATE UNIQUE INDEX nursing_one_running ON nursing_sessions (kid_id) WHERE ended_at IS NULL;

CREATE TABLE symptoms (
    id         TEXT PRIMARY KEY,
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note       TEXT,
    created_by TEXT NOT NULL REFERENCES users (id),
    updated_by TEXT NOT NULL REFERENCES users (id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    at         INTEGER NOT NULL,
    symptom    TEXT NOT NULL CHECK (symptom IN ('congestion', 'cough', 'fever', 'vomiting', 'diarrhea', 'constipation',
        'rash', 'ear_pain', 'sore_throat', 'poor_appetite', 'unusually_sleepy', 'other')),
    severity   TEXT CHECK (severity IN ('mild', 'moderate', 'severe')),
    other_text TEXT,
    temp_c_h   INTEGER,
    temp_f_h   INTEGER,
    temp_typed TEXT CHECK (temp_typed IN ('c', 'f')),
    method     TEXT CHECK (method IN ('oral', 'rectal', 'axillary', 'ear', 'forehead', 'other')),
    CHECK ((temp_c_h IS NULL) = (temp_f_h IS NULL) AND (temp_c_h IS NULL) = (temp_typed IS NULL)),
    CHECK ((symptom = 'fever') = (temp_c_h IS NOT NULL AND method IS NOT NULL)),
    CHECK ((temp_c_h IS NULL) = (method IS NULL)),
    CHECK ((symptom = 'other') = (other_text IS NOT NULL))
) STRICT;
CREATE INDEX symptoms_kid_at ON symptoms (kid_id, at);

CREATE TABLE medications (
    id             TEXT PRIMARY KEY,
    kid_id         TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note           TEXT,
    created_by     TEXT NOT NULL REFERENCES users (id),
    updated_by     TEXT NOT NULL REFERENCES users (id),
    created_at     INTEGER NOT NULL,
    updated_at     INTEGER NOT NULL,
    name           TEXT NOT NULL,
    dose           TEXT NOT NULL,
    schedule_kind  TEXT NOT NULL CHECK (schedule_kind IN ('none', 'times', 'every')),
    schedule_times TEXT,
    every_hours    INTEGER CHECK (every_hours BETWEEN 1 AND 168),
    start_at       INTEGER NOT NULL,
    end_on         TEXT,
    active         INTEGER NOT NULL CHECK (active IN (0, 1)),
    visit_id       TEXT REFERENCES visits (id) ON DELETE SET NULL,
    CHECK ((schedule_kind = 'times') = (schedule_times IS NOT NULL)),
    CHECK ((schedule_kind = 'every') = (every_hours IS NOT NULL))
) STRICT;
CREATE INDEX medications_kid_start ON medications (kid_id, start_at);

CREATE TABLE medication_doses (
    id            TEXT PRIMARY KEY,
    kid_id        TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note          TEXT,
    created_by    TEXT NOT NULL REFERENCES users (id),
    updated_by    TEXT NOT NULL REFERENCES users (id),
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL,
    medication_id TEXT NOT NULL REFERENCES medications (id) ON DELETE CASCADE,
    given_at      INTEGER NOT NULL,
    amount        TEXT
) STRICT;
CREATE INDEX medication_doses_kid_given ON medication_doses (kid_id, given_at);
CREATE INDEX medication_doses_medication_given ON medication_doses (medication_id, given_at);

CREATE TABLE reminders (
    id            TEXT PRIMARY KEY,
    kid_id        TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    medication_id TEXT NOT NULL REFERENCES medications (id) ON DELETE CASCADE,
    due_at        INTEGER NOT NULL,
    state         TEXT NOT NULL CHECK (state IN ('pending', 'done', 'expired', 'cancelled')),
    created_at    INTEGER NOT NULL,
    UNIQUE (medication_id, due_at)
) STRICT;
CREATE INDEX reminders_state_due ON reminders (state, due_at);

CREATE TABLE reminder_deliveries (
    id              TEXT PRIMARY KEY,
    reminder_id     TEXT NOT NULL REFERENCES reminders (id) ON DELETE CASCADE,
    channel         TEXT NOT NULL CHECK (channel IN ('push', 'ntfy')),
    target_id       TEXT NOT NULL,
    parent_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    state           TEXT NOT NULL CHECK (state IN ('pending', 'sending', 'sent', 'gone', 'failed', 'expired', 'unconfirmed', 'cancelled')),
    attempts        INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL,
    settled_at      INTEGER,
    UNIQUE (reminder_id, channel, target_id)
) STRICT;
CREATE INDEX reminder_deliveries_state_settled ON reminder_deliveries (state, settled_at);

CREATE TABLE push_subscriptions (
    id         TEXT PRIMARY KEY,
    parent_id  TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    endpoint   TEXT NOT NULL UNIQUE,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    label      TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE push_kid_optins (
    subscription_id TEXT NOT NULL REFERENCES push_subscriptions (id) ON DELETE CASCADE,
    kid_id          TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    PRIMARY KEY (subscription_id, kid_id)
) STRICT;

CREATE TABLE ntfy_topics (
    parent_id  TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    topic      TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE ntfy_kid_optins (
    parent_id TEXT NOT NULL REFERENCES ntfy_topics (parent_id) ON DELETE CASCADE,
    kid_id    TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    PRIMARY KEY (parent_id, kid_id)
) STRICT;

CREATE TABLE milestones_reached (
    id           TEXT PRIMARY KEY,
    kid_id       TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    catalog_item TEXT CHECK (catalog_item <> ''),
    custom_text  TEXT CHECK (custom_text <> ''),
    reached_on   TEXT NOT NULL CHECK (reached_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(reached_on) = reached_on),
    note         TEXT CHECK (note <> ''),
    created_by   TEXT NOT NULL REFERENCES users (id),
    updated_by   TEXT NOT NULL REFERENCES users (id),
    created_at   INTEGER NOT NULL,
    updated_at   INTEGER NOT NULL,
    CHECK ((catalog_item IS NULL) <> (custom_text IS NULL))
) STRICT;
CREATE UNIQUE INDEX milestones_reached_kid_item ON milestones_reached (kid_id, catalog_item) WHERE catalog_item IS NOT NULL;
CREATE INDEX milestones_reached_kid_date ON milestones_reached (kid_id, reached_on, id);

CREATE TABLE visits (
    id            TEXT PRIMARY KEY,
    kid_id        TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note          TEXT CHECK (note <> ''),
    created_by    TEXT NOT NULL REFERENCES users (id),
    updated_by    TEXT NOT NULL REFERENCES users (id),
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL,
    starts_at     INTEGER NOT NULL,
    duration_min  INTEGER NOT NULL DEFAULT 30 CHECK (duration_min BETWEEN 5 AND 720),
    kind          TEXT NOT NULL CHECK (kind IN ('well_child', 'sick', 'specialist', 'dental', 'emergency', 'other')),
    provider      TEXT CHECK (provider <> ''),
    location      TEXT CHECK (location <> ''),
    outcome_notes TEXT CHECK (outcome_notes <> ''),
    cancelled_at  INTEGER,
    revision      INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
    provider_npi  TEXT CHECK (provider_npi IS NULL OR
        (provider IS NOT NULL AND length(provider_npi) = 10 AND provider_npi NOT GLOB '*[^0-9]*'))
) STRICT;
CREATE INDEX visits_kid_starts ON visits (kid_id, starts_at, id);
CREATE INDEX growth_measurements_visit ON growth_measurements (visit_id) WHERE visit_id IS NOT NULL;
CREATE INDEX vaccine_doses_visit ON vaccine_doses (visit_id) WHERE visit_id IS NOT NULL;
CREATE INDEX medications_visit ON medications (visit_id) WHERE visit_id IS NOT NULL;

CREATE TABLE tummy_sessions (
    id         TEXT PRIMARY KEY,
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note       TEXT,
    created_by TEXT NOT NULL REFERENCES users (id),
    updated_by TEXT NOT NULL REFERENCES users (id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at   INTEGER,
    CHECK (ended_at IS NULL OR ended_at >= started_at)
) STRICT;
CREATE INDEX tummy_sessions_kid_started ON tummy_sessions (kid_id, started_at);
CREATE UNIQUE INDEX tummy_one_running ON tummy_sessions (kid_id) WHERE ended_at IS NULL;

CREATE TABLE kid_modules (
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    module     TEXT NOT NULL CHECK (module IN (
        'bottles', 'nursing', 'pumping', 'diapers', 'sleep', 'tummy', 'feeding',
        'milestones', 'growth', 'vaccination', 'sickness', 'medication', 'visits')),
    enabled    INTEGER NOT NULL CHECK (enabled IN (0, 1)),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (kid_id, module)
) STRICT;
