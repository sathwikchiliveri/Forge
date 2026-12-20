import type { Food, MealCategory } from '../types';
import type { PortionFood } from './portionEditor';
import type { RecognizedFoodItem } from './foodRecognition';
import { dateFromKey, localDateKey } from '@/src/utils/dates';

export type NutritionSnapshotInput = {
  calories: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
  fiberGrams: number | null;
};

export type MealLogFoodInput = {
  id: string;
  name: string;
  brand: string | null;
  catalogFoodId?: string;
  source: 'catalog' | 'manual' | 'photo-mock' | 'barcode-mock';
  quantityGrams: number;
  nutritionPer100g: NutritionSnapshotInput;
};

export function catalogFoodToReviewItem(food: Food, quantityGrams = food.serving_grams): RecognizedFoodItem {
  if (!Number.isFinite(quantityGrams) || quantityGrams <= 0) throw new Error('Food quantity must be greater than zero.');
  const scale = quantityGrams / 100;
  return {
    id: `catalog-${food.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: food.name,
    brand: food.brand ?? undefined,
    catalogFoodId: food.id,
    confidence: 0,
    servingSizeGrams: quantityGrams,
    calories: food.calories * scale,
    proteinGrams: food.protein_g * scale,
    carbohydrateGrams: food.carbs_g * scale,
    fatGrams: food.fat_g * scale,
    fiberGrams: food.fiber_g === null ? null : food.fiber_g * scale,
    thumbnailUri: null,
    source: 'catalog',
    servingUnits: [
      { unit: 'g', gramsPerUnit: 1, label: 'Grams' },
      { unit: 'serving', gramsPerUnit: food.serving_grams, label: food.serving_label },
    ],
  };
}

export function portionToMealLogInput(food: PortionFood): MealLogFoodInput {
  const source: MealLogFoodInput['source'] = food.source === 'mock' ? 'photo-mock'
    : food.source === 'barcode' ? 'barcode-mock'
      : food.source === 'catalog' ? 'catalog' : 'manual';
  return {
    id: food.id,
    name: food.name.trim(),
    brand: food.brand?.trim() || null,
    ...(food.catalogFoodId ? { catalogFoodId: food.catalogFoodId } : {}),
    source,
    quantityGrams: food.quantity * (food.servingUnits.find((unit) => unit.unit === food.unit)?.gramsPerUnit ?? 0),
    nutritionPer100g: {
      ...food.nutritionPer100g,
      fiberGrams: food.fiberGramsPer100g,
    },
  };
}

export function validMealCategory(value: string): value is MealCategory {
  return value === 'Breakfast' || value === 'Lunch' || value === 'Evening snacks' || value === 'Dinner';
}

export function isValidLocalNutritionDate(value: string): boolean {
  try { return /^\d{4}-\d{2}-\d{2}$/.test(value) && localDateKey(dateFromKey(value)) === value; }
  catch { return false; }
}
