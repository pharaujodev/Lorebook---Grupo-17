import type { SQLiteDatabase } from 'expo-sqlite';
import type { AuthUser } from '../../domain/auth/authTypes';
import type { AdminStore } from '../../domain/types/admin';
import { getUserDetail, listUsers, updateUserStatus } from './adminRepository';
import { getDatabaseDiagnostics } from './diagnosticsRepository';

export function createLocalAdminStore(db: SQLiteDatabase, user: AuthUser | null): AdminStore {
  return {
    listUsers: () => listUsers(db, user),
    getUserDetail: (id) => getUserDetail(db, user, id),
    updateUserStatus: (id, status) => updateUserStatus(db, user, id, status),
    getDiagnostics: () => getDatabaseDiagnostics(db, user),
  };
}
