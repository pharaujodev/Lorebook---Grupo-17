CREATE FUNCTION lorebook.chapter_search_text(value TEXT) RETURNS TEXT
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT translate(lower(value), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;

CREATE TABLE lorebook.chapter_search_fragments (
    chapter_id UUID NOT NULL REFERENCES lorebook.chapters(id) ON DELETE CASCADE,
    passage_start INTEGER NOT NULL CHECK (passage_start > 0),
    document TSVECTOR NOT NULL,
    PRIMARY KEY (chapter_id, passage_start)
);
REVOKE ALL ON TABLE lorebook.chapter_search_fragments FROM PUBLIC;

CREATE FUNCTION lorebook.chapter_search_passages(content TEXT)
    RETURNS TABLE (passage_start INTEGER, document TSVECTOR)
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT position, vector
    FROM generate_series(1, char_length(content), 700) AS starts(position)
    CROSS JOIN LATERAL (
        SELECT to_tsvector('pg_catalog.portuguese', lorebook.chapter_search_text(substr(content, position, 1000))) AS vector
    ) AS passage
    WHERE vector <> ''::tsvector
$$;

INSERT INTO lorebook.chapter_search_fragments (chapter_id, passage_start, document)
SELECT chapter.id, passage.passage_start, passage.document
FROM lorebook.chapters chapter
CROSS JOIN LATERAL lorebook.chapter_search_passages(chapter.content) passage;

CREATE INDEX chapter_search_document_idx
    ON lorebook.chapter_search_fragments USING GIN (document);

CREATE FUNCTION lorebook.refresh_chapter_search() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.content IS NOT DISTINCT FROM OLD.content THEN
            RETURN NEW;
        END IF;
        DELETE FROM lorebook.chapter_search_fragments WHERE chapter_id = NEW.id;
    END IF;
    INSERT INTO lorebook.chapter_search_fragments (chapter_id, passage_start, document)
    SELECT NEW.id, passage_start, document FROM lorebook.chapter_search_passages(NEW.content);
    RETURN NEW;
END;
$$;

CREATE TRIGGER chapter_search AFTER INSERT OR UPDATE OF content ON lorebook.chapters
    FOR EACH ROW EXECUTE FUNCTION lorebook.refresh_chapter_search();

ALTER TABLE lorebook.ai_chat_turns
    ADD COLUMN sources JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(sources) = 'array');
