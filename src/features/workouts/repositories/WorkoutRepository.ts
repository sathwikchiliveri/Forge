import { Repository } from '@/src/database/repositories/base';
import { createId } from '@/src/utils/id';
import { SEED_EXERCISES } from '../data/seedExercises';
import type { Exercise, ExerciseFilter, ExerciseProgress, EquipmentGroup, ExerciseTrainingType, MuscleGroup, PersonalRecord, SessionExercise, TemplateExercise, TemplateExerciseInput, WorkoutHistoryItem, WorkoutSession, WorkoutTemplate, WorkoutSet } from '../types';

type ExerciseRow = { id: string; name: string; category: string; equipment: string | null; equipment_group: string; target_muscles: string; instructions: string; is_builtin: number; training_type?: ExerciseTrainingType | null };
type TemplateRow = { id: string; name: string; description: string; created_at: string; updated_at: string };
type SessionRow = Omit<WorkoutSession, 'exercises'>;
type SessionExerciseRow = { id: string; exercise_id: string; sort_order: number; target_sets: number; target_reps: number; target_weight_kg: number | null; target_hold_seconds: number | null; target_assistance_level: number; rest_seconds: number };
type SetRow = WorkoutSet;

function mapExercise(row: ExerciseRow): Exercise {
  return { ...row, training_type: row.training_type ?? 'repetitions', category: row.category as MuscleGroup, equipment_group: row.equipment_group as EquipmentGroup, target_muscles: row.target_muscles.split(',').map((value) => value.trim()).filter(Boolean), is_builtin: row.is_builtin === 1 };
}
function escapeLike(query: string): string { return query.replace(/[\\%_]/g, '\\$&'); }
function validatePrescription(item: TemplateExerciseInput): void {
  if (!item.exercise_id) throw new Error('Choose an exercise.');
  if (!Number.isInteger(item.target_sets) || item.target_sets < 1 || item.target_sets > 20) throw new Error('Sets must be between 1 and 20.');
  if (!Number.isInteger(item.target_reps) || item.target_reps < 1 || item.target_reps > 1000) throw new Error('Reps must be between 1 and 1000.');
  if (item.target_weight_kg !== null && (!Number.isFinite(item.target_weight_kg) || item.target_weight_kg < 0 || item.target_weight_kg > 2000)) throw new Error('Weight must be from 0 to 2,000 kg.');
  if (item.target_hold_seconds != null && (!Number.isFinite(item.target_hold_seconds) || item.target_hold_seconds < 1 || item.target_hold_seconds > 3600)) throw new Error('Target hold must be between 1 and 3,600 seconds.');
  if (item.target_assistance_level !== undefined && (!Number.isInteger(item.target_assistance_level) || item.target_assistance_level < 0 || item.target_assistance_level > 3)) throw new Error('Assistance level must be from 0 to 3.');
  if (!Number.isInteger(item.rest_seconds) || item.rest_seconds < 0 || item.rest_seconds > 3600) throw new Error('Rest must be between 0 and 3,600 seconds.');
}
function assertName(name: string): string { const trimmed = name.trim(); if (!trimmed || trimmed.length > 80) throw new Error('Workout name must be 1 to 80 characters.'); return trimmed; }

export class WorkoutRepository extends Repository {
  private async profileId(): Promise<string> {
    await this.db.runAsync("INSERT OR IGNORE INTO user_profiles (id, display_name) VALUES ('local-profile', NULL)");
    return 'local-profile';
  }

  async seedExercises(): Promise<void> {
    try {
      await this.db.withTransactionAsync(async () => {
        for (const exercise of SEED_EXERCISES) {
          await this.db.runAsync(
            `INSERT OR IGNORE INTO exercises (id, name, category, equipment, instructions, target_muscles, equipment_group, is_builtin)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
            exercise.id, exercise.name, exercise.muscle, exercise.equipment, exercise.instructions, exercise.targets, exercise.equipment,
          );
        }
      });
    } catch (error) { throw new Error('Could not prepare the offline exercise library.', { cause: error }); }
  }

  async searchExercises(filter: ExerciseFilter = {}): Promise<Exercise[]> {
    const clauses: string[] = [];
    const params: string[] = [];
    if (filter.query?.trim()) { clauses.push("(e.name LIKE ? ESCAPE '\\' OR e.target_muscles LIKE ? ESCAPE '\\')"); const needle = `%${escapeLike(filter.query.trim())}%`; params.push(needle, needle); }
    if (filter.muscle) { clauses.push('e.category = ?'); params.push(filter.muscle); }
    if (filter.equipment) { clauses.push('e.equipment_group = ?'); params.push(filter.equipment); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    try {
      const rows = await this.db.getAllAsync<ExerciseRow>(`SELECT e.id, e.name, e.category, e.equipment, e.equipment_group, e.target_muscles, e.instructions, e.is_builtin, d.training_type FROM exercises e LEFT JOIN calisthenics_exercise_details d ON d.exercise_id = e.id ${where} ORDER BY e.category, e.name COLLATE NOCASE`, ...params);
      return rows.map(mapExercise);
    } catch (error) { throw new Error('Could not search exercises.', { cause: error }); }
  }

  async getExercise(id: string): Promise<Exercise | null> {
    const row = await this.db.getFirstAsync<ExerciseRow>('SELECT e.id, e.name, e.category, e.equipment, e.equipment_group, e.target_muscles, e.instructions, e.is_builtin, d.training_type FROM exercises e LEFT JOIN calisthenics_exercise_details d ON d.exercise_id = e.id WHERE e.id = ?', id);
    return row ? mapExercise(row) : null;
  }

  async getTemplates(): Promise<WorkoutTemplate[]> {
    const profile = await this.profileId();
    const rows = await this.db.getAllAsync<TemplateRow>('SELECT id, name, description, created_at, updated_at FROM workout_templates WHERE profile_id = ? ORDER BY updated_at DESC', profile);
    return Promise.all(rows.map((row) => this.getTemplate(row.id).then((template) => template as WorkoutTemplate)));
  }

  async getTemplate(id: string): Promise<WorkoutTemplate | null> {
    const profile = await this.profileId();
    const row = await this.db.getFirstAsync<TemplateRow>('SELECT id, name, description, created_at, updated_at FROM workout_templates WHERE id = ? AND profile_id = ?', id, profile);
    if (!row) return null;
    const exercises = await this.db.getAllAsync<Omit<TemplateExercise, 'exercise'> & { exercise_id: string }>(
      'SELECT id, exercise_id, sort_order, target_sets, target_reps, target_weight_kg, target_hold_seconds, target_assistance_level, rest_seconds FROM template_exercises WHERE template_id = ? ORDER BY sort_order', row.id,
    );
    const mapped = await Promise.all(exercises.map(async (item) => ({ ...item, exercise: await this.getExercise(item.exercise_id) })));
    return { ...row, exercises: mapped.filter((item): item is TemplateExercise => item.exercise !== null) };
  }

  async createTemplate(name: string, description: string, exercises: TemplateExerciseInput[]): Promise<string> {
    const profile = await this.profileId(); const id = createId('template');
    const cleanName = assertName(name);
    exercises.forEach(validatePrescription);
    if (new Set(exercises.map((item) => item.exercise_id)).size !== exercises.length) throw new Error('Each exercise can appear only once in a workout.');
    try {
      await this.db.withTransactionAsync(async () => {
        await this.db.runAsync('INSERT INTO workout_templates (id, profile_id, name, description) VALUES (?, ?, ?, ?)', id, profile, cleanName, description.trim());
        await this.insertTemplateExercises(id, exercises);
      });
      return id;
    } catch (error) { throw new Error('Could not save workout template.', { cause: error }); }
  }

  async updateTemplate(id: string, name: string, description: string, exercises: TemplateExerciseInput[]): Promise<void> {
    const profile = await this.profileId();
    const cleanName = assertName(name); exercises.forEach(validatePrescription);
    if (new Set(exercises.map((item) => item.exercise_id)).size !== exercises.length) throw new Error('Each exercise can appear only once in a workout.');
    try {
      await this.db.withTransactionAsync(async () => {
        const result = await this.db.runAsync('UPDATE workout_templates SET name = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND profile_id = ?', cleanName, description.trim(), id, profile);
        if (!result.changes) throw new Error('Workout template not found.');
        await this.db.runAsync('DELETE FROM template_exercises WHERE template_id = ?', id);
        await this.insertTemplateExercises(id, exercises);
      });
    } catch (error) { if (error instanceof Error && error.message === 'Workout template not found.') throw error; throw new Error('Could not update workout template.', { cause: error }); }
  }

  private async insertTemplateExercises(templateId: string, exercises: TemplateExerciseInput[]): Promise<void> {
    for (const [sortOrder, item] of exercises.entries()) {
      await this.db.runAsync('INSERT INTO template_exercises (id, template_id, exercise_id, sort_order, target_sets, target_reps, target_weight_kg, target_hold_seconds, target_assistance_level, rest_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', createId('template-exercise'), templateId, item.exercise_id, sortOrder, item.target_sets, item.target_reps, item.target_weight_kg, item.target_hold_seconds ?? null, item.target_assistance_level ?? 0, item.rest_seconds);
    }
  }

  async duplicateTemplate(id: string): Promise<string> {
    const template = await this.getTemplate(id); if (!template) throw new Error('Workout template not found.');
    return this.createTemplate(`${template.name} copy`, template.description, template.exercises.map(({ exercise_id, target_sets, target_reps, target_weight_kg, target_hold_seconds, target_assistance_level, rest_seconds }) => ({ exercise_id, target_sets, target_reps, target_weight_kg, target_hold_seconds, target_assistance_level, rest_seconds })));
  }
  async deleteTemplate(id: string): Promise<void> {
    const profile = await this.profileId(); await this.db.runAsync('DELETE FROM workout_templates WHERE id = ? AND profile_id = ?', id, profile);
  }

  async getActiveSession(): Promise<WorkoutSession | null> {
    const profile = await this.profileId();
    const row = await this.db.getFirstAsync<SessionRow>("SELECT id, template_id, name, status, started_at, resumed_at, paused_at, ended_at, elapsed_seconds, rest_duration_seconds, rest_started_at, rest_remaining_seconds, notes FROM workout_sessions WHERE profile_id = ? AND status IN ('active', 'paused') ORDER BY started_at LIMIT 1", profile);
    return row ? this.loadSession(row) : null;
  }

  async startSession(templateId?: string): Promise<string> {
    const existing = await this.getActiveSession(); if (existing) return existing.id;
    const profile = await this.profileId(); const now = new Date().toISOString(); const id = createId('session');
    const template = templateId ? await this.getTemplate(templateId) : null;
    if (templateId && !template) throw new Error('Workout template not found.');
    try {
      await this.db.withTransactionAsync(async () => {
        await this.db.runAsync('INSERT INTO workout_sessions (id, profile_id, template_id, name, status, started_at, resumed_at, rest_duration_seconds) VALUES (?, ?, ?, ?, \'active\', ?, ?, 90)', id, profile, template?.id ?? null, template?.name ?? 'Quick workout', now, now);
        if (template) {
          for (const [order, item] of template.exercises.entries()) await this.addSessionExerciseInternal(id, item.exercise_id, { ...item, sort_order: order });
        }
      });
      return id;
    } catch (error) { throw new Error('Could not start workout.', { cause: error }); }
  }

  private async addSessionExerciseInternal(sessionId: string, exerciseId: string, prescription: { target_sets: number; target_reps: number; target_weight_kg: number | null; target_hold_seconds?: number | null; target_assistance_level?: number; rest_seconds: number; sort_order: number }): Promise<string> {
    const exerciseRow = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM exercises WHERE id = ?', exerciseId);
    if (!exerciseRow) throw new Error('Exercise was not found.');
    const sessionExerciseId = createId('session-exercise');
    await this.db.runAsync('INSERT INTO session_exercises (id, session_id, exercise_id, sort_order, target_sets, target_reps, target_weight_kg, target_hold_seconds, target_assistance_level, rest_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', sessionExerciseId, sessionId, exerciseId, prescription.sort_order, prescription.target_sets, prescription.target_reps, prescription.target_weight_kg, prescription.target_hold_seconds ?? null, prescription.target_assistance_level ?? 0, prescription.rest_seconds);
    for (let setNumber = 1; setNumber <= prescription.target_sets; setNumber += 1) await this.db.runAsync('INSERT INTO exercise_sets (id, session_exercise_id, set_number, reps, weight_kg, hold_seconds, assistance_level) VALUES (?, ?, ?, ?, ?, ?, ?)', createId('set'), sessionExerciseId, setNumber, prescription.target_hold_seconds == null ? prescription.target_reps : null, prescription.target_weight_kg, prescription.target_hold_seconds ?? null, prescription.target_assistance_level ?? 0);
    return sessionExerciseId;
  }

  async addExerciseToSession(sessionId: string, exerciseId: string, targetSets = 3, targetReps = 8, targetWeightKg: number | null = null, restSeconds = 90, targetHoldSeconds: number | null = null, targetAssistanceLevel = 0): Promise<void> {
    const prescription = { exercise_id: exerciseId, target_sets: targetSets, target_reps: targetReps, target_weight_kg: targetWeightKg, target_hold_seconds: targetHoldSeconds, target_assistance_level: targetAssistanceLevel, rest_seconds: restSeconds };
    validatePrescription(prescription);
    const row = await this.db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM session_exercises WHERE session_id = ?', sessionId);
    await this.addSessionExerciseInternal(sessionId, exerciseId, { ...prescription, sort_order: row?.count ?? 0 });
  }

  async removeSessionExercise(id: string): Promise<void> { await this.db.runAsync('DELETE FROM session_exercises WHERE id = ?', id); }
  async reorderSessionExercises(sessionId: string, orderedIds: string[]): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('UPDATE session_exercises SET sort_order = sort_order + 100000 WHERE session_id = ?', sessionId);
      for (const [index, id] of orderedIds.entries()) await this.db.runAsync('UPDATE session_exercises SET sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND session_id = ?', index, id, sessionId);
    });
  }

  private async loadSession(row: SessionRow): Promise<WorkoutSession> {
    const rows = await this.db.getAllAsync<SessionExerciseRow>('SELECT id, exercise_id, sort_order, target_sets, target_reps, target_weight_kg, target_hold_seconds, target_assistance_level, rest_seconds FROM session_exercises WHERE session_id = ? ORDER BY sort_order', row.id);
    const exercises: SessionExercise[] = [];
    for (const item of rows) {
      const [exercise, sets] = await Promise.all([
        this.getExercise(item.exercise_id),
        this.db.getAllAsync<SetRow>('SELECT id, set_number, reps, weight_kg, hold_seconds, assistance_level, completed_at FROM exercise_sets WHERE session_exercise_id = ? ORDER BY set_number', item.id),
      ]);
      if (exercise) exercises.push({ ...item, exercise, sets });
    }
    return { ...row, status: row.status as WorkoutSession['status'], exercises };
  }

  async updateSet(setId: string, reps: number | null, weightKg: number | null, completed: boolean, holdSeconds?: number | null, assistanceLevel?: number): Promise<void> {
    if (reps !== null && (!Number.isInteger(reps) || reps < 0 || reps > 1000)) throw new Error('Reps must be from 0 to 1,000.');
    if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 2000)) throw new Error('Weight must be from 0 to 2,000 kg.');
    if (holdSeconds !== undefined && holdSeconds !== null && (!Number.isFinite(holdSeconds) || holdSeconds < 0 || holdSeconds > 3600)) throw new Error('Hold must be from 0 to 3,600 seconds.');
    if (assistanceLevel !== undefined && (!Number.isInteger(assistanceLevel) || assistanceLevel < 0 || assistanceLevel > 3)) throw new Error('Assistance level must be from 0 to 3.');
    await this.db.runAsync('UPDATE exercise_sets SET reps = ?, weight_kg = ?, hold_seconds = CASE WHEN ? = 1 THEN ? ELSE hold_seconds END, assistance_level = CASE WHEN ? = 1 THEN ? ELSE assistance_level END, completed_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', reps, weightKg, Number(holdSeconds !== undefined), holdSeconds ?? null, Number(assistanceLevel !== undefined), assistanceLevel ?? null, completed ? new Date().toISOString() : null, setId);
  }

  async addSet(sessionExerciseId: string): Promise<void> {
    const row = await this.db.getFirstAsync<{ next_set: number; reps: number | null; weight_kg: number | null; hold_seconds: number | null; assistance_level: number }>('SELECT COALESCE(MAX(set_number), 0) + 1 AS next_set, MAX(reps) AS reps, MAX(weight_kg) AS weight_kg, MAX(hold_seconds) AS hold_seconds, MAX(assistance_level) AS assistance_level FROM exercise_sets WHERE session_exercise_id = ?', sessionExerciseId);
    await this.db.runAsync('INSERT INTO exercise_sets (id, session_exercise_id, set_number, reps, weight_kg, hold_seconds, assistance_level) VALUES (?, ?, ?, ?, ?, ?, ?)', createId('set'), sessionExerciseId, row?.next_set ?? 1, row?.reps ?? null, row?.weight_kg ?? null, row?.hold_seconds ?? null, row?.assistance_level ?? 0);
  }

  async pauseSession(sessionId: string): Promise<void> {
    const now = new Date();
    await this.db.withTransactionAsync(async () => {
      const row = await this.db.getFirstAsync<{ resumed_at: string; status: string }>('SELECT resumed_at, status FROM workout_sessions WHERE id = ?', sessionId);
      if (!row || row.status !== 'active') return;
      const elapsed = Math.max(0, Math.floor((now.getTime() - Date.parse(row.resumed_at)) / 1000));
      await this.db.runAsync("UPDATE workout_sessions SET status = 'paused', paused_at = ?, elapsed_seconds = elapsed_seconds + ?, rest_started_at = NULL, rest_remaining_seconds = CASE WHEN rest_started_at IS NULL THEN rest_remaining_seconds ELSE MAX(0, rest_remaining_seconds - CAST((julianday(?) - julianday(rest_started_at)) * 86400 AS INTEGER)) END, updated_at = CURRENT_TIMESTAMP WHERE id = ?", now.toISOString(), elapsed, now.toISOString(), sessionId);
    });
  }
  async resumeSession(sessionId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync("UPDATE workout_sessions SET status = 'active', resumed_at = ?, paused_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'paused'", now, sessionId);
  }
  async finishSession(sessionId: string): Promise<void> {
    const profile = await this.profileId(); const now = new Date();
    try {
      await this.db.withTransactionAsync(async () => {
        const row = await this.db.getFirstAsync<{ resumed_at: string; status: string }>('SELECT resumed_at, status FROM workout_sessions WHERE id = ? AND profile_id = ?', sessionId, profile);
        if (!row || row.status === 'completed') throw new Error('Active workout was not found.');
        const activeRemainder = row.status === 'active' ? Math.max(0, Math.floor((now.getTime() - Date.parse(row.resumed_at)) / 1000)) : 0;
        await this.db.runAsync("UPDATE workout_sessions SET status = 'completed', ended_at = ?, elapsed_seconds = elapsed_seconds + ?, rest_started_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?", now.toISOString(), activeRemainder, sessionId);
        const records = await this.db.getAllAsync<{ exercise_id: string; max_weight: number; max_reps: number }>(
          'SELECT se.exercise_id, MAX(es.weight_kg) AS max_weight, MAX(es.reps) AS max_reps FROM session_exercises se JOIN exercise_sets es ON es.session_exercise_id = se.id WHERE se.session_id = ? AND es.completed_at IS NOT NULL GROUP BY se.exercise_id', sessionId,
        );
        for (const record of records) {
          for (const [type, value] of [['max_weight', record.max_weight], ['max_reps', record.max_reps]] as const) {
            if (value === null) continue;
            await this.db.runAsync(
              `INSERT INTO personal_records (id, profile_id, exercise_id, record_type, value, session_id, achieved_at)
               VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(profile_id, exercise_id, record_type) DO UPDATE SET value = excluded.value, session_id = excluded.session_id, achieved_at = excluded.achieved_at, updated_at = CURRENT_TIMESTAMP
               WHERE excluded.value > personal_records.value`, createId('pr'), profile, record.exercise_id, type, value, sessionId, now.toISOString(),
            );
          }
        }
        await this.db.runAsync('UPDATE skill_sessions SET ended_at = ?, updated_at = CURRENT_TIMESTAMP WHERE workout_session_id = ? AND ended_at IS NULL', now.toISOString(), sessionId);
      });
    } catch (error) { if (error instanceof Error && error.message === 'Active workout was not found.') throw error; throw new Error('Could not finish workout.', { cause: error }); }
  }

  async setRestDuration(sessionId: string, seconds: number): Promise<void> {
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 3600) throw new Error('Rest interval must be between 0 and 3,600 seconds.');
    await this.db.runAsync('UPDATE workout_sessions SET rest_duration_seconds = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', seconds, sessionId);
  }
  async startRestTimer(sessionId: string, seconds?: number): Promise<void> {
    const session = await this.db.getFirstAsync<{ rest_duration_seconds: number }>('SELECT rest_duration_seconds FROM workout_sessions WHERE id = ?', sessionId);
    const duration = seconds ?? session?.rest_duration_seconds ?? 90;
    if (!Number.isInteger(duration) || duration < 0 || duration > 3600) throw new Error('Rest interval must be between 0 and 3,600 seconds.');
    const now = new Date().toISOString();
    await this.db.runAsync('UPDATE workout_sessions SET rest_started_at = ?, rest_remaining_seconds = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', now, duration, sessionId);
  }
  async pauseRestTimer(sessionId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync("UPDATE workout_sessions SET rest_remaining_seconds = CASE WHEN rest_started_at IS NULL THEN rest_remaining_seconds ELSE MAX(0, rest_remaining_seconds - CAST((julianday(?) - julianday(rest_started_at)) * 86400 AS INTEGER)) END, rest_started_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?", now, sessionId);
  }
  async skipRestTimer(sessionId: string): Promise<void> { await this.db.runAsync('UPDATE workout_sessions SET rest_started_at = NULL, rest_remaining_seconds = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', sessionId); }

  async getHistory(limit = 100): Promise<WorkoutHistoryItem[]> {
    const profile = await this.profileId();
    return this.db.getAllAsync<WorkoutHistoryItem>(
      `SELECT ws.id, ws.name, ws.started_at, ws.ended_at, ws.elapsed_seconds AS duration_seconds,
        COUNT(DISTINCT se.id) AS exercise_count, SUM(CASE WHEN es.completed_at IS NOT NULL THEN 1 ELSE 0 END) AS completed_sets,
        COALESCE(SUM(CASE WHEN es.completed_at IS NOT NULL THEN es.reps * es.weight_kg ELSE 0 END), 0) AS total_volume_kg
       FROM workout_sessions ws LEFT JOIN session_exercises se ON se.session_id = ws.id LEFT JOIN exercise_sets es ON es.session_exercise_id = se.id
       WHERE ws.profile_id = ? AND ws.status = 'completed' GROUP BY ws.id ORDER BY ws.started_at DESC LIMIT ?`, profile, limit,
    );
  }
  async getCompletedSession(id: string): Promise<WorkoutSession | null> {
    const profile = await this.profileId();
    const row = await this.db.getFirstAsync<SessionRow>("SELECT id, template_id, name, status, started_at, resumed_at, paused_at, ended_at, elapsed_seconds, rest_duration_seconds, rest_started_at, rest_remaining_seconds, notes FROM workout_sessions WHERE id = ? AND profile_id = ? AND status = 'completed'", id, profile);
    return row ? this.loadSession(row) : null;
  }
  async getProgress(exerciseId: string): Promise<ExerciseProgress[]> {
    const profile = await this.profileId();
    return this.db.getAllAsync<ExerciseProgress>(
      `SELECT ws.id AS session_id, ws.name AS session_name, ws.started_at AS date, MAX(es.weight_kg) AS max_weight_kg,
        MAX(es.reps) AS max_reps, COALESCE(SUM(es.reps * es.weight_kg), 0) AS total_volume_kg
       FROM workout_sessions ws JOIN session_exercises se ON se.session_id = ws.id JOIN exercise_sets es ON es.session_exercise_id = se.id
       WHERE ws.profile_id = ? AND ws.status = 'completed' AND se.exercise_id = ? AND es.completed_at IS NOT NULL
       GROUP BY ws.id ORDER BY ws.started_at DESC LIMIT 30`, profile, exerciseId,
    );
  }
  async getPersonalRecords(exerciseId?: string): Promise<PersonalRecord[]> {
    const profile = await this.profileId();
    const rows = exerciseId
      ? await this.db.getAllAsync<PersonalRecord>("SELECT pr.exercise_id, e.name AS exercise_name, pr.record_type, pr.value, pr.achieved_at FROM personal_records pr JOIN exercises e ON e.id = pr.exercise_id WHERE pr.profile_id = ? AND pr.exercise_id = ? ORDER BY pr.record_type", profile, exerciseId)
      : await this.db.getAllAsync<PersonalRecord>("SELECT pr.exercise_id, e.name AS exercise_name, pr.record_type, pr.value, pr.achieved_at FROM personal_records pr JOIN exercises e ON e.id = pr.exercise_id WHERE pr.profile_id = ? ORDER BY pr.achieved_at DESC", profile);
    return rows;
  }
}
