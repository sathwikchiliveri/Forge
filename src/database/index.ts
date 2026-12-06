import type { SQLiteDatabase } from 'expo-sqlite';
import { migrateDatabase } from './migrations';

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await migrateDatabase(db);
}

export abstract class Repository {
  protected constructor(protected readonly db: SQLiteDatabase) {}
}
