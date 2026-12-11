import type { SQLiteDatabase } from 'expo-sqlite';

export abstract class Repository {
  constructor(protected readonly db: SQLiteDatabase) {}
}
