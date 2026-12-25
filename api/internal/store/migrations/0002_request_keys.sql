-- The request that added an entry: its Idempotency-Key and the SHA-256 of what it sent. A repeat of it finds the entry.
-- NULL in an entry that was added without a key. A vaccination has a row for each antigen, all with the same key.

ALTER TABLE bottle_feeds ADD COLUMN request_key TEXT;
ALTER TABLE bottle_feeds ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX bottle_feeds_request ON bottle_feeds (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE diapers ADD COLUMN request_key TEXT;
ALTER TABLE diapers ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX diapers_request ON diapers (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE meals ADD COLUMN request_key TEXT;
ALTER TABLE meals ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX meals_request ON meals (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE pumping_sessions ADD COLUMN request_key TEXT;
ALTER TABLE pumping_sessions ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX pumping_sessions_request ON pumping_sessions (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE sleep_sessions ADD COLUMN request_key TEXT;
ALTER TABLE sleep_sessions ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX sleep_sessions_request ON sleep_sessions (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE tummy_sessions ADD COLUMN request_key TEXT;
ALTER TABLE tummy_sessions ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX tummy_sessions_request ON tummy_sessions (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE nursing_sessions ADD COLUMN request_key TEXT;
ALTER TABLE nursing_sessions ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX nursing_sessions_request ON nursing_sessions (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE growth_measurements ADD COLUMN request_key TEXT;
ALTER TABLE growth_measurements ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX growth_measurements_request ON growth_measurements (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE visits ADD COLUMN request_key TEXT;
ALTER TABLE visits ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX visits_request ON visits (created_by, request_key) WHERE request_key IS NOT NULL;

-- The same of each request that recorded an outcome of a visit, which may have added entries of several tables.
CREATE TABLE visit_outcome_requests (
    visit_id     TEXT NOT NULL REFERENCES visits (id) ON DELETE CASCADE,
    request_key  TEXT NOT NULL,
    request_hash BLOB NOT NULL,
    PRIMARY KEY (visit_id, request_key)
) STRICT;

ALTER TABLE symptoms ADD COLUMN request_key TEXT;
ALTER TABLE symptoms ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX symptoms_request ON symptoms (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE medications ADD COLUMN request_key TEXT;
ALTER TABLE medications ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX medications_request ON medications (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE medication_doses ADD COLUMN request_key TEXT;
ALTER TABLE medication_doses ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX medication_doses_request ON medication_doses (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE milestones_reached ADD COLUMN request_key TEXT;
ALTER TABLE milestones_reached ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX milestones_reached_request ON milestones_reached (created_by, request_key) WHERE request_key IS NOT NULL;

ALTER TABLE vaccine_doses ADD COLUMN request_key TEXT;
ALTER TABLE vaccine_doses ADD COLUMN request_hash BLOB;
CREATE UNIQUE INDEX vaccine_doses_request ON vaccine_doses (created_by, request_key, antigen) WHERE request_key IS NOT NULL;
