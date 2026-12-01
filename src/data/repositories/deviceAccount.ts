import type { SQLiteDatabase } from 'expo-sqlite';
import type { AuthUser } from '../../domain/auth/authTypes';
import { inTransaction } from '../../infrastructure/database/transactions';

// Este cadastro privado existe apenas para aplicar as mesmas regras de propriedade no SQLite.
export function saveDeviceAccount(db: SQLiteDatabase, user: AuthUser) {
  return inTransaction(db, async () => {
    await db.runAsync(`
      INSERT INTO users (id, name, email, password_hash, password_salt, role, status, created_at)
      VALUES (?, ?, ?, '', '', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, role = excluded.role, status = excluded.status
    `, user.id, user.name, `${user.id}@lorebook-device.invalid`, user.role, user.status, new Date().toISOString());
  });
}
