import type { Food, Nutrients } from '../types';

function round(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

export function validateQuantityGrams(value: number): number {
  if (!Number.isFinite(value) || value <= 0 || value > 100_000) {
    throw new Error('Enter a quantity greater than 0 g and no more than 100,000 g.');
  }
  return value;
}

export function calculateNutrition(food: Pick<Food, 'calories' | 'protein_g' | 'carbs_g' | 'fat_g' | 'fiber_g'>, quantityGrams: number): Nutrients {
  const grams = validateQuantityGrams(quantityGrams);
  const factor = grams / 100;
  return {
    calories: round(food.calories * factor, 1),
    protein: round(food.protein_g * factor, 2),
    carbs: round(food.carbs_g * factor, 2),
    fat: round(food.fat_g * factor, 2),
    fiber: food.fiber_g === null ? null : round(food.fiber_g * factor, 2),
  };
}

export function progressPercent(consumed: number, target: number): number {
  if (!Number.isFinite(consumed) || !Number.isFinite(target) || target <= 0) return 0;
  return Math.min(100, Math.max(0, round((consumed / target) * 100, 1)));
}

export function remaining(target: number, consumed: number): number {
  return round(target - consumed, 1);
}
