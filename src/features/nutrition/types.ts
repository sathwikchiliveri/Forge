export const MEAL_CATEGORIES = ['Breakfast', 'Lunch', 'Evening snacks', 'Dinner'] as const;
export type MealCategory = (typeof MEAL_CATEGORIES)[number];
export type FoodCategory = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks' | 'Protein' | 'Fruit' | 'Dairy' | 'Other';

export type Nutrients = { calories: number; protein: number; carbs: number; fat: number; fiber: number | null };
export type ServingUnit = 'g' | 'ml' | 'piece' | 'cup' | 'slice' | 'serving';
export type ServingUnitOption = { unit: ServingUnit; gramsPerUnit: number; label: string };
export type Food = {
  id: string; name: string; brand: string | null; category: FoodCategory; calories: number;
  protein_g: number; carbs_g: number; fat_g: number; fiber_g: number | null;
  serving_label: string; serving_grams: number; source: string; is_custom: boolean;
  preparation_state: string; approximate: boolean;
};
export type FoodInput = Pick<Food, 'name' | 'category' | 'calories' | 'protein_g' | 'carbs_g' | 'fat_g' | 'fiber_g' | 'serving_label' | 'serving_grams' | 'preparation_state'>;
export type NutritionTarget = { calories: number; protein_g: number; carbs_g: number; fat_g: number; water_target_ml: number; effective_from: string };
export type FoodLog = { id: string; food_id: string; food_name: string; meal_category: MealCategory; quantity_grams: number | null; calories: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number | null; logged_at: string; snapshot_complete: boolean };
export type MealSummary = { category: MealCategory; foods: FoodLog[]; calories: number; protein_g: number; carbs_g: number; fat_g: number };
export type WaterLog = { id: string; quantity_ml: number; logged_at: string };
export type DailyNutrition = { date: string; target: NutritionTarget | null; consumed: { calories: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number }; meals: MealSummary[]; water_ml: number; water_logs: WaterLog[] };
export type WeeklyDay = { date: string; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; target_calories: number | null; has_logs: boolean };
export type WeeklyNutrition = { days: WeeklyDay[]; logged_days: number; average: { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null }; target_days: number; target_logged_days: number; consistency_percent: number | null };
