const { DatabaseSync } = require('node:sqlite');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { initializeDatabase } = require('../src/database');
const { CalisthenicsRepository } = require('../src/features/calisthenics/repositories/CalisthenicsRepository');
const { WorkoutRepository } = require('../src/features/workouts/repositories/WorkoutRepository');
const { localDateKey } = require('../src/utils/dates');

function adapterFor(native) {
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
  adapter = adapterFor(native);
  await initializeDatabase(adapter);
  repo = new CalisthenicsRepository(adapter);
});
afterEach(() => native?.close());

describe('offline calisthenics engine', () => {
  it('searches the curated exercise library by name and movement category', async () => {
    expect((await repo.searchExercises('strict push')).map((item) => item.id)).toContain('cal-pushup');
    expect((await repo.searchExercises('', 'static_skill')).map((item) => item.id)).toContain('cal-tuck-planche');
    const handstand = (await repo.searchExercises('wall handstand'))[0];
    expect(handstand).toMatchObject({ difficulty: 'intermediate', training_type: 'timed_hold', movement_type: 'static_skill' });
  });

  it('exposes ordered pathways and keeps advanced levels locked until prerequisites complete', async () => {
    const pathway = await repo.getPathway('planche');
    expect(pathway.map((item) => item.id)).toEqual(['planche-1', 'planche-2', 'planche-3', 'planche-4']);
    expect(pathway[0].status).toBe('available');
    expect(pathway[1].status).toBe('locked');
    await expect(repo.completeProgression('planche-2')).rejects.toThrow();
  });

  it('seeds and traverses all six skill pathways with ordered stages', async () => {
    const dashboard = await repo.getDashboard();
    expect(dashboard.skills.map((skill) => skill.id).sort()).toEqual(['back-lever', 'front-lever', 'handstand', 'l-sit', 'muscle-up', 'planche']);
    for (const skill of dashboard.skills) {
      const path = await repo.getPathway(skill.id);
      expect(path.length).toBeGreaterThanOrEqual(3);
      expect(path.map((item) => item.difficulty_order)).toEqual(path.map((_, index) => index + 1));
      expect(path[0].status).toBe('available');
      expect(path.slice(1).every((item) => item.status === 'locked')).toBe(true);
    }
  });

  it('records repetitions, updates repetition and assistance records, and validates inputs', async () => {
    const training = await repo.beginSession('muscle-up');
    await repo.recordAttempt({ skillSessionId: training.skillSessionId, holdSeconds: null, repetitions: 3, assistanceLevel: 2, notes: 'banded set' });
    await repo.recordAttempt({ skillSessionId: training.skillSessionId, holdSeconds: null, repetitions: 5, assistanceLevel: 1, notes: 'less assistance' });
    await expect(repo.recordAttempt({ skillSessionId: training.skillSessionId, holdSeconds: null, repetitions: 2.5, assistanceLevel: 0, notes: '' })).rejects.toThrow(/whole number/);
    await expect(repo.recordAttempt({ skillSessionId: training.skillSessionId, holdSeconds: null, repetitions: 6, assistanceLevel: 4, notes: '' })).rejects.toThrow(/assistance/);
    await expect(repo.recordAttempt({ skillSessionId: training.skillSessionId, holdSeconds: null, repetitions: -1, assistanceLevel: 0, notes: '' })).rejects.toThrow(/repetitions/);
    const dashboard = await repo.getDashboard();
    expect(dashboard.personal_records).toEqual(expect.arrayContaining([
      expect.objectContaining({ progression_id: 'muscle-up-1', record_type: 'repetitions', value: 5 }),
      expect.objectContaining({ progression_id: 'muscle-up-1', record_type: 'assistance_level', value: 1 }),
    ]));
  });

  it('counts local calendar days correctly across midnight and daylight-saving transitions', async () => {
    const testTimezone = 'America/New_York';
    const springInstants = ['2026-03-08T04:59:00.000Z', '2026-03-08T05:01:00.000Z', '2026-03-08T07:00:00.000Z'];
    expect(springInstants.map((instant) => localDateKey(new Date(instant), testTimezone))).toEqual(['2026-03-07', '2026-03-08', '2026-03-08']);
    for (const instant of springInstants) await saveHistoricalQualifyingAttempt('planche', instant, testTimezone);
    expect(await repo.getReadiness('planche-1')).toMatchObject({ qualifying_sessions: 2, ready: false });

    const fallInstants = ['2026-11-01T03:59:00.000Z', '2026-11-01T05:30:00.000Z', '2026-11-01T06:30:00.000Z'];
    expect(fallInstants.map((instant) => localDateKey(new Date(instant), testTimezone))).toEqual(['2026-10-31', '2026-11-01', '2026-11-01']);
    await saveHistoricalQualifyingAttempt('front-lever', fallInstants[0], testTimezone);
    await saveHistoricalQualifyingAttempt('front-lever', fallInstants[1], testTimezone);
    await saveHistoricalQualifyingAttempt('front-lever', fallInstants[2], testTimezone);
    expect(await repo.getReadiness('front-lever-1')).toMatchObject({ qualifying_sessions: 2, ready: false });
  });

  async function saveHistoricalQualifyingAttempt(skillId, instant, timeZone) {
    const session = await repo.beginSession(skillId);
    const startedAt = new Date(instant);
    native.prepare('UPDATE skill_sessions SET started_at = ?, training_day = ? WHERE id = ?').run(instant, localDateKey(startedAt, timeZone), session.skillSessionId);
    await repo.recordAttempt({ skillSessionId: session.skillSessionId, holdSeconds: 22, repetitions: null, assistanceLevel: 0, notes: '' });
    await repo.finishSession(session.skillSessionId, 'Timezone boundary test');
  }

  it('requires at least two qualifying sessions in both repository validation and SQLite', async () => {
    await expect(repo.updateReadinessCriteria('planche-1', 20, 0, 1)).rejects.toThrow(/between 2/);
    expect(() => native.prepare("UPDATE skill_progressions SET qualifying_sessions = 1 WHERE id = 'planche-1'").run()).toThrow(/at least two/);
    await expect(repo.completeProgression('planche-1')).rejects.toThrow(/current skill progression/);
  });

  it('records holds, repetitions, assistance, and updates personal records', async () => {
    const training = await repo.beginSession('front-lever');
    await repo.recordAttempt({ skillSessionId: training.skillSessionId, holdSeconds: 12, repetitions: null, assistanceLevel: 1, notes: 'clean tuck' });
    await repo.recordAttempt({ skillSessionId: training.skillSessionId, holdSeconds: 15, repetitions: null, assistanceLevel: 0, notes: '' });
    const dashboard = await repo.getDashboard();
    expect(dashboard.personal_records).toEqual(expect.arrayContaining([
      expect.objectContaining({ progression_id: 'front-lever-1', record_type: 'hold_seconds', value: 15 }),
      expect.objectContaining({ progression_id: 'front-lever-1', record_type: 'assistance_level', value: 0 }),
    ]));
    expect((await repo.getAttempts('front-lever')).map((item) => item.hold_seconds)).toEqual([15, 12]);
  });

  it('requires qualifying performance on separate days and explicit level completion', async () => {
    const progressionId = 'planche-1';
    let finalSessionId = '';
    for (const dayOffset of [3, 2, 1]) {
      const session = await repo.beginSession('planche');
      finalSessionId = session.skillSessionId;
      await repo.recordAttempt({ skillSessionId: session.skillSessionId, holdSeconds: 22, repetitions: null, assistanceLevel: 0, notes: '' });
      const date = new Date(Date.now() - dayOffset * 86_400_000).toISOString();
      native.prepare('UPDATE skill_sessions SET started_at = ?, training_day = ? WHERE id = ?').run(date, localDateKey(new Date(date)), session.skillSessionId);
      await repo.finishSession(session.skillSessionId, 'Good control');
    }
    const ready = await repo.getReadiness(progressionId);
    expect(ready).toMatchObject({ ready: true, qualifying_sessions: 3, required_sessions: 3 });
    expect(native.prepare("SELECT progression_id FROM user_skill_progress WHERE skill_id = 'planche' AND status = 'current'").get()?.progression_id).toBe(progressionId);
    await repo.completeProgression(progressionId);
    const path = await repo.getPathway('planche');
    expect(path.find((item) => item.id === progressionId).status).toBe('completed');
    expect(path.find((item) => item.id === 'planche-2').status).toBe('current');
    expect(await repo.getActiveSession('planche')).toBeNull();
    expect(finalSessionId).toBeTruthy();
  });

  it('preserves skill records across repository re-creation', async () => {
    const session = await repo.beginSession('l-sit');
    await repo.recordAttempt({ skillSessionId: session.skillSessionId, holdSeconds: 18, repetitions: null, assistanceLevel: 0, notes: 'restarted safely' });
    repo = new CalisthenicsRepository(adapter);
    expect((await repo.getAttempts('l-sit')).map((item) => item.notes)).toEqual(['restarted safely']);
  });

  it('restores skill attempts after closing and reopening the SQLite database', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'forge-skills-'));
    let persisted;
    let reopened;
    try {
      persisted = new DatabaseSync(join(folder, 'forge.db'));
      const persistedAdapter = adapterFor(persisted);
      await initializeDatabase(persistedAdapter);
      const firstRepo = new CalisthenicsRepository(persistedAdapter);
      const workouts = new WorkoutRepository(persistedAdapter);
      const templateId = await workouts.createTemplate('Restartable calisthenics', '', [
        { exercise_id: 'cal-tuck-planche', target_sets: 1, target_reps: 1, target_weight_kg: null, target_hold_seconds: 12, target_assistance_level: 1, rest_seconds: 90 },
        { exercise_id: 'cal-assisted-pullup', target_sets: 1, target_reps: 5, target_weight_kg: null, target_assistance_level: 2, rest_seconds: 90 },
        { exercise_id: 'cal-weighted-dip', target_sets: 1, target_reps: 6, target_weight_kg: 10, target_assistance_level: 0, rest_seconds: 90 },
      ]);
      await workouts.startSession(templateId);
      const workout = await workouts.getActiveSession();
      await workouts.updateSet(workout.exercises[0].sets[0].id, null, null, true, 18, 1);
      await workouts.updateSet(workout.exercises[1].sets[0].id, 7, null, true, null, 2);
      await workouts.updateSet(workout.exercises[2].sets[0].id, 6, 15, true, null, 0);
      const session = await firstRepo.beginSession('muscle-up');
      await firstRepo.recordAttempt({ skillSessionId: session.skillSessionId, holdSeconds: null, repetitions: 7, assistanceLevel: 1, notes: 'saved before restart' });
      persisted.close(); persisted = null;

      reopened = new DatabaseSync(join(folder, 'forge.db'));
      const reopenedAdapter = adapterFor(reopened);
      await initializeDatabase(reopenedAdapter);
      const restored = new CalisthenicsRepository(reopenedAdapter);
      expect((await restored.getAttempts('muscle-up')).map((item) => item)).toEqual(expect.arrayContaining([expect.objectContaining({ repetitions: 7, assistance_level: 1, notes: 'saved before restart' })]));
      expect((await restored.getDashboard()).personal_records).toEqual(expect.arrayContaining([
        expect.objectContaining({ progression_id: 'muscle-up-1', record_type: 'repetitions', value: 7 }),
        expect.objectContaining({ progression_id: 'muscle-up-1', record_type: 'assistance_level', value: 1 }),
      ]));
      const restoredWorkout = await new WorkoutRepository(reopenedAdapter).getActiveSession();
      expect(restoredWorkout.exercises.map((exercise) => exercise.sets[0])).toEqual([
        expect.objectContaining({ hold_seconds: 18, assistance_level: 1, completed_at: expect.any(String) }),
        expect.objectContaining({ reps: 7, assistance_level: 2, completed_at: expect.any(String) }),
        expect.objectContaining({ reps: 6, weight_kg: 15, assistance_level: 0, completed_at: expect.any(String) }),
      ]);
    } finally {
      if (reopened) reopened.close();
      if (persisted) persisted.close();
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('uses the shared exercise catalog and links skill practice to an existing workout', async () => {
    const workouts = new WorkoutRepository(adapter);
    const templateId = await workouts.createTemplate('Calisthenics basics', 'Bodyweight fundamentals', [
      { exercise_id: 'cal-pushup', target_sets: 3, target_reps: 8, target_weight_kg: null, rest_seconds: 60 },
    ]);
    expect((await workouts.getTemplate(templateId)).exercises[0].exercise.name).toBe('Strict push-up');
    const workoutId = await workouts.startSession(templateId);
    const skill = await repo.beginSession('planche');
    expect(skill.workoutSessionId).toBe(workoutId);
    await repo.finishSession(skill.skillSessionId, 'Skill attempts complete');
    expect(native.prepare('SELECT status FROM workout_sessions WHERE id = ?').get(workoutId).status).toBe('active');
  });
});
