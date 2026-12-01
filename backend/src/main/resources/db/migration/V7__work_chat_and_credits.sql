CREATE TABLE lorebook.ai_chat_settings (
    singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    changed_by UUID REFERENCES lorebook.accounts(user_id),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO lorebook.ai_chat_settings (singleton) VALUES (TRUE);

CREATE TABLE lorebook.ai_credit_grants (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES lorebook.accounts(user_id),
    granted_by UUID NOT NULL REFERENCES lorebook.accounts(user_id),
    credits INT NOT NULL CHECK (credits BETWEEN 1 AND 1000),
    reason VARCHAR(240) NOT NULL CHECK (length(btrim(reason)) > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_grants_user_idx ON lorebook.ai_credit_grants (user_id, created_at DESC);

CREATE TABLE lorebook.ai_chat_requests (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES lorebook.accounts(user_id),
    project_id UUID NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('RESERVED', 'CHARGED', 'REFUNDED')),
    model TEXT NOT NULL,
    credits INT NOT NULL CHECK (credits > 0),
    input_tokens INT CHECK (input_tokens >= 0),
    output_tokens INT CHECK (output_tokens >= 0),
    failure TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);
CREATE INDEX ai_requests_user_idx ON lorebook.ai_chat_requests (user_id, created_at DESC);
CREATE INDEX ai_requests_created_idx ON lorebook.ai_chat_requests (created_at);

CREATE TABLE lorebook.ai_chat_turns (
    request_id UUID PRIMARY KEY REFERENCES lorebook.ai_chat_requests(id),
    project_id UUID NOT NULL REFERENCES lorebook.projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES lorebook.accounts(user_id),
    question TEXT NOT NULL,
    reply TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_turns_project_idx ON lorebook.ai_chat_turns (project_id, user_id, created_at DESC);

REVOKE ALL ON TABLE lorebook.ai_chat_settings, lorebook.ai_credit_grants, lorebook.ai_chat_requests,
    lorebook.ai_chat_turns FROM PUBLIC;
