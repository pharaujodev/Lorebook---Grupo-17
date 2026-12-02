CREATE TABLE lorebook.chapters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES lorebook.projects(id) ON DELETE CASCADE,
    number INTEGER NOT NULL CHECK (number > 0),
    title VARCHAR(80) NOT NULL CHECK (length(btrim(title)) > 0),
    status TEXT NOT NULL DEFAULT 'Rascunho' CHECK (status IN ('Rascunho', 'Revisão', 'Concluído')),
    words INTEGER NOT NULL DEFAULT 0 CHECK (words >= 0),
    content TEXT NOT NULL DEFAULT '',
    UNIQUE (project_id, number)
);

REVOKE ALL ON TABLE lorebook.chapters FROM PUBLIC;
