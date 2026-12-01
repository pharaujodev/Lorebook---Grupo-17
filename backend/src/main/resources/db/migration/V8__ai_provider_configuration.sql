ALTER TABLE lorebook.ai_chat_settings
    ADD COLUMN endpoint TEXT,
    ADD COLUMN encrypted_api_key TEXT,
    ADD COLUMN model TEXT,
    ADD COLUMN request_limit INT CHECK (request_limit > 0),
    ADD CONSTRAINT ai_endpoint_requires_credentials CHECK (endpoint IS NOT NULL OR encrypted_api_key IS NULL);
