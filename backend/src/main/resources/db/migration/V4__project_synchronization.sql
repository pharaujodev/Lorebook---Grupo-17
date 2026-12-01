ALTER TABLE lorebook.projects ADD COLUMN sync_revision BIGINT NOT NULL DEFAULT 1;

ALTER TABLE lorebook.chapters ADD COLUMN sync_key TEXT;
UPDATE lorebook.chapters SET sync_key = id::text;
ALTER TABLE lorebook.chapters ALTER COLUMN sync_key SET NOT NULL;
ALTER TABLE lorebook.chapters ALTER COLUMN sync_key SET DEFAULT gen_random_uuid()::text;
ALTER TABLE lorebook.chapters ADD CONSTRAINT chapter_sync_key UNIQUE (project_id, sync_key);
ALTER TABLE lorebook.chapters DROP CONSTRAINT chapters_project_id_number_key;
ALTER TABLE lorebook.chapters ADD CONSTRAINT chapters_project_id_number_key
    UNIQUE (project_id, number) DEFERRABLE INITIALLY IMMEDIATE;

CREATE TABLE lorebook.sync_tombstones (
    project_id UUID PRIMARY KEY,
    owner_id UUID NOT NULL,
    revision BIGINT NOT NULL
);

CREATE TABLE lorebook.sync_receipts (
    owner_id UUID NOT NULL,
    operation_id UUID NOT NULL,
    project_id UUID NOT NULL,
    revision BIGINT NOT NULL,
    deleted BOOLEAN NOT NULL,
    conflict BOOLEAN NOT NULL,
    copy_id UUID,
    copy_revision BIGINT,
    PRIMARY KEY (owner_id, operation_id)
);

REVOKE ALL ON TABLE lorebook.sync_tombstones, lorebook.sync_receipts FROM PUBLIC;

CREATE FUNCTION lorebook.advance_project_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.sync_revision := OLD.sync_revision + 1;
    RETURN NEW;
END;
$$;

CREATE TRIGGER project_revision BEFORE UPDATE ON lorebook.projects
    FOR EACH ROW EXECUTE FUNCTION lorebook.advance_project_revision();

CREATE FUNCTION lorebook.remember_deleted_project() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO lorebook.sync_tombstones (project_id, owner_id, revision)
        VALUES (OLD.id, OLD.owner_user_id, OLD.sync_revision + 1);
    RETURN OLD;
END;
$$;

CREATE TRIGGER project_tombstone AFTER DELETE ON lorebook.projects
    FOR EACH ROW EXECUTE FUNCTION lorebook.remember_deleted_project();
