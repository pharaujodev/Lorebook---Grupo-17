-- Ações de IA do editor usam a mesma reserva de créditos do chat. NULL = mensagem do chat.
-- O texto do manuscrito e a sugestão não são guardados; só a ação, os tokens e o status.
ALTER TABLE lorebook.ai_chat_requests
    ADD COLUMN action TEXT CHECK (action IS NULL OR action IN ('rewrite', 'continue', 'improve-dialogue', 'intensify-emotion'));
