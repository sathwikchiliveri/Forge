import type { SQLiteDatabase } from 'expo-sqlite';
import { migrateDatabase } from './migrations';
export { Repository } from './repositories/base';

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await migrateDatabase(db);
}

