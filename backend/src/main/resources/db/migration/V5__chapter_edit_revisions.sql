ALTER TABLE lorebook.chapters ADD COLUMN edit_revision BIGINT NOT NULL DEFAULT 1;

CREATE TABLE lorebook.chapter_save_receipts (
    project_id UUID NOT NULL REFERENCES lorebook.projects(id) ON DELETE CASCADE,
    operation_id UUID NOT NULL,
    chapter_id UUID NOT NULL,
    saved_id UUID NOT NULL,
    PRIMARY KEY (project_id, operation_id)
);

REVOKE ALL ON TABLE lorebook.chapter_save_receipts FROM PUBLIC;

CREATE FUNCTION lorebook.advance_chapter_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.title, NEW.status, NEW.content) IS DISTINCT FROM (OLD.title, OLD.status, OLD.content) THEN
        NEW.edit_revision := OLD.edit_revision + 1;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER chapter_revision BEFORE UPDATE ON lorebook.chapters
    FOR EACH ROW EXECUTE FUNCTION lorebook.advance_chapter_revision();
