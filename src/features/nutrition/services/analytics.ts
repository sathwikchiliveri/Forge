import type { DailyNutrition, WeeklyDay, WeeklyNutrition } from '../types';
import { shiftDateKey } from '@/src/utils/dates';

export function buildWeeklyNutrition(days: DailyNutrition[]): WeeklyNutrition {
  const logged = days.filter((day) => day.meals.some((meal) => meal.foods.some((food) => food.snapshot_complete)));
  const chartDays: WeeklyDay[] = days.map((day) => {
    const hasLogs = day.meals.some((meal) => meal.foods.some((food) => food.snapshot_complete));
    const calories = hasLogs ? day.meals.reduce((sum, meal) => sum + meal.calories, 0) : null;
    const protein = hasLogs ? day.meals.reduce((sum, meal) => sum + meal.protein_g, 0) : null;
    const carbs = hasLogs ? day.meals.reduce((sum, meal) => sum + meal.carbs_g, 0) : null;
    const fat = hasLogs ? day.meals.reduce((sum, meal) => sum + meal.fat_g, 0) : null;
    return { date: day.date, calories, protein_g: protein, carbs_g: carbs, fat_g: fat, target_calories: day.target?.calories ?? null, has_logs: hasLogs };
  });
  const averageOf = (key: 'calories' | 'protein_g' | 'carbs_g' | 'fat_g'): number | null => {
    if (logged.length === 0) return null;
    return Math.round((logged.reduce((sum, day) => sum + day.meals.reduce((mealSum, meal) => mealSum + meal[key], 0), 0) / logged.length) * 10) / 10;
  };
  const daysWithTargets = logged.filter((day) => day.target !== null && day.target.calories > 0);
  const targetDays = daysWithTargets.filter((day) => {
    if (!day.target) return false;
    const calories = day.meals.reduce((sum, meal) => sum + meal.calories, 0);
    return calories >= day.target.calories * 0.9 && calories <= day.target.calories * 1.1;
  }).length;
  return {
    days: chartDays,
    logged_days: logged.length,
    average: { calories: averageOf('calories'), protein_g: averageOf('protein_g'), carbs_g: averageOf('carbs_g'), fat_g: averageOf('fat_g') },
    target_days: targetDays,
    target_logged_days: daysWithTargets.length,
    consistency_percent: daysWithTargets.length === 0 ? null : Math.round((targetDays / daysWithTargets.length) * 100),
  };
}

export function weekDateKeys(endDate: string): string[] {
  return Array.from({ length: 7 }, (_, index) => shiftDateKey(endDate, index - 6));
}
