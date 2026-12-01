ALTER TABLE lorebook.projects
    ADD COLUMN planning JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD CONSTRAINT project_planning_is_array CHECK (jsonb_typeof(planning) = 'array');
