import type { MealCategory, ServingUnit, ServingUnitOption } from '../types';
import type { RecognizedFoodItem } from './foodRecognition';

export type NutritionPer100g = { calories: number; proteinGrams: number; carbohydrateGrams: number; fatGrams: number };
export type PortionSnapshot = { name: string; quantity: number; unit: ServingUnit; nutritionPer100g: NutritionPer100g };
export type PortionFood = {
  id: string;
  name: string;
  source: 'mock' | 'manual' | 'barcode';
  brand?: string;
  catalogFoodId?: string;
  existingLogId?: string;
  confidence: number | null;
  thumbnailUri: string | null;
  quantity: number;
  unit: ServingUnit;
  servingUnits: ServingUnitOption[];
  nutritionPer100g: NutritionPer100g;
  fiberGramsPer100g: number | null;
  recognizedSnapshot: PortionSnapshot;
};
export type PortionNutrition = NutritionPer100g & { weightGrams: number };
export type PortionCalculation = { valid: true; nutrition: PortionNutrition } | { valid: false; error: string };
export type MealNutritionSummary = NutritionPer100g & { itemCount: number; invalidItemCount: number };
export type FoodLoggingDraft = {
  imageUri: string | null;
  mealCategory: MealCategory;
  foods: (PortionFood & { weightGrams: number; nutrients: NutritionPer100g })[];
  totals: NutritionPer100g;
};

const gramUnit: ServingUnitOption = { unit: 'g', gramsPerUnit: 1, label: 'Grams' };
const ZERO_NUTRITION: NutritionPer100g = { calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0 };

function validNutritionValue(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function normalizeServingUnits(options: ServingUnitOption[] | undefined): ServingUnitOption[] {
  const valid = (options ?? []).filter((option) => Number.isFinite(option.gramsPerUnit) && option.gramsPerUnit > 0);
  const unique = new Map<ServingUnit, ServingUnitOption>([[gramUnit.unit, gramUnit]]);
  for (const option of valid) {
    if (option.unit !== 'g') unique.set(option.unit, option);
  }
  return Array.from(unique.values());
}

export function createPortionFood(item: RecognizedFoodItem): PortionFood {
  const servingGrams = Number.isFinite(item.servingSizeGrams) && item.servingSizeGrams > 0 ? item.servingSizeGrams : 100;
  const nutritionPer100g = {
    calories: validNutritionValue(item.calories / servingGrams * 100),
    proteinGrams: validNutritionValue(item.proteinGrams / servingGrams * 100),
    carbohydrateGrams: validNutritionValue(item.carbohydrateGrams / servingGrams * 100),
    fatGrams: validNutritionValue(item.fatGrams / servingGrams * 100),
  };
  const portion: PortionFood = {
    id: item.id,
    name: item.name,
    brand: item.brand,
    catalogFoodId: item.catalogFoodId,
    existingLogId: item.existingLogId,
    source: item.source,
    confidence: item.source === 'mock' && Number.isFinite(item.confidence) ? item.confidence : null,
    thumbnailUri: item.thumbnailUri,
    quantity: servingGrams,
    unit: 'g',
    servingUnits: normalizeServingUnits(item.servingUnits),
    nutritionPer100g,
    fiberGramsPer100g: item.fiberGrams === undefined || item.fiberGrams === null ? null : validNutritionValue(item.fiberGrams / servingGrams * 100),
    recognizedSnapshot: { name: item.name, quantity: servingGrams, unit: 'g', nutritionPer100g: { ...nutritionPer100g } },
  };
  return portion;
}

export function createManualPortionFood(id: string): PortionFood {
  const portion: PortionFood = {
    id, name: '', source: 'manual', confidence: null, thumbnailUri: null, quantity: 100, unit: 'g',
    servingUnits: [gramUnit], nutritionPer100g: { ...ZERO_NUTRITION }, fiberGramsPer100g: null,
    recognizedSnapshot: { name: '', quantity: 100, unit: 'g', nutritionPer100g: { ...ZERO_NUTRITION } },
  };
  return portion;
}

export function calculatePortionNutrition(food: PortionFood): PortionCalculation {
  if (!Number.isFinite(food.quantity) || food.quantity <= 0) return { valid: false, error: 'Enter a quantity greater than zero.' };
  const nutritionValues = Object.values(food.nutritionPer100g);
  if (nutritionValues.some((value) => !Number.isFinite(value) || value < 0)) return { valid: false, error: 'Nutrition values per 100 g must be zero or more.' };
  const serving = food.servingUnits.find((option) => option.unit === food.unit);
  if (!serving || !Number.isFinite(serving.gramsPerUnit) || serving.gramsPerUnit <= 0) return { valid: false, error: 'Choose a supported serving unit.' };
  const weightGrams = food.quantity * serving.gramsPerUnit;
  if (!Number.isFinite(weightGrams) || weightGrams <= 0) return { valid: false, error: 'The calculated food weight is invalid.' };
  const scale = weightGrams / 100;
  return {
    valid: true,
    nutrition: {
      weightGrams: roundNutritionValue(weightGrams),
      calories: roundNutritionValue(food.nutritionPer100g.calories * scale),
      proteinGrams: roundNutritionValue(food.nutritionPer100g.proteinGrams * scale),
      carbohydrateGrams: roundNutritionValue(food.nutritionPer100g.carbohydrateGrams * scale),
      fatGrams: roundNutritionValue(food.nutritionPer100g.fatGrams * scale),
    },
  };
}

export function summarizePortions(foods: readonly PortionFood[]): MealNutritionSummary {
  const summary: MealNutritionSummary = { ...ZERO_NUTRITION, itemCount: foods.length, invalidItemCount: 0 };
  for (const food of foods) {
    const calculation = calculatePortionNutrition(food);
    if (!calculation.valid) { summary.invalidItemCount += 1; continue; }
    summary.calories += calculation.nutrition.calories;
    summary.proteinGrams += calculation.nutrition.proteinGrams;
    summary.carbohydrateGrams += calculation.nutrition.carbohydrateGrams;
    summary.fatGrams += calculation.nutrition.fatGrams;
  }
  summary.calories = roundNutritionValue(summary.calories);
  summary.proteinGrams = roundNutritionValue(summary.proteinGrams);
  summary.carbohydrateGrams = roundNutritionValue(summary.carbohydrateGrams);
  summary.fatGrams = roundNutritionValue(summary.fatGrams);
  return summary;
}

export function removePortionFood(foods: readonly PortionFood[], id: string): PortionFood[] {
  return foods.filter((food) => food.id !== id);
}

export function changeServingUnit(food: PortionFood, nextUnit: ServingUnit): PortionFood {
  const current = food.servingUnits.find((option) => option.unit === food.unit);
  const next = food.servingUnits.find((option) => option.unit === nextUnit);
  if (!current || !next) return food;
  const equivalentWeight = food.quantity * current.gramsPerUnit;
  return { ...food, unit: nextUnit, quantity: roundNutritionValue(equivalentWeight / next.gramsPerUnit) };
}

export function adjustPortionQuantity(food: PortionFood, direction: -1 | 1): PortionFood {
  const step = food.unit === 'g' || food.unit === 'ml' ? 10 : food.unit === 'cup' ? 0.25 : 1;
  return { ...food, quantity: roundNutritionValue(Math.max(0, food.quantity + step * direction)) };
}

export function restoreRecognizedPortion(food: PortionFood): PortionFood {
  const snapshot = food.recognizedSnapshot;
  return { ...food, name: snapshot.name, quantity: snapshot.quantity, unit: snapshot.unit, nutritionPer100g: { ...snapshot.nutritionPer100g } };
}

export function validatePortionFood(food: PortionFood): string | null {
  if (!food.name.trim()) return 'Enter a food name.';
  const calculation = calculatePortionNutrition(food);
  if (!calculation.valid) return calculation.error;
  const nutrients = Object.values(food.nutritionPer100g);
  if (nutrients.some((value) => !Number.isFinite(value) || value < 0)) return 'Nutrition values per 100 g must be zero or more.';
  return null;
}

export function roundNutritionValue(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatNutritionValue(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  const formatted = value.toFixed(digits);
  return digits === 0 ? formatted : formatted.replace(/\.?0+$/, '');
}

export function createFoodLoggingDraft(imageUri: string | null, mealCategory: MealCategory, foods: readonly PortionFood[]): FoodLoggingDraft {
  const validFoods = foods.flatMap((food) => {
    const result = calculatePortionNutrition(food);
    return result.valid ? [{ ...food, weightGrams: result.nutrition.weightGrams, nutrients: {
      calories: result.nutrition.calories, proteinGrams: result.nutrition.proteinGrams,
      carbohydrateGrams: result.nutrition.carbohydrateGrams, fatGrams: result.nutrition.fatGrams,
    } }] : [];
  });
  const summary = summarizePortions(foods);
  return {
    imageUri,
    mealCategory,
    foods: validFoods,
    totals: { calories: summary.calories, proteinGrams: summary.proteinGrams, carbohydrateGrams: summary.carbohydrateGrams, fatGrams: summary.fatGrams },
  };
}

