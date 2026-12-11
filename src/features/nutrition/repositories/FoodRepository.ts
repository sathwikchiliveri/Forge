import { Repository } from '@/src/database/repositories/base';
import { createId } from '@/src/utils/id';
import { SEED_FOODS } from '../data/seedFoods';
import type { Food, FoodCategory, FoodInput } from '../types';

type FoodRow = Omit<Food, 'is_custom' | 'approximate'> & { is_custom: number; approximate: number };
const FOOD_COLUMNS = 'id, name, brand, category, calories, protein_g, carbs_g, fat_g, fiber_g, serving_label, serving_grams, source, is_custom, preparation_state, approximate';

function mapFood(row: FoodRow): Food {
  return { ...row, is_custom: row.is_custom === 1, approximate: row.approximate === 1 };
}

function validateFood(input: FoodInput): void {
  if (!input.name.trim()) throw new Error('Food name is required.');
  for (const field of ['calories', 'protein_g', 'carbs_g', 'fat_g', 'serving_grams'] as const) {
    const value = input[field];
    if (!Number.isFinite(value) || value < (field === 'serving_grams' ? Number.EPSILON : 0)) throw new Error(`${field.replace('_', ' ')} must be a valid non-negative number.`);
  }
  if (input.fiber_g !== null && (!Number.isFinite(input.fiber_g) || input.fiber_g < 0)) throw new Error('Fiber must be zero or greater.');
  if (!input.serving_label.trim() || !input.preparation_state.trim()) throw new Error('Serving and preparation details are required.');
  if (input.calories > 100_000 || input.serving_grams > 100_000) throw new Error('Food values are outside the supported range.');
}

export class FoodRepository extends Repository {
  async seedBuiltInFoods(): Promise<void> {
    try {
      await this.db.withTransactionAsync(async () => {
        for (const food of SEED_FOODS) {
          await this.db.runAsync(
            `INSERT OR IGNORE INTO foods (${FOOD_COLUMNS}) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1)`,
            food.id, food.name, food.category, food.calories, food.protein, food.carbs, food.fat, food.fiber,
            food.serving, food.grams, food.source, food.preparation,
          );
        }
      });
    } catch (error) {
      throw new Error('Could not load the offline food catalog.', { cause: error });
    }
  }

  async search(query = '', category?: FoodCategory): Promise<Food[]> {
    const pattern = `%${query.trim().replace(/[\\%_]/g, '\\$&')}%`;
    try {
      const rows = category
        ? await this.db.getAllAsync<FoodRow>(`SELECT ${FOOD_COLUMNS} FROM foods WHERE name LIKE ? ESCAPE '\\' AND category = ? COLLATE NOCASE ORDER BY is_custom DESC, name COLLATE NOCASE`, pattern, category)
        : await this.db.getAllAsync<FoodRow>(`SELECT ${FOOD_COLUMNS} FROM foods WHERE name LIKE ? ESCAPE '\\' ORDER BY is_custom DESC, name COLLATE NOCASE`, pattern);
      return rows.map(mapFood);
    } catch (error) {
      throw new Error('Could not search the food catalog.', { cause: error });
    }
  }

  async getById(id: string): Promise<Food | null> {
    const row = await this.db.getFirstAsync<FoodRow>(`SELECT ${FOOD_COLUMNS} FROM foods WHERE id = ?`, id);
    return row ? mapFood(row) : null;
  }

  async createCustom(input: FoodInput): Promise<Food> {
    validateFood(input);
    const id = createId('custom-food');
    try {
      await this.db.runAsync(
        `INSERT INTO foods (${FOOD_COLUMNS}) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'User-entered', 1, ?, 1)`,
        id, input.name.trim(), input.category, input.calories, input.protein_g, input.carbs_g, input.fat_g,
        input.fiber_g, input.serving_label.trim(), input.serving_grams, input.preparation_state.trim(),
      );
      const result = await this.getById(id);
      if (!result) throw new Error('Created food could not be loaded.');
      return result;
    } catch (error) {
      throw new Error('Could not create the custom food.', { cause: error });
    }
  }

  async updateCustom(id: string, input: FoodInput): Promise<void> {
    validateFood(input);
    try {
      const result = await this.db.runAsync(
        `UPDATE foods SET name = ?, category = ?, calories = ?, protein_g = ?, carbs_g = ?, fat_g = ?, fiber_g = ?, serving_label = ?, serving_grams = ?, preparation_state = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND is_custom = 1`,
        input.name.trim(), input.category, input.calories, input.protein_g, input.carbs_g, input.fat_g,
        input.fiber_g, input.serving_label.trim(), input.serving_grams, input.preparation_state.trim(), id,
      );
      if (result.changes === 0) throw new Error('Only user-created foods can be edited.');
    } catch (error) {
      if (error instanceof Error && error.message.includes('Only user-created')) throw error;
      throw new Error('Could not update the custom food.', { cause: error });
    }
  }

  async deleteCustom(id: string): Promise<void> {
    const food = await this.getById(id);
    if (!food) return;
    if (!food.is_custom) throw new Error('Built-in foods cannot be deleted.');
    try {
      const result = await this.db.runAsync('DELETE FROM foods WHERE id = ? AND is_custom = 1', id);
      if (result.changes === 0) return;
    } catch (error) {
      throw new Error('This food cannot be deleted because it is used by saved food logs.', { cause: error });
    }
  }
}

export type { FoodInput, FoodCategory };
