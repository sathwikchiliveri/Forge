const { DatabaseSync } = require('node:sqlite');
const { migrateDatabase, migrations } = require('../src/database/migrations');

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
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(5);
      const tables = native.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name);
      for (const table of ['user_profiles', 'fitness_goals', 'exercises', 'workout_plans', 'legacy_workout_sessions', 'legacy_workout_sets', 'workout_templates', 'template_exercises', 'workout_sessions', 'session_exercises', 'exercise_sets', 'personal_records', 'app_preferences', 'foods', 'meals', 'food_logs', 'nutrition_targets', 'body_metrics', 'recovery_logs', 'achievements', 'water_logs', 'calisthenics_exercise_details', 'calisthenics_exercise_prerequisites', 'skills', 'skill_progressions', 'skill_prerequisites', 'user_skill_progress', 'skill_sessions', 'skill_records', 'skill_personal_records']) {
        expect(tables).toContain(table);
      }
      expect(native.prepare('PRAGMA foreign_key_list(fitness_goals)').all()).toHaveLength(1);
      expect(native.prepare('PRAGMA foreign_key_list(exercise_sets)').all()).toHaveLength(1);
      expect(native.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_workout_sessions_profile_started'").get()).toBeDefined();
      await migrateDatabase(adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(5);
    } finally {
      native.close();
    }
  });

  it('upgrades v1 nutrition records without deleting them or inventing a historical quantity', async () => {
    const native = new DatabaseSync(':memory:');
    native.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE user_profiles (id TEXT PRIMARY KEY, display_name TEXT);
      CREATE TABLE exercises (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, equipment TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE workout_plans (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT, name TEXT NOT NULL, description TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE workout_sessions (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL, plan_id TEXT, started_at TEXT NOT NULL, ended_at TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE INDEX idx_workout_sessions_profile_started ON workout_sessions(profile_id, started_at);
      CREATE TABLE workout_sets (id TEXT PRIMARY KEY NOT NULL, session_id TEXT NOT NULL, exercise_id TEXT NOT NULL, set_number INTEGER NOT NULL, reps INTEGER, weight REAL, duration_seconds INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE foods (id TEXT PRIMARY KEY, name TEXT NOT NULL, brand TEXT, calories REAL NOT NULL, protein_g REAL NOT NULL, carbs_g REAL NOT NULL, fat_g REAL NOT NULL);
      CREATE TABLE meals (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, name TEXT NOT NULL, logged_at TEXT NOT NULL);
      CREATE TABLE food_logs (id TEXT PRIMARY KEY, meal_id TEXT NOT NULL, food_id TEXT NOT NULL, quantity REAL NOT NULL);
      CREATE TABLE nutrition_targets (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, calories REAL NOT NULL, protein_g REAL NOT NULL, carbs_g REAL NOT NULL, fat_g REAL NOT NULL, effective_from TEXT NOT NULL);
      INSERT INTO user_profiles VALUES ('profile-1', 'Test');
      INSERT INTO foods VALUES ('food-1', 'Rice', NULL, 130, 2.7, 28.2, 0.3);
      INSERT INTO meals VALUES ('meal-1', 'profile-1', 'Lunch', '2026-12-06 12:00:00');
      INSERT INTO food_logs VALUES ('log-1', 'meal-1', 'food-1', 1);
      INSERT INTO nutrition_targets VALUES ('target-1', 'profile-1', 2000, 100, 250, 70, '2026-12-01');
      INSERT INTO exercises (id, name, category) VALUES ('legacy-exercise', 'Legacy push-up', 'Chest');
      INSERT INTO workout_plans (id, profile_id, name) VALUES ('legacy-plan', 'profile-1', 'Legacy plan');
      INSERT INTO workout_sessions (id, profile_id, plan_id, started_at) VALUES ('legacy-session', 'profile-1', 'legacy-plan', '2026-12-06T10:00:00.000Z');
      INSERT INTO workout_sets (id, session_id, exercise_id, set_number, reps, weight) VALUES ('legacy-set', 'legacy-session', 'legacy-exercise', 1, 10, 0);
      PRAGMA user_version = 1;
    `);
    try {
      await migrateDatabase(createSqliteAdapter(native).adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(5);
      expect(native.prepare("SELECT name FROM foods WHERE id = 'food-1'").get().name).toBe('Rice');
      const oldLog = native.prepare("SELECT local_date, quantity_grams, food_name_snapshot, snapshot_complete FROM food_logs WHERE id = 'log-1'").get();
      expect(oldLog.local_date).toBe('2026-12-06');
      expect(oldLog.quantity_grams).toBeNull();
      expect(oldLog.food_name_snapshot).toBe('');
      expect(oldLog.snapshot_complete).toBe(0);
      expect(native.prepare("SELECT water_target_ml FROM nutrition_targets WHERE id = 'target-1'").get().water_target_ml).toBe(2000);
      expect(native.prepare("SELECT reps FROM legacy_workout_sets WHERE id = 'legacy-set'").get().reps).toBe(10);
      expect(native.prepare("SELECT name FROM exercises WHERE id = 'legacy-exercise'").get().name).toBe('Legacy push-up');
    } finally { native.close(); }
  });

  it('upgrades v2 while preserving persisted nutrition and water rows', async () => {
    const native = new DatabaseSync(':memory:');
    const { adapter } = createSqliteAdapter(native);
    try {
      native.exec('PRAGMA foreign_keys = ON');
      native.exec(migrations[1]);
      native.exec('PRAGMA user_version = 1');
      native.exec(migrations[2]);
      native.exec('PRAGMA user_version = 2');
      native.exec(`
        INSERT INTO user_profiles (id, display_name) VALUES ('local-profile', 'Local');
        INSERT INTO foods (id, name, calories, protein_g, carbs_g, fat_g, category, serving_label, serving_grams, source, preparation_state, approximate)
          VALUES ('rice', 'Rice', 130, 2.7, 28.2, 0.3, 'Lunch', '100 g', 100, 'test', 'cooked', 0);
        INSERT INTO meals (id, profile_id, name, logged_at, local_date) VALUES ('meal', 'local-profile', 'Lunch', '2026-12-15T12:00:00.000Z', '2026-12-15');
        INSERT INTO food_logs (id, meal_id, food_id, quantity, quantity_grams, food_name_snapshot, calories_snapshot, protein_g_snapshot, carbs_g_snapshot, fat_g_snapshot, fiber_g_snapshot, logged_at, local_date, snapshot_complete)
          VALUES ('food-log', 'meal', 'rice', 200, 200, 'Rice', 260, 5.4, 56.4, 0.6, 0.8, '2026-12-15T12:00:00.000Z', '2026-12-15', 1);
        INSERT INTO water_logs (id, profile_id, quantity_ml, logged_at, local_date) VALUES ('water', 'local-profile', 500, '2026-12-15T12:00:00.000Z', '2026-12-15');
      `);
      await migrateDatabase(adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(5);
      expect(native.prepare("SELECT calories_snapshot FROM food_logs WHERE id = 'food-log'").get().calories_snapshot).toBe(260);
      expect(native.prepare("SELECT quantity_ml FROM water_logs WHERE id = 'water'").get().quantity_ml).toBe(500);
    } finally { native.close(); }
  });

  it('upgrades v4 calendar and workout records safely and repairs one-session progression settings', async () => {
    const native = new DatabaseSync(':memory:');
    const { adapter } = createSqliteAdapter(native);
    try {
      native.exec('PRAGMA foreign_keys = ON');
      for (const version of [1, 2, 3, 4]) {
        native.exec(migrations[version]);
        native.exec(`PRAGMA user_version = ${version}`);
      }
      native.exec(`
        INSERT INTO user_profiles (id, display_name) VALUES ('local-profile', 'Local');
        INSERT INTO skills (id, name, description) VALUES ('legacy-skill', 'Legacy skill', 'Existing progression');
        INSERT INTO skill_progressions (id, skill_id, name, difficulty_order, target_type, target_value, qualifying_sessions) VALUES ('legacy-progression', 'legacy-skill', 'First hold', 1, 'hold_seconds', 10, 1);
        INSERT INTO exercises (id, name, category) VALUES ('legacy-cali', 'Legacy static hold', 'Core');
        INSERT INTO workout_sessions (id, profile_id, name, status, started_at, resumed_at) VALUES ('legacy-workout', 'local-profile', 'Legacy workout', 'completed', '2026-03-08T04:59:00.000Z', '2026-03-08T04:59:00.000Z');
        INSERT INTO session_exercises (id, session_id, exercise_id, sort_order) VALUES ('legacy-session-exercise', 'legacy-workout', 'legacy-cali', 0);
        INSERT INTO exercise_sets (id, session_exercise_id, set_number, reps, weight_kg, completed_at) VALUES ('legacy-set', 'legacy-session-exercise', 1, 8, 5, '2026-03-08T05:00:00.000Z');
        INSERT INTO skill_sessions (id, profile_id, skill_id, progression_id, started_at) VALUES ('legacy-skill-session', 'local-profile', 'legacy-skill', 'legacy-progression', '2026-03-08T04:59:00.000Z');
      `);
      await migrateDatabase(adapter);
      expect(native.prepare('PRAGMA user_version').get().user_version).toBe(5);
      expect(native.prepare("SELECT training_day FROM skill_sessions WHERE id = 'legacy-skill-session'").get().training_day).toBe(native.prepare("SELECT date('2026-03-08T04:59:00.000Z', 'localtime') AS day").get().day);
      expect(native.prepare("SELECT qualifying_sessions FROM skill_progressions WHERE id = 'legacy-progression'").get().qualifying_sessions).toBe(2);
      expect(native.prepare("SELECT reps, weight_kg, hold_seconds, assistance_level FROM exercise_sets WHERE id = 'legacy-set'").get()).toEqual({ reps: 8, weight_kg: 5, hold_seconds: null, assistance_level: 0 });
      expect(() => native.prepare("UPDATE skill_progressions SET qualifying_sessions = 1 WHERE id = 'legacy-progression'").run()).toThrow(/at least two/);
    } finally { native.close(); }
  });
});
