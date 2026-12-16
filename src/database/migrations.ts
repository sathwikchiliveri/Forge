import type { SQLiteDatabase } from 'expo-sqlite';

export const migrations: Record<number, string> = {
  1: `
CREATE TABLE user_profiles (id TEXT PRIMARY KEY NOT NULL, display_name TEXT, birth_date TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE fitness_goals (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE, goal_type TEXT NOT NULL, target_value REAL NOT NULL, unit TEXT NOT NULL, target_date TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_fitness_goals_profile ON fitness_goals(profile_id);
CREATE TABLE exercises (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, equipment TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_exercises_category ON exercises(category);
CREATE TABLE workout_plans (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT REFERENCES user_profiles(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_workout_plans_profile ON workout_plans(profile_id);
CREATE TABLE workout_sessions (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE, plan_id TEXT REFERENCES workout_plans(id) ON DELETE SET NULL, started_at TEXT NOT NULL, ended_at TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_workout_sessions_profile_started ON workout_sessions(profile_id, started_at);
CREATE TABLE workout_sets (id TEXT PRIMARY KEY NOT NULL, session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE, exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT, set_number INTEGER NOT NULL, reps INTEGER, weight REAL, duration_seconds INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_workout_sets_session ON workout_sets(session_id);
CREATE TABLE foods (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, brand TEXT, calories REAL NOT NULL DEFAULT 0, protein_g REAL NOT NULL DEFAULT 0, carbs_g REAL NOT NULL DEFAULT 0, fat_g REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_foods_name ON foods(name);
CREATE TABLE meals (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE, name TEXT NOT NULL, logged_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_meals_profile_logged ON meals(profile_id, logged_at);
CREATE TABLE food_logs (id TEXT PRIMARY KEY NOT NULL, meal_id TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE, food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT, quantity REAL NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_food_logs_meal ON food_logs(meal_id);
CREATE TABLE nutrition_targets (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE, calories REAL NOT NULL, protein_g REAL NOT NULL, carbs_g REAL NOT NULL, fat_g REAL NOT NULL, effective_from TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_nutrition_targets_profile ON nutrition_targets(profile_id, effective_from);
CREATE TABLE body_metrics (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE, metric_type TEXT NOT NULL, value REAL NOT NULL, unit TEXT NOT NULL, measured_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_body_metrics_profile_measured ON body_metrics(profile_id, measured_at);
CREATE TABLE recovery_logs (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE, logged_at TEXT NOT NULL, sleep_hours REAL, readiness INTEGER, notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_recovery_logs_profile_logged ON recovery_logs(profile_id, logged_at);
CREATE TABLE achievements (id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE, achievement_key TEXT NOT NULL, awarded_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX idx_achievements_profile ON achievements(profile_id, awarded_at);
` ,
  2: `
ALTER TABLE foods ADD COLUMN category TEXT NOT NULL DEFAULT 'Other';
ALTER TABLE foods ADD COLUMN serving_label TEXT NOT NULL DEFAULT '100 g';
ALTER TABLE foods ADD COLUMN serving_grams REAL NOT NULL DEFAULT 100 CHECK (serving_grams > 0);
ALTER TABLE foods ADD COLUMN fiber_g REAL CHECK (fiber_g IS NULL OR fiber_g >= 0);
ALTER TABLE foods ADD COLUMN source TEXT NOT NULL DEFAULT 'User entered';
ALTER TABLE foods ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1));
ALTER TABLE foods ADD COLUMN preparation_state TEXT NOT NULL DEFAULT 'as prepared';
ALTER TABLE foods ADD COLUMN approximate INTEGER NOT NULL DEFAULT 1 CHECK (approximate IN (0, 1));
ALTER TABLE meals ADD COLUMN local_date TEXT NOT NULL DEFAULT '';
UPDATE meals SET local_date = substr(logged_at, 1, 10) WHERE local_date = '';
ALTER TABLE food_logs ADD COLUMN quantity_grams REAL CHECK (quantity_grams IS NULL OR quantity_grams > 0);
ALTER TABLE food_logs ADD COLUMN food_name_snapshot TEXT NOT NULL DEFAULT '';
ALTER TABLE food_logs ADD COLUMN calories_snapshot REAL NOT NULL DEFAULT 0 CHECK (calories_snapshot >= 0);
ALTER TABLE food_logs ADD COLUMN protein_g_snapshot REAL NOT NULL DEFAULT 0 CHECK (protein_g_snapshot >= 0);
ALTER TABLE food_logs ADD COLUMN carbs_g_snapshot REAL NOT NULL DEFAULT 0 CHECK (carbs_g_snapshot >= 0);
ALTER TABLE food_logs ADD COLUMN fat_g_snapshot REAL NOT NULL DEFAULT 0 CHECK (fat_g_snapshot >= 0);
ALTER TABLE food_logs ADD COLUMN fiber_g_snapshot REAL CHECK (fiber_g_snapshot IS NULL OR fiber_g_snapshot >= 0);
ALTER TABLE food_logs ADD COLUMN logged_at TEXT NOT NULL DEFAULT '';
ALTER TABLE food_logs ADD COLUMN local_date TEXT NOT NULL DEFAULT '';
ALTER TABLE food_logs ADD COLUMN snapshot_complete INTEGER NOT NULL DEFAULT 0 CHECK (snapshot_complete IN (0, 1));
UPDATE food_logs SET local_date = (SELECT local_date FROM meals WHERE meals.id = food_logs.meal_id) WHERE local_date = '';
UPDATE food_logs SET logged_at = (SELECT logged_at FROM meals WHERE meals.id = food_logs.meal_id) WHERE logged_at = '';
ALTER TABLE nutrition_targets ADD COLUMN water_target_ml REAL NOT NULL DEFAULT 2000 CHECK (water_target_ml > 0);
CREATE INDEX idx_foods_category_name ON foods(category, name);
CREATE INDEX idx_meals_profile_date ON meals(profile_id, local_date);
CREATE INDEX idx_food_logs_profile_date ON food_logs(local_date, meal_id);
CREATE TABLE water_logs (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  quantity_ml REAL NOT NULL CHECK (quantity_ml > 0),
  logged_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_water_logs_profile_date ON water_logs(profile_id, local_date);
`,
  3: `
ALTER TABLE workout_sets RENAME TO legacy_workout_sets;
ALTER TABLE workout_sessions RENAME TO legacy_workout_sessions;
DROP INDEX idx_workout_sessions_profile_started;
ALTER TABLE exercises ADD COLUMN instructions TEXT NOT NULL DEFAULT '';
ALTER TABLE exercises ADD COLUMN target_muscles TEXT NOT NULL DEFAULT '';
ALTER TABLE exercises ADD COLUMN equipment_group TEXT NOT NULL DEFAULT 'bodyweight';
ALTER TABLE exercises ADD COLUMN is_builtin INTEGER NOT NULL DEFAULT 0 CHECK (is_builtin IN (0, 1));
CREATE INDEX idx_exercises_name ON exercises(name COLLATE NOCASE);
CREATE TABLE workout_templates (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_workout_templates_profile ON workout_templates(profile_id, updated_at DESC);
CREATE TABLE template_exercises (
  id TEXT PRIMARY KEY NOT NULL,
  template_id TEXT NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  target_sets INTEGER NOT NULL DEFAULT 3 CHECK (target_sets BETWEEN 1 AND 20),
  target_reps INTEGER NOT NULL DEFAULT 8 CHECK (target_reps BETWEEN 1 AND 1000),
  target_weight_kg REAL CHECK (target_weight_kg IS NULL OR target_weight_kg >= 0),
  rest_seconds INTEGER NOT NULL DEFAULT 90 CHECK (rest_seconds BETWEEN 0 AND 3600),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(template_id, sort_order)
);
CREATE INDEX idx_template_exercises_template ON template_exercises(template_id, sort_order);
CREATE TABLE workout_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  template_id TEXT REFERENCES workout_templates(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  started_at TEXT NOT NULL,
  resumed_at TEXT NOT NULL,
  paused_at TEXT,
  ended_at TEXT,
  elapsed_seconds INTEGER NOT NULL DEFAULT 0 CHECK (elapsed_seconds >= 0),
  rest_duration_seconds INTEGER NOT NULL DEFAULT 90 CHECK (rest_duration_seconds BETWEEN 0 AND 3600),
  rest_started_at TEXT,
  rest_remaining_seconds INTEGER NOT NULL DEFAULT 0 CHECK (rest_remaining_seconds >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_workout_sessions_profile_started ON workout_sessions(profile_id, started_at DESC);
CREATE INDEX idx_workout_sessions_active ON workout_sessions(profile_id, status);
CREATE TABLE session_exercises (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  target_sets INTEGER NOT NULL DEFAULT 3 CHECK (target_sets BETWEEN 1 AND 20),
  target_reps INTEGER NOT NULL DEFAULT 8 CHECK (target_reps BETWEEN 1 AND 1000),
  target_weight_kg REAL CHECK (target_weight_kg IS NULL OR target_weight_kg >= 0),
  rest_seconds INTEGER NOT NULL DEFAULT 90 CHECK (rest_seconds BETWEEN 0 AND 3600),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(session_id, sort_order)
);
CREATE INDEX idx_session_exercises_session ON session_exercises(session_id, sort_order);
CREATE TABLE exercise_sets (
  id TEXT PRIMARY KEY NOT NULL,
  session_exercise_id TEXT NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL CHECK (set_number > 0),
  reps INTEGER CHECK (reps IS NULL OR reps BETWEEN 0 AND 1000),
  weight_kg REAL CHECK (weight_kg IS NULL OR weight_kg >= 0),
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(session_exercise_id, set_number)
);
CREATE INDEX idx_exercise_sets_session_exercise ON exercise_sets(session_exercise_id, set_number);
CREATE TABLE personal_records (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
  record_type TEXT NOT NULL CHECK (record_type IN ('max_weight', 'max_reps')),
  value REAL NOT NULL CHECK (value >= 0),
  session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  achieved_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(profile_id, exercise_id, record_type)
);
CREATE INDEX idx_personal_records_exercise ON personal_records(profile_id, exercise_id, achieved_at DESC);
CREATE TABLE app_preferences (
  profile_id TEXT PRIMARY KEY NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  color_scheme TEXT NOT NULL DEFAULT 'system' CHECK (color_scheme IN ('system', 'light', 'dark')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`,
  4: `
CREATE TABLE calisthenics_exercise_details (
  exercise_id TEXT PRIMARY KEY NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('push', 'pull', 'core', 'legs', 'static_skill', 'dynamic_skill')),
  training_type TEXT NOT NULL CHECK (training_type IN ('repetitions', 'timed_hold', 'assisted_movement')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_cal_exercise_type ON calisthenics_exercise_details(movement_type, difficulty);
CREATE TABLE calisthenics_exercise_prerequisites (
  exercise_id TEXT NOT NULL REFERENCES calisthenics_exercise_details(exercise_id) ON DELETE CASCADE,
  prerequisite_exercise_id TEXT NOT NULL REFERENCES calisthenics_exercise_details(exercise_id) ON DELETE RESTRICT,
  PRIMARY KEY(exercise_id, prerequisite_exercise_id),
  CHECK (exercise_id <> prerequisite_exercise_id)
);
CREATE TABLE skills (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE skill_progressions (
  id TEXT PRIMARY KEY NOT NULL,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  exercise_id TEXT REFERENCES exercises(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  difficulty_order INTEGER NOT NULL CHECK (difficulty_order > 0),
  target_type TEXT NOT NULL CHECK (target_type IN ('hold_seconds', 'repetitions')),
  target_value REAL NOT NULL CHECK (target_value > 0),
  max_assistance_level INTEGER NOT NULL DEFAULT 0 CHECK (max_assistance_level BETWEEN 0 AND 3),
  qualifying_sessions INTEGER NOT NULL DEFAULT 3 CHECK (qualifying_sessions BETWEEN 1 AND 12),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(skill_id, difficulty_order),
  UNIQUE(skill_id, name)
);
CREATE INDEX idx_skill_progressions_skill ON skill_progressions(skill_id, difficulty_order);
CREATE TABLE skill_prerequisites (
  progression_id TEXT NOT NULL REFERENCES skill_progressions(id) ON DELETE CASCADE,
  prerequisite_progression_id TEXT NOT NULL REFERENCES skill_progressions(id) ON DELETE RESTRICT,
  PRIMARY KEY(progression_id, prerequisite_progression_id),
  CHECK (progression_id <> prerequisite_progression_id)
);
CREATE TABLE user_skill_progress (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  progression_id TEXT NOT NULL REFERENCES skill_progressions(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('current', 'completed')),
  started_at TEXT NOT NULL,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(profile_id, progression_id)
);
CREATE UNIQUE INDEX idx_user_skill_current ON user_skill_progress(profile_id, skill_id) WHERE status = 'current';
CREATE INDEX idx_user_skill_progress_profile ON user_skill_progress(profile_id, skill_id, status);
CREATE TABLE skill_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  progression_id TEXT NOT NULL REFERENCES skill_progressions(id) ON DELETE CASCADE,
  workout_session_id TEXT REFERENCES workout_sessions(id) ON DELETE SET NULL,
  owns_workout_session INTEGER NOT NULL DEFAULT 0 CHECK (owns_workout_session IN (0, 1)),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_skill_sessions_profile_date ON skill_sessions(profile_id, started_at DESC);
CREATE INDEX idx_skill_sessions_progression ON skill_sessions(profile_id, progression_id, started_at DESC);
CREATE TABLE skill_records (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  skill_session_id TEXT NOT NULL REFERENCES skill_sessions(id) ON DELETE CASCADE,
  progression_id TEXT NOT NULL REFERENCES skill_progressions(id) ON DELETE CASCADE,
  hold_seconds REAL CHECK (hold_seconds IS NULL OR hold_seconds >= 0),
  repetitions INTEGER CHECK (repetitions IS NULL OR repetitions >= 0),
  assistance_level INTEGER NOT NULL DEFAULT 0 CHECK (assistance_level BETWEEN 0 AND 3),
  notes TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (hold_seconds IS NOT NULL OR repetitions IS NOT NULL)
);
CREATE INDEX idx_skill_records_session ON skill_records(skill_session_id, recorded_at);
CREATE INDEX idx_skill_records_profile_progression ON skill_records(profile_id, progression_id, recorded_at DESC);
CREATE TABLE skill_personal_records (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  progression_id TEXT NOT NULL REFERENCES skill_progressions(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL CHECK (record_type IN ('hold_seconds', 'repetitions', 'assistance_level')),
  value REAL NOT NULL CHECK (value >= 0),
  skill_record_id TEXT NOT NULL REFERENCES skill_records(id) ON DELETE CASCADE,
  achieved_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(profile_id, progression_id, record_type)
);
CREATE INDEX idx_skill_personal_records_profile ON skill_personal_records(profile_id, achieved_at DESC);
`,
  5: `
ALTER TABLE skill_sessions ADD COLUMN training_day TEXT NOT NULL DEFAULT '';
UPDATE skill_sessions SET training_day = COALESCE(date(started_at, 'localtime'), substr(started_at, 1, 10)) WHERE training_day = '';
CREATE INDEX idx_skill_sessions_training_day ON skill_sessions(profile_id, progression_id, training_day);
ALTER TABLE template_exercises ADD COLUMN target_hold_seconds REAL CHECK (target_hold_seconds IS NULL OR target_hold_seconds BETWEEN 1 AND 3600);
ALTER TABLE template_exercises ADD COLUMN target_assistance_level INTEGER NOT NULL DEFAULT 0 CHECK (target_assistance_level BETWEEN 0 AND 3);
ALTER TABLE session_exercises ADD COLUMN target_hold_seconds REAL CHECK (target_hold_seconds IS NULL OR target_hold_seconds BETWEEN 1 AND 3600);
ALTER TABLE session_exercises ADD COLUMN target_assistance_level INTEGER NOT NULL DEFAULT 0 CHECK (target_assistance_level BETWEEN 0 AND 3);
ALTER TABLE exercise_sets ADD COLUMN hold_seconds REAL CHECK (hold_seconds IS NULL OR hold_seconds BETWEEN 0 AND 3600);
ALTER TABLE exercise_sets ADD COLUMN assistance_level INTEGER NOT NULL DEFAULT 0 CHECK (assistance_level BETWEEN 0 AND 3);
UPDATE skill_progressions SET qualifying_sessions = 2, updated_at = CURRENT_TIMESTAMP WHERE qualifying_sessions < 2;
CREATE TRIGGER trg_skill_progressions_min_sessions_insert
BEFORE INSERT ON skill_progressions
WHEN NEW.qualifying_sessions < 2
BEGIN
  SELECT RAISE(ABORT, 'Skill progression requires at least two qualifying sessions.');
END;
CREATE TRIGGER trg_skill_progressions_min_sessions_update
BEFORE UPDATE OF qualifying_sessions ON skill_progressions
WHEN NEW.qualifying_sessions < 2
BEGIN
  SELECT RAISE(ABORT, 'Skill progression requires at least two qualifying sessions.');
END;
`,
};

export async function migrateDatabase(db: SQLiteDatabase): Promise<void> {
  try {
    await db.execAsync('PRAGMA foreign_keys = ON;');
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
    let version = row?.user_version ?? 0;
    const target = Math.max(0, ...Object.keys(migrations).map(Number));
    if (version > target) throw new Error(`Database version ${version} is newer than supported version ${target}.`);
    while (version < target) {
      const next = version + 1;
      const sql = migrations[next];
      if (!sql) throw new Error(`Missing database migration ${next}.`);
      await db.withTransactionAsync(async () => {
        await db.execAsync(sql);
        await db.execAsync(`PRAGMA user_version = ${next};`);
      });
      version = next;
    }
  } catch (error) {
    console.error('FORGE database initialization failed.', error);
    throw new Error('Could not initialize FORGE local database.', { cause: error });
  }
}
