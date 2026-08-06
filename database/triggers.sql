-- EventSync - Database Triggers
-- Automated maintenance: sync status transitions and audit logging.

-- Auto-set created_at on insert if not provided
CREATE OR REPLACE FUNCTION set_created_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.created_at := COALESCE(NEW.created_at, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_contacts_created_at ON contacts;
CREATE TRIGGER trg_contacts_created_at
    BEFORE INSERT ON contacts
    FOR EACH ROW
    EXECUTE FUNCTION set_created_at();

-- Audit trigger: log every contacts insert
CREATE OR REPLACE FUNCTION log_contact_insert()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO audit_logs (action, entity_type, entity_id, details)
    VALUES ('created', 'contact', NEW.id, json_build_object('name', NEW.name, 'email', NEW.email));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_contacts_audit ON contacts;
CREATE TRIGGER trg_contacts_audit
    AFTER INSERT ON contacts
    FOR EACH ROW
    EXECUTE FUNCTION log_contact_insert();
