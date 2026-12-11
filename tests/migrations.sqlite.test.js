const { DatabaseSync } = require('node:sqlite');
const { migrateDatabase } = require('../src/database/migrations');

function createSqliteAdapter(native = new DatabaseSync(':memory:')) {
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
  it('applies all schema migrations with tables, foreign keys, indexes, and safe repeat initialization', async () => {
    const { native, adapter } = createSqliteAdapter();
    try {
      await migrateDatabase(adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(2);
      const tables = native.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name);
      for (const table of ['user_profiles', 'fitness_goals', 'exercises', 'workout_plans', 'workout_sessions', 'workout_sets', 'foods', 'meals', 'food_logs', 'nutrition_targets', 'body_metrics', 'recovery_logs', 'achievements', 'water_logs']) {
        expect(tables).toContain(table);
      }
      expect(native.prepare('PRAGMA foreign_key_list(fitness_goals)').all()).toHaveLength(1);
      expect(native.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_workout_sessions_profile_started'").get()).toBeDefined();
      await migrateDatabase(adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(2);
    } finally {
      native.close();
    }
  });

  it('upgrades v1 nutrition records without deleting them or inventing a historical quantity', async () => {
    const native = new DatabaseSync(':memory:');
    native.exec(`
      CREATE TABLE user_profiles (id TEXT PRIMARY KEY, display_name TEXT);
      CREATE TABLE foods (id TEXT PRIMARY KEY, name TEXT NOT NULL, brand TEXT, calories REAL NOT NULL, protein_g REAL NOT NULL, carbs_g REAL NOT NULL, fat_g REAL NOT NULL);
      CREATE TABLE meals (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, name TEXT NOT NULL, logged_at TEXT NOT NULL);
      CREATE TABLE food_logs (id TEXT PRIMARY KEY, meal_id TEXT NOT NULL, food_id TEXT NOT NULL, quantity REAL NOT NULL);
      CREATE TABLE nutrition_targets (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, calories REAL NOT NULL, protein_g REAL NOT NULL, carbs_g REAL NOT NULL, fat_g REAL NOT NULL, effective_from TEXT NOT NULL);
      INSERT INTO user_profiles VALUES ('profile-1', 'Test');
      INSERT INTO foods VALUES ('food-1', 'Rice', NULL, 130, 2.7, 28.2, 0.3);
      INSERT INTO meals VALUES ('meal-1', 'profile-1', 'Lunch', '2026-12-06 12:00:00');
      INSERT INTO food_logs VALUES ('log-1', 'meal-1', 'food-1', 1);
      INSERT INTO nutrition_targets VALUES ('target-1', 'profile-1', 2000, 100, 250, 70, '2026-12-01');
      PRAGMA user_version = 1;
    `);
    try {
      await migrateDatabase(createSqliteAdapter(native).adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(2);
      expect(native.prepare("SELECT name FROM foods WHERE id = 'food-1'").get().name).toBe('Rice');
      const oldLog = native.prepare("SELECT local_date, quantity_grams, food_name_snapshot, snapshot_complete FROM food_logs WHERE id = 'log-1'").get();
      expect(oldLog.local_date).toBe('2026-12-06');
      expect(oldLog.quantity_grams).toBeNull();
      expect(oldLog.food_name_snapshot).toBe('');
      expect(oldLog.snapshot_complete).toBe(0);
      expect(native.prepare("SELECT water_target_ml FROM nutrition_targets WHERE id = 'target-1'").get().water_target_ml).toBe(2000);
    } finally { native.close(); }
  });
});
