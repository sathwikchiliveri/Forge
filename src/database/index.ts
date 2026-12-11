import type { SQLiteDatabase } from 'expo-sqlite';
import { migrateDatabase } from './migrations';
import { FoodRepository } from '@/src/features/nutrition/repositories/FoodRepository';
import { NutritionRepository } from '@/src/features/nutrition/repositories/NutritionRepository';
export { Repository } from './repositories/base';

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await migrateDatabase(db);
  await new NutritionRepository(db).ensureLocalProfile();
  await new FoodRepository(db).seedBuiltInFoods();
}

