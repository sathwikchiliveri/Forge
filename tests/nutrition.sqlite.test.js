const { DatabaseSync } = require('node:sqlite');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { afterEach, beforeEach, describe, expect, it } = require('@jest/globals');
const { migrateDatabase } = require('../src/database/migrations');
const { initializeDatabase } = require('../src/database');
const { FoodRepository } = require('../src/features/nutrition/repositories/FoodRepository');
const { NutritionRepository } = require('../src/features/nutrition/repositories/NutritionRepository');
const { calculateNutrition, progressPercent, remaining, validateQuantityGrams } = require('../src/features/nutrition/services/calculations');
const { buildWeeklyNutrition, weekDateKeys } = require('../src/features/nutrition/services/analytics');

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

const whiteRice = {
  id: 'rice-test', name: 'Test rice', brand: null, category: 'Lunch', calories: 130,
  protein_g: 2.7, carbs_g: 28.2, fat_g: 0.3, fiber_g: 0.4, serving_label: '1 bowl',
  serving_grams: 150, source: 'test', is_custom: false, preparation_state: 'cooked', approximate: false,
};
const date = '2026-12-06';
let native;
let adapter;
let foods;
let nutrition;

beforeEach(async () => {
  native = new DatabaseSync(':memory:');
  adapter = createAdapter(native);
  await migrateDatabase(adapter);
  nutrition = new NutritionRepository(adapter);
  foods = new FoodRepository(adapter);
  await nutrition.ensureLocalProfile();
  await foods.seedBuiltInFoods();
});

afterEach(() => { native?.close(); });

describe('nutrition calculations', () => {
  it('calculates 100g, 200g and fractional gram quantities with stable precision', () => {
    expect(calculateNutrition(whiteRice, 100)).toEqual({ calories: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4 });
    expect(calculateNutrition(whiteRice, 200)).toEqual({ calories: 260, protein: 5.4, carbs: 56.4, fat: 0.6, fiber: 0.8 });
    expect(calculateNutrition(whiteRice, 12.5)).toEqual({ calories: 16.3, protein: 0.34, carbs: 3.53, fat: 0.04, fiber: 0.05 });
  });

  it('rejects zero, negative, non-finite and unreasonable quantities', () => {
    for (const quantity of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 100_001]) {
      expect(() => validateQuantityGrams(quantity)).toThrow();
    }
  });

  it('clamps progress while retaining an over-target remainder', () => {
    expect(progressPercent(300, 200)).toBe(100);
    expect(remaining(200, 300)).toBe(-100);
  });
});

describe('food catalog and meal persistence', () => {
  it('initializes the local profile and seeds the offline catalog idempotently without setting targets', async () => {
    await initializeDatabase(adapter);
    await initializeDatabase(adapter);
    expect(native.prepare("SELECT COUNT(*) AS count FROM foods WHERE is_custom = 0").get().count).toBe(26);
    expect(native.prepare("SELECT id FROM user_profiles WHERE id = 'local-profile'").get().id).toBe('local-profile');
    expect(native.prepare('SELECT COUNT(*) AS count FROM nutrition_targets').get().count).toBe(0);
  });

  it('searches seeded foods, creates/edits custom foods and prevents built-in deletion', async () => {
    expect((await foods.search('idli')).some((food) => food.id === 'seed-idli')).toBe(true);
    const input = { name: 'Tofu test', category: 'Protein', calories: 120, protein_g: 13, carbs_g: 2, fat_g: 7, fiber_g: null, serving_label: '1 block', serving_grams: 100, preparation_state: 'as packaged' };
    const custom = await foods.createCustom(input);
    expect(custom.is_custom).toBe(true);
    await foods.updateCustom(custom.id, { ...input, name: 'Tofu revised', calories: 110 });
    expect((await foods.getById(custom.id)).name).toBe('Tofu revised');
    await expect(foods.deleteCustom('seed-idli')).rejects.toThrow('Built-in foods cannot be deleted.');
    await foods.deleteCustom(custom.id);
    expect(await foods.getById(custom.id)).toBeNull();
  });

  it('adds, edits, moves, totals and deletes food logs with nutrition snapshots', async () => {
    const food = await foods.getById('seed-rice-white');
    const id = await nutrition.addFoodLog(food, 'Lunch', 200, date);
    let day = await nutrition.getDay(date);
    expect(day.consumed.calories).toBe(260);
    expect(day.consumed.protein_g).toBe(5.4);
    expect(day.meals.find((meal) => meal.category === 'Lunch').foods).toHaveLength(1);
    await nutrition.updateFoodLog(id, 'Dinner', 100, date);
    day = await nutrition.getDay(date);
    expect(day.meals.find((meal) => meal.category === 'Lunch').calories).toBe(0);
    expect(day.meals.find((meal) => meal.category === 'Dinner').calories).toBe(130);
    await nutrition.deleteFoodLog(id);
    expect((await nutrition.getDay(date)).consumed.calories).toBe(0);
  });

  it('preserves logged nutrition snapshots after a custom food edit and blocks unsafe deletion', async () => {
    const input = { name: 'Custom bar', category: 'Snacks', calories: 400, protein_g: 20, carbs_g: 40, fat_g: 15, fiber_g: 5, serving_label: '1 bar', serving_grams: 50, preparation_state: 'ready to eat' };
    const custom = await foods.createCustom(input);
    await nutrition.addFoodLog(custom, 'Evening snacks', 50, date);
    await foods.updateCustom(custom.id, { ...input, name: 'Renamed bar', calories: 100 });
    const day = await nutrition.getDay(date);
    expect(day.consumed.calories).toBe(200);
    expect(day.meals.find((meal) => meal.category === 'Evening snacks').foods[0].food_name).toBe('Custom bar');
    await expect(foods.deleteCustom(custom.id)).rejects.toThrow('used by saved food logs');
  });
});

describe('targets and water tracking', () => {
  it('persists manually entered targets, water entries, edits, and deletes', async () => {
    await nutrition.setTargets({ calories: 2400, protein_g: 160, carbs_g: 300, fat_g: 80, water_target_ml: 2500 }, date);
    const first = await nutrition.addWater(250, date);
    const second = await nutrition.addWater(500, date);
    expect((await nutrition.getDay(date)).water_ml).toBe(750);
    await nutrition.updateWater(first, 300);
    expect((await nutrition.getDay(date)).water_ml).toBe(800);
    await nutrition.deleteWater(second);
    const day = await nutrition.getDay(date);
    expect(day.water_ml).toBe(300);
    expect(day.target).toMatchObject({ calories: 2400, protein_g: 160, carbs_g: 300, fat_g: 80, water_target_ml: 2500 });
    await nutrition.setTargets({ calories: 2500, protein_g: 170, carbs_g: 310, fat_g: 85, water_target_ml: 2600 }, date);
    expect((await nutrition.getDay(date)).target.calories).toBe(2500);
  });

  it('rejects empty or invalid targets and water values', async () => {
    await expect(nutrition.setTargets({ calories: 0, protein_g: 100, carbs_g: 100, fat_g: 50, water_target_ml: 2000 }, date)).rejects.toThrow();
    await expect(nutrition.addWater(-1, date)).rejects.toThrow();
    await expect(nutrition.updateWater('missing', 0)).rejects.toThrow();
  });
});

describe('history, analytics and persistence', () => {
  it('omits unlogged days from weekly averages and marks their trend values missing', async () => {
    const keys = weekDateKeys(date);
    const rice = await foods.getById('seed-rice-white');
    await nutrition.addFoodLog(rice, 'Lunch', 100, keys[0]);
    await nutrition.addFoodLog(rice, 'Dinner', 200, keys[2]);
    const summary = await nutrition.getWeek(date);
    expect(summary.logged_days).toBe(2);
    expect(summary.average.calories).toBe(195);
    expect(summary.days[0].has_logs).toBe(true);
    expect(summary.days[1].calories).toBeNull();
    expect(summary.consistency_percent).toBeNull();
    const withTarget = await nutrition.getDay(keys[0]);
    expect(withTarget.consumed.calories).toBe(130);
  });

  it('checks target consistency only on logged days that have a configured calorie target', async () => {
    const keys = weekDateKeys(date);
    const rice = await foods.getById('seed-rice-white');
    await nutrition.setTargets({ calories: 130, protein_g: 2.7, carbs_g: 28.2, fat_g: 0.3, water_target_ml: 2000 }, keys[0]);
    await nutrition.addFoodLog(rice, 'Lunch', 100, keys[0]);
    await nutrition.addFoodLog(rice, 'Lunch', 100, keys[1]);
    const summary = await nutrition.getWeek(date);
    expect(summary.logged_days).toBe(2);
    expect(summary.target_logged_days).toBe(2);
    expect(summary.target_days).toBe(2);
    expect(summary.consistency_percent).toBe(100);
  });

  it('reopens a database file without losing food, targets, logs, or water history', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'forge-nutrition-'));
    const file = join(folder, 'nutrition.db');
    native.close();
    native = new DatabaseSync(file);
    adapter = createAdapter(native);
    await migrateDatabase(adapter);
    nutrition = new NutritionRepository(adapter);
    foods = new FoodRepository(adapter);
    await nutrition.ensureLocalProfile();
    await foods.seedBuiltInFoods();
    await nutrition.setTargets({ calories: 2200, protein_g: 150, carbs_g: 250, fat_g: 70, water_target_ml: 2300 }, date);
    await nutrition.addFoodLog(await foods.getById('seed-banana'), 'Breakfast', 118, date);
    await nutrition.addWater(500, date);
    native.close();
    native = new DatabaseSync(file);
    adapter = createAdapter(native);
    await migrateDatabase(adapter);
    const reopened = new NutritionRepository(adapter);
    const day = await reopened.getDay(date);
    expect(day.consumed.calories).toBe(105);
    expect(day.water_ml).toBe(500);
    expect(day.target.calories).toBe(2200);
    expect((await new FoodRepository(adapter).search('banana')).length).toBeGreaterThan(0);
    native.close();
    rmSync(folder, { recursive: true, force: true });
    native = null;
  });

  it('uses local calendar arithmetic across month boundaries', () => {
    expect(weekDateKeys('2026-03-02')).toEqual(['2026-02-24', '2026-02-25', '2026-02-26', '2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
  });
});
