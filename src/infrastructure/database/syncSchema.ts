import type { SQLiteDatabase } from 'expo-sqlite';

export async function createSyncSchema(db: SQLiteDatabase) {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(chapters)');
  if (!columns.some(({ name }) => name === 'sync_key')) await db.execAsync('ALTER TABLE chapters ADD COLUMN sync_key TEXT;');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS sync_links (
      local_id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL,
      remote_id TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0,
      generation INTEGER NOT NULL DEFAULT 0,
      clean_generation INTEGER NOT NULL DEFAULT 0,
      pending TEXT,
      UNIQUE (owner_id, account_id, remote_id)
    );

    CREATE TABLE IF NOT EXISTS imported_legacy_projects (
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_id TEXT NOT NULL,
      PRIMARY KEY (owner_id, source_id)
    );

    CREATE TRIGGER IF NOT EXISTS sync_project_changed AFTER UPDATE OF title, genre, updated_at ON projects
    BEGIN
      UPDATE sync_links SET generation = generation + 1
        WHERE local_id = NEW.id AND owner_id = NEW.owner_user_id;
    END;

    CREATE TRIGGER IF NOT EXISTS sync_project_deleted AFTER DELETE ON projects
    BEGIN
      UPDATE sync_links SET generation = generation + 1
        WHERE local_id = OLD.id AND owner_id = OLD.owner_user_id;
    END;
  `);
}
