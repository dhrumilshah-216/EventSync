-- EventSync - Core Schema
-- PostgreSQL DDL for contacts & audit logs.

-- Contacts (leads) table
CREATE TABLE IF NOT EXISTS contacts (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(255)       NOT NULL,
    email         VARCHAR(255)       NOT NULL UNIQUE,
    company       VARCHAR(255),
    intent        VARCHAR(20)        DEFAULT 'medium'
                  CHECK (intent IN ('high', 'medium', 'low')),
    sync_status   VARCHAR(20)        DEFAULT 'pending'
                  CHECK (sync_status IN ('pending', 'synced', 'failed')),
    created_at    TIMESTAMPTZ        DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts (email);
CREATE INDEX IF NOT EXISTS idx_contacts_sync_status ON contacts (sync_status);

-- Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id          SERIAL PRIMARY KEY,
    action      VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50),
    entity_id   INTEGER,
    details     TEXT,
    created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs (created_at);
