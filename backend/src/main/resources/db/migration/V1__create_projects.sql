REVOKE ALL ON SCHEMA lorebook FROM PUBLIC;

CREATE TABLE lorebook.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL,
    title VARCHAR(80) NOT NULL CHECK (length(btrim(title)) > 0),
    genre VARCHAR(40) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE lorebook.projects FROM PUBLIC;

CREATE INDEX projects_owner_updated_idx
    ON lorebook.projects (owner_user_id, updated_at DESC, id);
