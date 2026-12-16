import type { SQLiteDatabase } from 'expo-sqlite';
import { describe, expect, it, jest } from '@jest/globals';
import { migrateDatabase } from '../src/database/migrations';

function makeDatabase(initialVersion = 0) {
  let version = initialVersion;
  const statements: string[] = [];
  const db = {
    execAsync: jest.fn(async (sql: string) => {
      statements.push(sql);
      const match = sql.match(/PRAGMA user_version = (\d+)/);
      if (match) version = Number(match[1]);
    }),
    getFirstAsync: jest.fn(async () => ({ user_version: version })),
    withTransactionAsync: jest.fn(async (operation: () => Promise<void>) => operation()),
  } as unknown as SQLiteDatabase;
  return { db, statements, getVersion: () => version };
}

describe('database migrations', () => {
  it('creates the initial schema transactionally and records its version', async () => {
    const fake = makeDatabase();
    await migrateDatabase(fake.db);
    expect(fake.getVersion()).toBe(5);
    expect(fake.db.withTransactionAsync).toHaveBeenCalledTimes(5);
    const schema = fake.statements.join('\n');
    for (const table of ['user_profiles', 'fitness_goals', 'exercises', 'workout_plans', 'workout_sessions', 'workout_sets', 'foods', 'meals', 'food_logs', 'nutrition_targets', 'body_metrics', 'recovery_logs', 'achievements']) {
      expect(schema).toContain(`CREATE TABLE ${table}`);
    }
    expect(schema).toContain('PRAGMA foreign_keys = ON');
    expect(schema).toContain('CREATE TABLE water_logs');
    expect(schema).toContain('CREATE TABLE workout_templates');
    expect(schema).toContain('CREATE TABLE template_exercises');
    expect(schema).toContain('CREATE TABLE session_exercises');
    expect(schema).toContain('CREATE TABLE exercise_sets');
    expect(schema).toContain('CREATE TABLE personal_records');
    expect(schema).toContain('CREATE TABLE app_preferences');
    expect(schema).toContain('CREATE TABLE calisthenics_exercise_details');
    expect(schema).toContain('CREATE TABLE skills');
    expect(schema).toContain('CREATE TABLE skill_progressions');
    expect(schema).toContain('CREATE TABLE skill_prerequisites');
    expect(schema).toContain('CREATE TABLE user_skill_progress');
    expect(schema).toContain('CREATE TABLE skill_sessions');
    expect(schema).toContain('CREATE TABLE skill_records');
    expect(schema).toContain('CREATE TABLE skill_personal_records');
    expect(schema).toContain('ALTER TABLE skill_sessions ADD COLUMN training_day');
    expect(schema).toContain('ALTER TABLE exercise_sets ADD COLUMN hold_seconds');
    expect(schema).toContain('ALTER TABLE exercise_sets ADD COLUMN assistance_level');
  });

  it('does not rerun an already applied migration', async () => {
    const fake = makeDatabase(5);
    await migrateDatabase(fake.db);
    expect(fake.db.withTransactionAsync).not.toHaveBeenCalled();
  });

  it('rejects a database created by a newer app version', async () => {
    const fake = makeDatabase(99);
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(migrateDatabase(fake.db)).rejects.toThrow('Could not initialize FORGE local database.');
    expect(fake.db.withTransactionAsync).not.toHaveBeenCalled();
    errorLog.mockRestore();
  });
});
