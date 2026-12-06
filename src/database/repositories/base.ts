import type { SQLiteDatabase } from 'expo-sqlite';

export abstract class Repository {
  protected constructor(protected readonly db: SQLiteDatabase) {}
}
