const { DatabaseSync } = require('node:sqlite');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { initializeDatabase } = require('../src/database');
const { WorkoutRepository } = require('../src/features/workouts/repositories/WorkoutRepository');
const { compareExerciseSessions, remainingRestSeconds } = require('../src/features/workouts/services/progression');

function createAdapter(native) {
  return {
    execAsync: async (sql) => native.exec(sql),
    getFirstAsync: async (sql, ...params) => native.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql, ...params) => native.prepare(sql).all(...params),
    runAsync: async (sql, ...params) => native.prepare(sql).run(...params),
    withTransactionAsync: async (operation) => {
      native.exec('BEGIN');
      try { await operation(); native.exec('COMMIT'); }
      catch (error) { native.exec('ROLLBACK'); throw error; }
    },
  };
}

let native;
let adapter;
let repo;
beforeEach(async () => {
  native = new DatabaseSync(':memory:');
  adapter = createAdapter(native);
  await initializeDatabase(adapter);
  repo = new WorkoutRepository(adapter);
});
afterEach(() => native?.close());

describe('offline workout engine', () => {
  it('compares session progression and calculates a rest countdown with a zero floor', () => {
    const previous = { max_weight_kg: 40, max_reps: 8, total_volume_kg: 640 };
    const current = { max_weight_kg: 45, max_reps: 9, total_volume_kg: 810 };
    expect(compareExerciseSessions(current, previous)).toEqual({ weight_delta_kg: 5, reps_delta: 1, volume_delta_kg: 170 });
    const startedAt = '2026-12-15T12:00:00.000Z';
    expect(remainingRestSeconds(90, startedAt, Date.parse(startedAt) + 30_000)).toBe(60);
    expect(remainingRestSeconds(90, startedAt, Date.parse(startedAt) + 120_000)).toBe(0);
    expect(remainingRestSeconds(25, null, Date.parse(startedAt))).toBe(25);
  });

  it('searches exercises by name, muscle group, and equipment', async () => {
    expect((await repo.searchExercises({ query: 'push-up' })).map((item) => item.id)).toContain('ex-push-up');
    expect((await repo.searchExercises({ muscle: 'Legs', equipment: 'barbells' })).map((item) => item.id)).toContain('ex-deadlift');
    expect(await repo.searchExercises({ muscle: 'Core', equipment: 'machines' })).toHaveLength(1);
  });

  it('creates, edits, reorders, and duplicates workout templates with their targets', async () => {
    const id = await repo.createTemplate('Upper day', 'Push and pull', [
      { exercise_id: 'ex-push-up', target_sets: 4, target_reps: 10, target_weight_kg: null, rest_seconds: 60 },
      { exercise_id: 'ex-db-row', target_sets: 3, target_reps: 8, target_weight_kg: 20, rest_seconds: 90 },
    ]);
    let template = await repo.getTemplate(id);
    expect(template.exercises.map((item) => item.exercise.id)).toEqual(['ex-push-up', 'ex-db-row']);
    await repo.updateTemplate(id, 'Upper strength', 'Updated', [
      { exercise_id: 'ex-db-row', target_sets: 5, target_reps: 6, target_weight_kg: 25, rest_seconds: 120 },
      { exercise_id: 'ex-push-up', target_sets: 3, target_reps: 12, target_weight_kg: 5, rest_seconds: 45 },
    ]);
    template = await repo.getTemplate(id);
    expect(template.name).toBe('Upper strength');
    expect(template.exercises[0].target_weight_kg).toBe(25);
    const duplicate = await repo.getTemplate(await repo.duplicateTemplate(id));
    expect(duplicate.name).toBe('Upper strength copy');
    expect(duplicate.exercises.map((item) => item.exercise.id)).toEqual(['ex-db-row', 'ex-push-up']);
  });

  it('persists repetitions, timed holds, weight, and assistance through shared workout sets', async () => {
    const templateId = await repo.createTemplate('Mixed calisthenics', '', [
      { exercise_id: 'cal-tuck-planche', target_sets: 2, target_reps: 1, target_weight_kg: null, target_hold_seconds: 12, target_assistance_level: 1, rest_seconds: 90 },
      { exercise_id: 'cal-assisted-pullup', target_sets: 2, target_reps: 5, target_weight_kg: null, target_assistance_level: 2, rest_seconds: 90 },
      { exercise_id: 'cal-weighted-dip', target_sets: 2, target_reps: 6, target_weight_kg: 10, target_assistance_level: 0, rest_seconds: 120 },
    ]);
    const template = await repo.getTemplate(templateId);
    expect(template.exercises.map((item) => item.exercise.training_type)).toEqual(['timed_hold', 'assisted_movement', 'repetitions']);
    expect(template.exercises[0].target_hold_seconds).toBe(12);
    expect(template.exercises[1].target_assistance_level).toBe(2);
    const sessionId = await repo.startSession(templateId);
    let session = await repo.getActiveSession();
    expect(session.id).toBe(sessionId);
    expect(session.exercises[0].sets[0]).toMatchObject({ reps: null, hold_seconds: 12, assistance_level: 1 });
    expect(session.exercises[1].sets[0]).toMatchObject({ reps: 5, hold_seconds: null, assistance_level: 2 });
    expect(session.exercises[2].sets[0]).toMatchObject({ reps: 6, weight_kg: 10, assistance_level: 0 });
    const holdSet = session.exercises[0].sets[0];
    await repo.updateSet(holdSet.id, null, null, true, 18, 0);
    session = await repo.getActiveSession();
    expect(session.exercises[0].sets[0]).toMatchObject({ reps: null, hold_seconds: 18, assistance_level: 0, completed_at: expect.any(String) });
    await expect(repo.updateSet(holdSet.id, null, null, false, 3601, 0)).rejects.toThrow(/Hold/);
    await expect(repo.updateSet(holdSet.id, null, null, false, 10, 4)).rejects.toThrow(/Assistance/);
  });

  it('persists sets, pause/resume, rest timer, completion history and progressive records', async () => {
    const templateId = await repo.createTemplate('Leg strength', '', [
      { exercise_id: 'ex-squat', target_sets: 2, target_reps: 8, target_weight_kg: 40, rest_seconds: 75 },
    ]);
    const sessionId = await repo.startSession(templateId);
    let session = await repo.getActiveSession();
    expect(session.exercises[0].sets).toHaveLength(2);
    const firstSet = session.exercises[0].sets[0];
    await repo.updateSet(firstSet.id, 8, 45, true);
    await repo.addSet(session.exercises[0].id);
    await repo.setRestDuration(sessionId, 60);
    await repo.startRestTimer(sessionId);
    session = await repo.getActiveSession();
    expect(session.rest_started_at).not.toBeNull();
    await repo.pauseRestTimer(sessionId);
    await repo.startRestTimer(sessionId, 20);
    await repo.skipRestTimer(sessionId);
    await repo.pauseSession(sessionId);
    expect((await repo.getActiveSession()).status).toBe('paused');
    await repo.resumeSession(sessionId);
    await repo.updateSet(session.exercises[0].sets[1].id, 7, 50, true);
    await repo.finishSession(sessionId);
    expect(await repo.getActiveSession()).toBeNull();
    const history = await repo.getHistory();
    expect(history[0].completed_sets).toBe(2);
    expect((await repo.getCompletedSession(sessionId)).exercises[0].sets).toHaveLength(3);
    expect(await repo.getPersonalRecords('ex-squat')).toEqual(expect.arrayContaining([
      expect.objectContaining({ record_type: 'max_weight', value: 50 }),
      expect.objectContaining({ record_type: 'max_reps', value: 8 }),
    ]));
    expect((await repo.getProgress('ex-squat'))[0].total_volume_kg).toBe(710);
  });

  it('restores an in-progress session after closing and reopening the SQLite file', async () => {
    native.close(); native = null;
    const directory = mkdtempSync(join(tmpdir(), 'forge-workout-'));
    const path = join(directory, 'forge.db');
    try {
      native = new DatabaseSync(path); adapter = createAdapter(native);
      await initializeDatabase(adapter); repo = new WorkoutRepository(adapter);
      const id = await repo.startSession();
      await repo.addExerciseToSession(id, 'ex-bench-press');
      const set = (await repo.getActiveSession()).exercises[0].sets[0];
      await repo.updateSet(set.id, 6, 60, false);
      native.close(); native = null;
      native = new DatabaseSync(path); adapter = createAdapter(native); repo = new WorkoutRepository(adapter);
      await initializeDatabase(adapter);
      const restored = await repo.getActiveSession();
      expect(restored.id).toBe(id);
      expect(restored.exercises[0].sets[0]).toMatchObject({ reps: 6, weight_kg: 60, completed_at: null });
    } finally {
      if (native) { native.close(); native = null; }
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
