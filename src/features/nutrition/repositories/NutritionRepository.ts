import { Repository } from '@/src/database/repositories/base';
import { createId } from '@/src/utils/id';
import { MEAL_CATEGORIES, type DailyNutrition, type Food, type FoodLog, type MealCategory, type MealSummary, type NutritionTarget, type WaterLog } from '../types';
import { calculateNutrition, validateQuantityGrams } from '../services/calculations';
import { buildWeeklyNutrition, weekDateKeys } from '../services/analytics';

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
    await this.db.runAsync('DELETE FROM food_logs WHERE id = ? AND meal_id IN (SELECT id FROM meals WHERE profile_id = ?)', id, profileId);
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
