import { Repository } from '@/src/database/repositories/base';
import { createId } from '@/src/utils/id';
import { localDateKey, shiftDateKey } from '@/src/utils/dates';
import { CALISTHENICS_EXERCISES, SKILLS, type CalisthenicsExerciseSeed } from '../data/catalog';
import type { AssistanceLevel, CalisthenicsExercise, MovementType, Skill, SkillAttempt, SkillDashboard, SkillProgression, SkillReadiness, SkillTargetType } from '../types';

type ExerciseRow = { id: string; name: string; category: string; target_muscles: string; equipment_group: string; instructions: string; description: string; difficulty: CalisthenicsExercise['difficulty']; movement_type: MovementType; training_type: CalisthenicsExercise['training_type'] };
type ProgressionRow = Omit<SkillProgression, 'prerequisites' | 'qualifying_session_count'> & { target_type: SkillTargetType; prerequisite_names: string; qualifying_session_count: number };
type AttemptRow = SkillAttempt;
const PROFILE_ID = 'local-profile';
const MIN_QUALIFYING_SESSIONS = 2;

export class CalisthenicsRepository extends Repository {
  async seedCatalog(): Promise<void> {
    try {
      await this.db.withTransactionAsync(async () => {
        for (const exercise of CALISTHENICS_EXERCISES) await this.seedExercise(exercise);
        for (const exercise of CALISTHENICS_EXERCISES) {
          for (const prerequisiteId of exercise.prerequisiteIds) {
            await this.db.runAsync('INSERT OR IGNORE INTO calisthenics_exercise_prerequisites (exercise_id, prerequisite_exercise_id) VALUES (?, ?)', exercise.id, prerequisiteId);
          }
        }
        for (const skill of SKILLS) {
          await this.db.runAsync('INSERT OR IGNORE INTO skills (id, name, description) VALUES (?, ?, ?)', skill.id, skill.name, skill.description);
          for (const [index, progression] of skill.progressions.entries()) {
            await this.db.runAsync(
              `INSERT OR IGNORE INTO skill_progressions (id, skill_id, exercise_id, name, difficulty_order, target_type, target_value, max_assistance_level, qualifying_sessions)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              progression.id, skill.id, progression.exercise_id, progression.name, index + 1, progression.target_type, progression.target_value, progression.max_assistance_level, progression.required_sessions,
            );
            if (index > 0) await this.db.runAsync('INSERT OR IGNORE INTO skill_prerequisites (progression_id, prerequisite_progression_id) VALUES (?, ?)', progression.id, skill.progressions[index - 1].id);
          }
        }
      });
    } catch (error) {
      throw new Error('Could not prepare the offline calisthenics catalog.', { cause: error });
    }
  }

  private async seedExercise(item: CalisthenicsExerciseSeed): Promise<void> {
    await this.db.runAsync(
      `INSERT OR IGNORE INTO exercises (id, name, category, equipment, instructions, target_muscles, equipment_group, is_builtin)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      item.id, item.name, item.category, item.equipment, item.instructions, item.targets, item.equipment, 
    );
    await this.db.runAsync(
      `INSERT OR IGNORE INTO calisthenics_exercise_details (exercise_id, description, difficulty, movement_type, training_type)
       VALUES (?, ?, ?, ?, ?)`, item.id, item.description, item.difficulty, item.movement, item.training,
    );
  }

  async searchExercises(query = '', movement?: MovementType, difficulty?: CalisthenicsExercise['difficulty']): Promise<CalisthenicsExercise[]> {
    try {
      const clauses: string[] = [];
      const params: string[] = [];
      if (query.trim()) { clauses.push('(e.name LIKE ? COLLATE NOCASE OR d.description LIKE ? COLLATE NOCASE OR e.target_muscles LIKE ? COLLATE NOCASE)'); const match = `%${query.trim()}%`; params.push(match, match, match); }
      if (movement) { clauses.push('d.movement_type = ?'); params.push(movement); }
      if (difficulty) { clauses.push('d.difficulty = ?'); params.push(difficulty); }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const rows = await this.db.getAllAsync<ExerciseRow>(
        `SELECT e.id, e.name, e.category, e.target_muscles, e.equipment_group, e.instructions, d.description, d.difficulty, d.movement_type, d.training_type
         FROM exercises e JOIN calisthenics_exercise_details d ON d.exercise_id = e.id ${where} ORDER BY d.movement_type, e.name COLLATE NOCASE`, ...params,
      );
      return Promise.all(rows.map(async (row) => ({
        ...row,
        target_muscles: row.target_muscles.split(',').map((value) => value.trim()).filter(Boolean),
        prerequisites: (await this.db.getAllAsync<{ name: string }>(
          'SELECT e.name FROM calisthenics_exercise_prerequisites p JOIN exercises e ON e.id = p.prerequisite_exercise_id WHERE p.exercise_id = ? ORDER BY e.name', row.id,
        )).map((item) => item.name),
      })));
    } catch (error) { throw new Error('Could not search calisthenics exercises.', { cause: error }); }
  }

  async getSkills(): Promise<Skill[]> {
    const rows = await this.db.getAllAsync<Omit<Skill, 'current_progression_id' | 'current_progression_name' | 'completed_progressions'>>(
      `SELECT s.id, s.name, s.description FROM skills s ORDER BY s.name COLLATE NOCASE`,
    );
    return Promise.all(rows.map(async (skill) => {
      const current = await this.db.getFirstAsync<{ progression_id: string; name: string }>(
        `SELECT usp.progression_id, sp.name FROM user_skill_progress usp JOIN skill_progressions sp ON sp.id = usp.progression_id
         WHERE usp.profile_id = ? AND usp.skill_id = ? AND usp.status = 'current'`, PROFILE_ID, skill.id,
      );
      const completed = await this.db.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM user_skill_progress WHERE profile_id = ? AND skill_id = ? AND status = 'completed'", PROFILE_ID, skill.id);
      const first = await this.db.getFirstAsync<{ id: string; name: string }>('SELECT id, name FROM skill_progressions WHERE skill_id = ? ORDER BY difficulty_order LIMIT 1', skill.id);
      return { ...skill, current_progression_id: current?.progression_id ?? first?.id ?? null, current_progression_name: current?.name ?? first?.name ?? null, completed_progressions: completed?.count ?? 0 };
    }));
  }

  async getPathway(skillId: string): Promise<SkillProgression[]> {
    const rows = await this.db.getAllAsync<ProgressionRow>(
      `SELECT sp.id, sp.skill_id, s.name AS skill_name, sp.exercise_id, sp.name, sp.difficulty_order, sp.target_type, sp.target_value,
        sp.max_assistance_level, sp.qualifying_sessions,
        COALESCE((SELECT GROUP_CONCAT(pr.name, '|') FROM skill_prerequisites p JOIN skill_progressions pr ON pr.id = p.prerequisite_progression_id WHERE p.progression_id = sp.id), '') AS prerequisite_names,
        (SELECT COUNT(DISTINCT ss.training_day) FROM skill_sessions ss JOIN skill_records sr ON sr.skill_session_id = ss.id
          WHERE ss.profile_id = ? AND ss.progression_id = sp.id AND sr.assistance_level <= sp.max_assistance_level
            AND ((sp.target_type = 'hold_seconds' AND sr.hold_seconds >= sp.target_value) OR (sp.target_type = 'repetitions' AND sr.repetitions >= sp.target_value))) AS qualifying_session_count
       FROM skill_progressions sp JOIN skills s ON s.id = sp.skill_id WHERE sp.skill_id = ? ORDER BY sp.difficulty_order`, PROFILE_ID, skillId,
    );
    const progressRows = await this.db.getAllAsync<{ progression_id: string; status: 'current' | 'completed' }>('SELECT progression_id, status FROM user_skill_progress WHERE profile_id = ? AND skill_id = ?', PROFILE_ID, skillId);
    const progressMap = new Map(progressRows.map((item) => [item.progression_id, item.status]));
    return rows.map((row) => {
      const status = progressMap.get(row.id) ?? (row.difficulty_order === 1 ? 'available' : 'locked');
      return { ...row, prerequisites: row.prerequisite_names ? row.prerequisite_names.split('|') : [], status, qualifying_session_count: row.qualifying_session_count ?? 0 };
    });
  }

  async getReadiness(progressionId: string): Promise<SkillReadiness> {
    const row = await this.db.getFirstAsync<{ skill_id: string; qualifying_sessions: number }>('SELECT skill_id, qualifying_sessions FROM skill_progressions WHERE id = ?', progressionId);
    if (!row) throw new Error('Skill progression not found.');
    const path = await this.getPathway(row.skill_id);
    const progression = path.find((item) => item.id === progressionId);
    if (!progression) throw new Error('Skill progression not found.');
    const missing = await this.db.getAllAsync<{ name: string }>(
      `SELECT prior.name FROM skill_prerequisites p JOIN skill_progressions prior ON prior.id = p.prerequisite_progression_id
       WHERE p.progression_id = ? AND NOT EXISTS (SELECT 1 FROM user_skill_progress usp WHERE usp.profile_id = ? AND usp.progression_id = prior.id AND usp.status = 'completed')`,
      progressionId, PROFILE_ID,
    );
    const ready = progression.qualifying_session_count >= progression.qualifying_sessions && missing.length === 0;
    return { ready, qualifying_sessions: progression.qualifying_session_count, required_sessions: progression.qualifying_sessions, missing_prerequisites: missing.map((item) => item.name) };
  }

  async updateReadinessCriteria(progressionId: string, targetValue: number, maxAssistanceLevel: AssistanceLevel, qualifyingSessions: number): Promise<void> {
    if (!Number.isFinite(targetValue) || targetValue <= 0 || targetValue > 3600) throw new Error('Target must be between 1 and 3,600 seconds or reps.');
    if (!Number.isInteger(qualifyingSessions) || qualifyingSessions < MIN_QUALIFYING_SESSIONS || qualifyingSessions > 12) throw new Error(`Require between ${MIN_QUALIFYING_SESSIONS} and 12 qualifying sessions.`);
    if (!Number.isInteger(maxAssistanceLevel) || maxAssistanceLevel < 0 || maxAssistanceLevel > 3) throw new Error('Choose a valid maximum assistance level.');
    try {
      const result = await this.db.runAsync('UPDATE skill_progressions SET target_value = ?, max_assistance_level = ?, qualifying_sessions = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', targetValue, maxAssistanceLevel, qualifyingSessions, progressionId);
      if (result.changes !== 1) throw new Error('Skill progression not found.');
    } catch (error) { throw new Error('Could not update skill readiness criteria.', { cause: error }); }
  }

  async beginSession(skillId: string): Promise<{ skillSessionId: string; workoutSessionId: string; progression: SkillProgression }> {
    const path = await this.getPathway(skillId);
    const progression = path.find((item) => item.status === 'current') ?? path.find((item) => item.status === 'available');
    if (!progression) throw new Error('Complete the current skill level before starting the next progression.');
    if (progression.status === 'locked') throw new Error('Complete the prerequisite progression first.');
    const readiness = await this.getReadiness(progression.id);
    if (readiness.ready) throw new Error('This level meets its readiness criteria. Complete it to start the next progression.');
    const activeWorkout = await this.db.getFirstAsync<{ id: string }>("SELECT id FROM workout_sessions WHERE profile_id = ? AND status IN ('active', 'paused') ORDER BY started_at LIMIT 1", PROFILE_ID);
    const id = createId('skill-session'); const workoutId = activeWorkout?.id ?? createId('session'); const ownsWorkout = activeWorkout ? 0 : 1; const now = new Date(); const startedAt = now.toISOString(); const trainingDay = localDateKey(now);
    try {
      await this.db.withTransactionAsync(async () => {
        await this.db.runAsync("INSERT OR IGNORE INTO user_profiles (id, display_name) VALUES (?, NULL)", PROFILE_ID);
        if (ownsWorkout === 1) await this.db.runAsync("INSERT INTO workout_sessions (id, profile_id, name, status, started_at, resumed_at, rest_duration_seconds) VALUES (?, ?, ?, 'active', ?, ?, 90)", workoutId, PROFILE_ID, `${progression.skill_name} · ${progression.name}`, startedAt, startedAt);
        await this.db.runAsync("INSERT INTO skill_sessions (id, profile_id, skill_id, progression_id, workout_session_id, owns_workout_session, started_at, training_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, PROFILE_ID, skillId, progression.id, workoutId, ownsWorkout, startedAt, trainingDay);
        await this.db.runAsync("INSERT OR IGNORE INTO user_skill_progress (id, profile_id, skill_id, progression_id, status, started_at) VALUES (?, ?, ?, ?, 'current', ?)", createId('skill-progress'), PROFILE_ID, skillId, progression.id, startedAt);
      });
      return { skillSessionId: id, workoutSessionId: workoutId, progression };
    } catch (error) { throw new Error('Could not start skill training.', { cause: error }); }
  }

  async getActiveSession(skillId: string): Promise<{ id: string; progression_id: string; started_at: string; workout_session_id: string | null } | null> {
    return this.db.getFirstAsync('SELECT id, progression_id, started_at, workout_session_id FROM skill_sessions WHERE profile_id = ? AND skill_id = ? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1', PROFILE_ID, skillId);
  }

  async recordAttempt(input: { skillSessionId: string; holdSeconds: number | null; repetitions: number | null; assistanceLevel: AssistanceLevel; notes: string }): Promise<void> {
    const session = await this.db.getFirstAsync<{ progression_id: string; ended_at: string | null }>('SELECT progression_id, ended_at FROM skill_sessions WHERE id = ? AND profile_id = ?', input.skillSessionId, PROFILE_ID);
    if (!session) throw new Error('Skill training session not found.');
    if (session.ended_at) throw new Error('This skill session is already complete.');
    const progression = await this.db.getFirstAsync<{ target_type: SkillTargetType }>('SELECT target_type FROM skill_progressions WHERE id = ?', session.progression_id);
    if (!progression) throw new Error('Skill progression not found.');
    const value = progression.target_type === 'hold_seconds' ? input.holdSeconds : input.repetitions;
    if (value === null || !Number.isFinite(value) || value <= 0 || value > 3600) throw new Error(progression.target_type === 'hold_seconds' ? 'Enter a hold duration from 1 to 3,600 seconds.' : 'Enter repetitions from 1 to 1,000.');
    if (progression.target_type === 'repetitions' && !Number.isInteger(value)) throw new Error('Repetitions must be a whole number.');
    if (!Number.isInteger(input.assistanceLevel) || input.assistanceLevel < 0 || input.assistanceLevel > 3) throw new Error('Choose a valid assistance level.');
    if (input.notes.length > 300) throw new Error('Notes must be 300 characters or fewer.');
    const id = createId('skill-record'); const now = new Date().toISOString();
    try {
      await this.db.withTransactionAsync(async () => {
        await this.db.runAsync('INSERT INTO skill_records (id, profile_id, skill_session_id, progression_id, hold_seconds, repetitions, assistance_level, notes, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, PROFILE_ID, input.skillSessionId, session.progression_id, input.holdSeconds, input.repetitions, input.assistanceLevel, input.notes.trim(), now);
        if (input.holdSeconds !== null) await this.upsertRecord(session.progression_id, 'hold_seconds', input.holdSeconds, id, now, true);
        if (input.repetitions !== null) await this.upsertRecord(session.progression_id, 'repetitions', input.repetitions, id, now, true);
        await this.upsertRecord(session.progression_id, 'assistance_level', input.assistanceLevel, id, now, false);
      });
    } catch (error) { throw new Error('Could not save this skill attempt.', { cause: error }); }
  }

  private async upsertRecord(progressionId: string, type: string, value: number, recordId: string, date: string, higherIsBetter: boolean): Promise<void> {
    const current = await this.db.getFirstAsync<{ value: number }>('SELECT value FROM skill_personal_records WHERE profile_id = ? AND progression_id = ? AND record_type = ?', PROFILE_ID, progressionId, type);
    if (current && (higherIsBetter ? value <= current.value : value >= current.value)) return;
    await this.db.runAsync(
      `INSERT INTO skill_personal_records (id, profile_id, progression_id, record_type, value, skill_record_id, achieved_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(profile_id, progression_id, record_type) DO UPDATE SET value = excluded.value, skill_record_id = excluded.skill_record_id, achieved_at = excluded.achieved_at, updated_at = CURRENT_TIMESTAMP`,
      createId('skill-pr'), PROFILE_ID, progressionId, type, value, recordId, date,
    );
  }

  async finishSession(skillSessionId: string, notes: string): Promise<void> {
    if (notes.length > 300) throw new Error('Notes must be 300 characters or fewer.');
    try {
      await this.db.withTransactionAsync(async () => {
        const row = await this.db.getFirstAsync<{ workout_session_id: string | null; owns_workout_session: number }>('SELECT workout_session_id, owns_workout_session FROM skill_sessions WHERE id = ? AND profile_id = ? AND ended_at IS NULL', skillSessionId, PROFILE_ID);
        if (!row) throw new Error('Active skill session not found.');
        const now = new Date().toISOString();
        await this.db.runAsync('UPDATE skill_sessions SET ended_at = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', now, notes.trim(), skillSessionId);
        if (row.workout_session_id && row.owns_workout_session === 1) {
          const workout = await this.db.getFirstAsync<{ status: string; resumed_at: string }>('SELECT status, resumed_at FROM workout_sessions WHERE id = ?', row.workout_session_id);
          const activeSeconds = workout?.status === 'active' ? Math.max(0, Math.floor((Date.parse(now) - Date.parse(workout.resumed_at)) / 1000)) : 0;
          await this.db.runAsync("UPDATE workout_sessions SET status = 'completed', ended_at = ?, elapsed_seconds = elapsed_seconds + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN ('active', 'paused')", now, activeSeconds, row.workout_session_id);
        }
      });
    } catch (error) { throw new Error('Could not finish skill training session.', { cause: error }); }
  }

  async completeProgression(progressionId: string): Promise<string | null> {
    const progression = await this.db.getFirstAsync<{ id: string; skill_id: string; difficulty_order: number }>('SELECT id, skill_id, difficulty_order FROM skill_progressions WHERE id = ?', progressionId);
    if (!progression) throw new Error('Skill progression not found.');
    const current = await this.db.getFirstAsync<{ progression_id: string }>("SELECT progression_id FROM user_skill_progress WHERE profile_id = ? AND skill_id = ? AND status = 'current'", PROFILE_ID, progression.skill_id);
    if (!current || current.progression_id !== progressionId) throw new Error('Only your current skill progression can be completed.');
    const readiness = await this.getReadiness(progressionId);
    if (!readiness.ready) throw new Error(`Readiness criteria not met: ${readiness.qualifying_sessions}/${readiness.required_sessions} qualifying sessions${readiness.missing_prerequisites.length ? `; prerequisite: ${readiness.missing_prerequisites.join(', ')}` : ''}.`);
    const next = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM skill_progressions WHERE skill_id = ? AND difficulty_order > ? ORDER BY difficulty_order LIMIT 1', progression.skill_id, progression.difficulty_order);
    const now = new Date().toISOString();
    try {
      await this.db.withTransactionAsync(async () => {
        await this.db.runAsync("UPDATE user_skill_progress SET status = 'completed', completed_at = ?, updated_at = CURRENT_TIMESTAMP WHERE profile_id = ? AND progression_id = ? AND status = 'current'", now, PROFILE_ID, progressionId);
        await this.db.runAsync("INSERT OR IGNORE INTO user_skill_progress (id, profile_id, skill_id, progression_id, status, started_at) VALUES (?, ?, ?, ?, 'completed', ?)", createId('skill-progress'), PROFILE_ID, progression.skill_id, progressionId, now);
        if (next) {
          await this.db.runAsync("INSERT OR IGNORE INTO user_skill_progress (id, profile_id, skill_id, progression_id, status, started_at) VALUES (?, ?, ?, ?, 'current', ?)", createId('skill-progress'), PROFILE_ID, progression.skill_id, next.id, now);
        }
      });
      return next?.id ?? null;
    } catch (error) { throw new Error('Could not update skill progression.', { cause: error }); }
  }

  async getAttempts(skillId?: string, limit = 30): Promise<SkillAttempt[]> {
    const clause = skillId ? 'AND ss.skill_id = ?' : '';
    const params: (string | number)[] = skillId ? [PROFILE_ID, skillId, limit] : [PROFILE_ID, limit];
    return this.db.getAllAsync<AttemptRow>(
      `SELECT sr.id, sr.skill_session_id, sr.progression_id, sr.hold_seconds, sr.repetitions, sr.assistance_level, sr.notes, sr.recorded_at, ss.started_at AS session_started_at
       FROM skill_records sr JOIN skill_sessions ss ON ss.id = sr.skill_session_id WHERE sr.profile_id = ? ${clause} ORDER BY sr.recorded_at DESC, sr.rowid DESC LIMIT ?`, ...params,
    );
  }

  async getDashboard(): Promise<SkillDashboard> {
    const skills = await this.getSkills();
    const endDay = localDateKey(new Date()); const startDay = shiftDateKey(endDay, -6);
    const week = await this.db.getFirstAsync<{ count: number }>('SELECT COUNT(DISTINCT training_day) AS count FROM skill_sessions WHERE profile_id = ? AND training_day BETWEEN ? AND ?', PROFILE_ID, startDay, endDay);
    const [recent_attempts, personal_records] = await Promise.all([
      this.getAttempts(undefined, 8),
      this.db.getAllAsync<SkillDashboard['personal_records'][number]>(
        `SELECT spr.progression_id, sp.name AS progression_name, s.name AS skill_name, spr.record_type, spr.value, spr.achieved_at
         FROM skill_personal_records spr JOIN skill_progressions sp ON sp.id = spr.progression_id JOIN skills s ON s.id = sp.skill_id
         WHERE spr.profile_id = ? ORDER BY spr.achieved_at DESC LIMIT 12`, PROFILE_ID,
      ),
    ]);
    return { skills, weekly_sessions: week?.count ?? 0, recent_attempts, personal_records };
  }
}
