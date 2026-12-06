const { DatabaseSync } = require('node:sqlite');
const { migrateDatabase } = require('../src/database/migrations');

function createSqliteAdapter() {
  const native = new DatabaseSync(':memory:');
  return {
    native,
    adapter: {
      execAsync: async (sql) => native.exec(sql),
      getFirstAsync: async (sql) => native.prepare(sql).get(),
      withTransactionAsync: async (operation) => {
        native.exec('BEGIN');
        try {
          await operation();
          native.exec('COMMIT');
        } catch (error) {
          native.exec('ROLLBACK');
          throw error;
        }
      },
    },
  };
}

describe('SQLite schema integration', () => {
  it('applies version 1 with all tables, foreign keys, indexes, and safe repeat initialization', async () => {
    const { native, adapter } = createSqliteAdapter();
    try {
      await migrateDatabase(adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(1);
      const tables = native.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name);
      for (const table of ['user_profiles', 'fitness_goals', 'exercises', 'workout_plans', 'workout_sessions', 'workout_sets', 'foods', 'meals', 'food_logs', 'nutrition_targets', 'body_metrics', 'recovery_logs', 'achievements']) {
        expect(tables).toContain(table);
      }
      expect(native.prepare('PRAGMA foreign_key_list(fitness_goals)').all()).toHaveLength(1);
      expect(native.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_workout_sessions_profile_started'").get()).toBeDefined();
      await migrateDatabase(adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(1);
    } finally {
      native.close();
    }
  });
});
