CREATE TABLE tummy_sessions (
    id         TEXT PRIMARY KEY,
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    note       TEXT,
    created_by TEXT NOT NULL REFERENCES parents (id),
    updated_by TEXT NOT NULL REFERENCES parents (id),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at   INTEGER,
    CHECK (ended_at IS NULL OR ended_at >= started_at)
) STRICT;

CREATE INDEX tummy_sessions_kid_started ON tummy_sessions (kid_id, started_at);
CREATE UNIQUE INDEX tummy_one_running ON tummy_sessions (kid_id) WHERE ended_at IS NULL;

ALTER TABLE kids ADD COLUMN tummy_goal_minutes INTEGER NOT NULL DEFAULT 30
    CHECK (tummy_goal_minutes BETWEEN 5 AND 120 AND tummy_goal_minutes % 5 = 0);

CREATE TABLE kid_modules_new (
    kid_id     TEXT NOT NULL REFERENCES kids (id) ON DELETE CASCADE,
    module     TEXT NOT NULL CHECK (module IN (
        'bottles', 'nursing', 'pumping', 'diapers', 'sleep', 'tummy', 'feeding',
        'milestones', 'growth', 'vaccination', 'sickness', 'medication', 'visits')),
    enabled    INTEGER NOT NULL CHECK (enabled IN (0, 1)),
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (kid_id, module)
) STRICT;
INSERT INTO kid_modules_new (kid_id, module, enabled, updated_at)
SELECT kid_id, module, enabled, updated_at FROM kid_modules;
DROP TABLE kid_modules;
ALTER TABLE kid_modules_new RENAME TO kid_modules;
