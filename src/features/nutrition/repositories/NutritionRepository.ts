import { Repository } from '@/src/database/repositories/base';
import { createId } from '@/src/utils/id';
import { MEAL_CATEGORIES, type DailyNutrition, type Food, type FoodLog, type MealCategory, type MealSummary, type NutritionTarget, type WaterLog } from '../types';
import { calculateNutrition, validateQuantityGrams } from '../services/calculations';
import { buildWeeklyNutrition, weekDateKeys } from '../services/analytics';
import { dateFromKey, localDateKey } from '@/src/utils/dates';
import type { MealLogFoodInput } from '../services/foodLogging';

type ProfileRow = { id: string };
type LoggedRow = { id: string; food_id: string; food_name: string; meal_category: string; quantity_grams: number | null; calories_snapshot: number; protein_g_snapshot: number; carbs_g_snapshot: number; fat_g_snapshot: number; fiber_g_snapshot: number | null; logged_at: string; snapshot_complete: number };

function normalizeMeal(value: string): MealCategory {
  const found = MEAL_CATEGORIES.find((meal) => meal.toLowerCase() === value.toLowerCase());
  return found ?? 'Breakfast';
}

function mapLog(row: LoggedRow): FoodLog {
  return {
    id: row.id, food_id: row.food_id, food_name: row.food_name, meal_category: normalizeMeal(row.meal_category),
    quantity_grams: row.quantity_grams, calories: row.calories_snapshot, protein_g: row.protein_g_snapshot,
    carbs_g: row.carbs_g_snapshot, fat_g: row.fat_g_snapshot, fiber_g: row.fiber_g_snapshot,
    logged_at: row.logged_at, snapshot_complete: row.snapshot_complete === 1,
  };
}

function sumMeal(category: MealCategory, foods: FoodLog[]): MealSummary {
  const valid = foods.filter((food) => food.snapshot_complete);
  return {
    category, foods,
    calories: valid.reduce((sum, food) => sum + food.calories, 0),
    protein_g: valid.reduce((sum, food) => sum + food.protein_g, 0),
    carbs_g: valid.reduce((sum, food) => sum + food.carbs_g, 0),
    fat_g: valid.reduce((sum, food) => sum + food.fat_g, 0),
  };
}

function validateTargets(input: Omit<NutritionTarget, 'effective_from'>): void {
  for (const [name, value] of Object.entries(input)) {
    if (!Number.isFinite(value) || value <= 0 || value > 100_000) throw new Error(`${name.replaceAll('_', ' ')} must be greater than zero.`);
  }
}

function validateLocalDate(date: string): void {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || localDateKey(dateFromKey(date)) !== date) throw new Error('Invalid local calendar date.');
  } catch (error) {
    throw new Error('Enter a valid local calendar date.', { cause: error });
  }
}

function validateMealFood(food: MealLogFoodInput): void {
  if (!food.name.trim()) throw new Error('Food name is required.');
  validateQuantityGrams(food.quantityGrams);
  for (const [name, value] of Object.entries(food.nutritionPer100g)) {
    if (value === null && name === 'fiberGrams') continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100_000) {
      throw new Error(`${name.replace('Grams', '').replace(/([A-Z])/g, ' $1')} must be a valid non-negative number.`);
    }
  }
  if (!food.id.trim()) throw new Error('Food item identifier is required.');
}

export class NutritionRepository extends Repository {
  async ensureLocalProfile(): Promise<string> {
    try {
      await this.db.runAsync("INSERT OR IGNORE INTO user_profiles (id, display_name) VALUES ('local-profile', NULL)");
      const profile = await this.db.getFirstAsync<ProfileRow>("SELECT id FROM user_profiles WHERE id = 'local-profile'");
      if (!profile) throw new Error('Local profile could not be initialized.');
      return profile.id;
    } catch (error) {
      throw new Error('Could not prepare the local nutrition profile.', { cause: error });
    }
  }

  async setTargets(input: Omit<NutritionTarget, 'effective_from'>, effectiveFrom: string): Promise<void> {
    validateTargets(input);
    const profileId = await this.ensureLocalProfile();
    const id = createId('target');
    try {
      await this.db.withTransactionAsync(async () => {
        await this.db.runAsync('DELETE FROM nutrition_targets WHERE profile_id = ? AND effective_from = ?', profileId, effectiveFrom);
        await this.db.runAsync(
          `INSERT INTO nutrition_targets (id, profile_id, calories, protein_g, carbs_g, fat_g, water_target_ml, effective_from)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          id, profileId, input.calories, input.protein_g, input.carbs_g, input.fat_g, input.water_target_ml, effectiveFrom,
        );
      });
    } catch (error) {
      throw new Error('Could not save nutrition targets.', { cause: error });
    }
  }

  async getTarget(date: string): Promise<NutritionTarget | null> {
    const profileId = await this.ensureLocalProfile();
    const row = await this.db.getFirstAsync<NutritionTarget>(
      `SELECT calories, protein_g, carbs_g, fat_g, water_target_ml, effective_from
       FROM nutrition_targets WHERE profile_id = ? AND effective_from <= ? ORDER BY effective_from DESC, created_at DESC LIMIT 1`, profileId, date,
    );
    return row ?? null;
  }

  async addFoodLog(food: Food, category: MealCategory, quantityGrams: number, date: string): Promise<string> {
    validateQuantityGrams(quantityGrams);
    const profileId = await this.ensureLocalProfile();
    const now = new Date().toISOString();
    const logId = createId('food-log');
    try {
      await this.db.withTransactionAsync(async () => {
        const savedFood = await this.db.getFirstAsync<Pick<Food, 'name' | 'calories' | 'protein_g' | 'carbs_g' | 'fat_g' | 'fiber_g'>>(
          'SELECT name, calories, protein_g, carbs_g, fat_g, fiber_g FROM foods WHERE id = ?', food.id,
        );
        if (!savedFood) throw new Error('This food is no longer available.');
        const nutrients = calculateNutrition(savedFood, quantityGrams);
        let meal = await this.db.getFirstAsync<{ id: string }>(
          'SELECT id FROM meals WHERE profile_id = ? AND name = ? COLLATE NOCASE AND local_date = ? ORDER BY created_at LIMIT 1',
          profileId, category, date,
        );
        if (!meal) {
          const mealId = createId('meal');
          await this.db.runAsync(
            'INSERT INTO meals (id, profile_id, name, logged_at, local_date) VALUES (?, ?, ?, ?, ?)',
            mealId, profileId, category, now, date,
          );
          meal = { id: mealId };
        }
        await this.db.runAsync(
          `INSERT INTO food_logs (id, meal_id, food_id, quantity, quantity_grams, food_name_snapshot, calories_snapshot, protein_g_snapshot, carbs_g_snapshot, fat_g_snapshot, fiber_g_snapshot, logged_at, local_date, snapshot_complete)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          logId, meal.id, food.id, quantityGrams, quantityGrams, savedFood.name, nutrients.calories, nutrients.protein, nutrients.carbs,
          nutrients.fat, nutrients.fiber, now, date,
        );
      });
      return logId;
    } catch (error) {
      throw new Error('Could not save this food log.', { cause: error });
    }
  }

  async updateFoodLog(id: string, category: MealCategory, quantityGrams: number, date: string): Promise<void> {
    validateQuantityGrams(quantityGrams);
    validateLocalDate(date);
    const profileId = await this.ensureLocalProfile();
    try {
      await this.db.withTransactionAsync(async () => {
        const existing = await this.db.getFirstAsync<{ food_id: string }>(
          `SELECT fl.food_id FROM food_logs fl JOIN meals m ON m.id = fl.meal_id WHERE fl.id = ? AND m.profile_id = ?`, id, profileId,
        );
        if (!existing) throw new Error('Food log not found.');
        const food = await this.db.getFirstAsync<Food>(
          'SELECT id, name, brand, category, calories, protein_g, carbs_g, fat_g, fiber_g, serving_label, serving_grams, source, is_custom = 1 AS is_custom, preparation_state, approximate = 1 AS approximate FROM foods WHERE id = ?', existing.food_id,
        );
        if (!food) throw new Error('The logged food no longer exists.');
        const nutrients = calculateNutrition(food, quantityGrams);
        let meal = await this.db.getFirstAsync<{ id: string }>(
          'SELECT id FROM meals WHERE profile_id = ? AND name = ? COLLATE NOCASE AND local_date = ? ORDER BY created_at LIMIT 1', profileId, category, date,
        );
        const now = new Date().toISOString();
        if (!meal) {
          const mealId = createId('meal');
          await this.db.runAsync('INSERT INTO meals (id, profile_id, name, logged_at, local_date) VALUES (?, ?, ?, ?, ?)', mealId, profileId, category, now, date);
          meal = { id: mealId };
        }
        await this.db.runAsync(
          `UPDATE food_logs SET meal_id = ?, quantity = ?, quantity_grams = ?, food_name_snapshot = ?, calories_snapshot = ?, protein_g_snapshot = ?, carbs_g_snapshot = ?, fat_g_snapshot = ?, fiber_g_snapshot = ?, logged_at = ?, local_date = ?, snapshot_complete = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          meal.id, quantityGrams, quantityGrams, food.name, nutrients.calories, nutrients.protein, nutrients.carbs, nutrients.fat, nutrients.fiber, now, date, id,
        );
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Food log not found.') throw error;
      throw new Error('Could not update this food log.', { cause: error });
    }
  }

  async deleteFoodLog(id: string): Promise<void> {
    const profileId = await this.ensureLocalProfile();
    await this.db.withTransactionAsync(async () => {
      const meal = await this.db.getFirstAsync<{ meal_id: string }>('SELECT meal_id FROM food_logs WHERE id = ? AND meal_id IN (SELECT id FROM meals WHERE profile_id = ?)', id, profileId);
      if (!meal) return;
      await this.db.runAsync('DELETE FROM food_logs WHERE id = ?', id);
      await this.db.runAsync('DELETE FROM meals WHERE id = ? AND NOT EXISTS (SELECT 1 FROM food_logs WHERE meal_id = ?)', meal.meal_id, meal.meal_id);
    });
  }

  async saveMealLogs(input: { category: MealCategory; date: string; submissionId: string; foods: readonly MealLogFoodInput[] }): Promise<{ logIds: string[]; duplicate: boolean }> {
    if (!MEAL_CATEGORIES.includes(input.category)) throw new Error('Choose a valid meal category.');
    validateLocalDate(input.date);
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(input.submissionId)) throw new Error('Meal submission identifier is invalid.');
    if (input.foods.length === 0 || input.foods.length > 100) throw new Error('Add between 1 and 100 food items.');
    input.foods.forEach(validateMealFood);
    const profileId = await this.ensureLocalProfile();
    const logIds = input.foods.map((_, index) => `foodlog_${input.submissionId}_${index}`);
    try {
      let duplicate = false;
      await this.db.withTransactionAsync(async () => {
        const placeholders = logIds.map(() => '?').join(', ');
        const existing = await this.db.getAllAsync<{ id: string }>(`SELECT id FROM food_logs WHERE id IN (${placeholders})`, ...logIds);
        if (existing.length === logIds.length) { duplicate = true; return; }
        if (existing.length > 0) throw new Error('Meal submission is incomplete; no additional items were saved.');

        const now = new Date().toISOString();
        let meal = await this.db.getFirstAsync<{ id: string }>(
          'SELECT id FROM meals WHERE profile_id = ? AND name = ? COLLATE NOCASE AND local_date = ? ORDER BY created_at LIMIT 1',
          profileId, input.category, input.date,
        );
        if (!meal) {
          const mealId = createId('meal');
          await this.db.runAsync('INSERT INTO meals (id, profile_id, name, logged_at, local_date) VALUES (?, ?, ?, ?, ?)', mealId, profileId, input.category, now, input.date);
          meal = { id: mealId };
        }

        for (const [index, item] of input.foods.entries()) {
          let foodId = item.catalogFoodId;
          if (foodId) {
            const saved = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM foods WHERE id = ?', foodId);
            if (!saved) throw new Error('A selected catalog food is no longer available.');
          } else {
            foodId = createId('logged-food');
            await this.db.runAsync(
              `INSERT INTO foods (id, name, brand, category, calories, protein_g, carbs_g, fat_g, fiber_g, serving_label, serving_grams, source, is_custom, preparation_state, approximate)
               VALUES (?, ?, ?, 'Other', ?, ?, ?, ?, ?, '100 g', 100, ?, 1, 'as logged', ?)` ,
              foodId, item.name.trim(), item.brand, item.nutritionPer100g.calories, item.nutritionPer100g.proteinGrams,
              item.nutritionPer100g.carbohydrateGrams, item.nutritionPer100g.fatGrams, item.nutritionPer100g.fiberGrams,
              item.source === 'photo-mock' ? 'Photo estimate (development mock)' : item.source === 'barcode-mock' ? 'Barcode fixture (development mock)' : item.source === 'manual' ? 'User entered' : 'User catalog',
              item.source === 'photo-mock' || item.source === 'barcode-mock' ? 1 : 0,
            );
          }
          const snapshot = calculateNutrition({
            calories: item.nutritionPer100g.calories, protein_g: item.nutritionPer100g.proteinGrams,
            carbs_g: item.nutritionPer100g.carbohydrateGrams, fat_g: item.nutritionPer100g.fatGrams,
            fiber_g: item.nutritionPer100g.fiberGrams,
          }, item.quantityGrams);
          await this.db.runAsync(
            `INSERT INTO food_logs (id, meal_id, food_id, quantity, quantity_grams, food_name_snapshot, calories_snapshot, protein_g_snapshot, carbs_g_snapshot, fat_g_snapshot, fiber_g_snapshot, logged_at, local_date, snapshot_complete)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)` ,
            logIds[index], meal.id, foodId, item.quantityGrams, item.quantityGrams, item.name.trim(), snapshot.calories,
            snapshot.protein, snapshot.carbs, snapshot.fat, snapshot.fiber, now, input.date,
          );
        }
      });
      return { logIds, duplicate };
    } catch (error) {
      if (error instanceof Error && (error.message.includes('selected catalog food') || error.message.includes('submission is incomplete'))) throw error;
      throw new Error('Could not save this meal. No food items were added.', { cause: error });
    }
  }

  async updateFoodLogSnapshot(input: { id: string; category: MealCategory; date: string; food: MealLogFoodInput }): Promise<void> {
    validateLocalDate(input.date);
    validateMealFood(input.food);
    if (!MEAL_CATEGORIES.includes(input.category)) throw new Error('Choose a valid meal category.');
    const profileId = await this.ensureLocalProfile();
    try {
      await this.db.withTransactionAsync(async () => {
        const existing = await this.db.getFirstAsync<{ meal_id: string; food_id: string }>(
          'SELECT fl.meal_id, fl.food_id FROM food_logs fl JOIN meals m ON m.id = fl.meal_id WHERE fl.id = ? AND m.profile_id = ?', input.id, profileId,
        );
        if (!existing) throw new Error('Food log not found.');
        let meal = await this.db.getFirstAsync<{ id: string }>(
          'SELECT id FROM meals WHERE profile_id = ? AND name = ? COLLATE NOCASE AND local_date = ? ORDER BY created_at LIMIT 1', profileId, input.category, input.date,
        );
        const now = new Date().toISOString();
        if (!meal) {
          const mealId = createId('meal');
          await this.db.runAsync('INSERT INTO meals (id, profile_id, name, logged_at, local_date) VALUES (?, ?, ?, ?, ?)', mealId, profileId, input.category, now, input.date);
          meal = { id: mealId };
        }
        const nutrients = calculateNutrition({
          calories: input.food.nutritionPer100g.calories, protein_g: input.food.nutritionPer100g.proteinGrams,
          carbs_g: input.food.nutritionPer100g.carbohydrateGrams, fat_g: input.food.nutritionPer100g.fatGrams,
          fiber_g: input.food.nutritionPer100g.fiberGrams,
        }, input.food.quantityGrams);
        await this.db.runAsync(
          `UPDATE food_logs SET meal_id = ?, quantity = ?, quantity_grams = ?, food_name_snapshot = ?, calories_snapshot = ?, protein_g_snapshot = ?, carbs_g_snapshot = ?, fat_g_snapshot = ?, fiber_g_snapshot = ?, logged_at = ?, local_date = ?, snapshot_complete = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          meal.id, input.food.quantityGrams, input.food.quantityGrams, input.food.name.trim(), nutrients.calories, nutrients.protein, nutrients.carbs, nutrients.fat, nutrients.fiber, now, input.date, input.id,
        );
        if (meal.id !== existing.meal_id) await this.db.runAsync('DELETE FROM meals WHERE id = ? AND NOT EXISTS (SELECT 1 FROM food_logs WHERE meal_id = ?)', existing.meal_id, existing.meal_id);
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Food log not found.') throw error;
      throw new Error('Could not update this food log.', { cause: error });
    }
  }

  async moveMealCategory(date: string, from: MealCategory, to: MealCategory): Promise<void> {
    validateLocalDate(date);
    if (!MEAL_CATEGORIES.includes(from) || !MEAL_CATEGORIES.includes(to)) throw new Error('Choose a valid meal category.');
    if (from === to) return;
    const profileId = await this.ensureLocalProfile();
    await this.db.withTransactionAsync(async () => {
      const source = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM meals WHERE profile_id = ? AND name = ? COLLATE NOCASE AND local_date = ?', profileId, from, date);
      if (!source) return;
      const target = await this.db.getFirstAsync<{ id: string }>('SELECT id FROM meals WHERE profile_id = ? AND name = ? COLLATE NOCASE AND local_date = ?', profileId, to, date);
      if (target) {
        await this.db.runAsync('UPDATE food_logs SET meal_id = ?, updated_at = CURRENT_TIMESTAMP WHERE meal_id = ?', target.id, source.id);
        await this.db.runAsync('DELETE FROM meals WHERE id = ?', source.id);
      } else await this.db.runAsync('UPDATE meals SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', to, source.id);
    });
  }

  async deleteMeal(date: string, category: MealCategory): Promise<void> {
    validateLocalDate(date);
    if (!MEAL_CATEGORIES.includes(category)) throw new Error('Choose a valid meal category.');
    const profileId = await this.ensureLocalProfile();
    await this.db.runAsync('DELETE FROM meals WHERE profile_id = ? AND name = ? COLLATE NOCASE AND local_date = ?', profileId, category, date);
  }

  async addWater(quantityMl: number, date: string): Promise<string> {
    if (!Number.isFinite(quantityMl) || quantityMl <= 0 || quantityMl > 20_000) throw new Error('Enter water between 1 and 20,000 ml.');
    const profileId = await this.ensureLocalProfile();
    const id = createId('water');
    const now = new Date().toISOString();
    await this.db.runAsync(
      'INSERT INTO water_logs (id, profile_id, quantity_ml, logged_at, local_date) VALUES (?, ?, ?, ?, ?)', id, profileId, quantityMl, now, date,
    );
    return id;
  }

  async updateWater(id: string, quantityMl: number): Promise<void> {
    if (!Number.isFinite(quantityMl) || quantityMl <= 0 || quantityMl > 20_000) throw new Error('Enter water between 1 and 20,000 ml.');
    const profileId = await this.ensureLocalProfile();
    await this.db.runAsync('UPDATE water_logs SET quantity_ml = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND profile_id = ?', quantityMl, id, profileId);
  }

  async deleteWater(id: string): Promise<void> {
    const profileId = await this.ensureLocalProfile();
    await this.db.runAsync('DELETE FROM water_logs WHERE id = ? AND profile_id = ?', id, profileId);
  }

  async getDay(date: string): Promise<DailyNutrition> {
    const profileId = await this.ensureLocalProfile();
    const rows = await this.db.getAllAsync<LoggedRow>(
      `SELECT fl.id, fl.food_id, COALESCE(NULLIF(fl.food_name_snapshot, ''), f.name) AS food_name, m.name AS meal_category, fl.quantity_grams,
        fl.calories_snapshot, fl.protein_g_snapshot, fl.carbs_g_snapshot, fl.fat_g_snapshot, fl.fiber_g_snapshot,
        fl.logged_at, fl.snapshot_complete
       FROM food_logs fl JOIN meals m ON m.id = fl.meal_id JOIN foods f ON f.id = fl.food_id
       WHERE m.profile_id = ? AND fl.local_date = ? ORDER BY fl.logged_at, f.name COLLATE NOCASE`, profileId, date,
    );
    const logs = rows.map(mapLog);
    const meals = MEAL_CATEGORIES.map((category) => sumMeal(category, logs.filter((log) => log.meal_category === category)));
    const valid = logs.filter((log) => log.snapshot_complete);
    const waterRows = await this.db.getAllAsync<WaterLog>('SELECT id, quantity_ml, logged_at FROM water_logs WHERE profile_id = ? AND local_date = ? ORDER BY logged_at', profileId, date);
    return {
      date,
      target: await this.getTarget(date),
      consumed: {
        calories: valid.reduce((sum, log) => sum + log.calories, 0),
        protein_g: valid.reduce((sum, log) => sum + log.protein_g, 0),
        carbs_g: valid.reduce((sum, log) => sum + log.carbs_g, 0),
        fat_g: valid.reduce((sum, log) => sum + log.fat_g, 0),
        fiber_g: valid.reduce((sum, log) => sum + (log.fiber_g ?? 0), 0),
      },
      meals,
      water_ml: waterRows.reduce((sum, log) => sum + log.quantity_ml, 0),
      water_logs: waterRows,
    };
  }

  async getWeek(endDate: string) {
    const days = await Promise.all(weekDateKeys(endDate).map((date) => this.getDay(date)));
    return buildWeeklyNutrition(days);
  }
}
