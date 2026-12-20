import type { RecognizedFoodItem } from './foodRecognition';
import type { MealCategory } from '../types';

export const FOOD_REVIEW_ROUTE = './review' as const;

export type FoodReviewParams = { imageUri?: string; foodsJson: string; date?: string; mealCategory?: MealCategory; submissionId?: string };

export function buildFoodReviewParams(imageUri: string | null, items: readonly RecognizedFoodItem[], options: Omit<FoodReviewParams, 'imageUri' | 'foodsJson'> = {}): FoodReviewParams {
  return { ...(imageUri ? { imageUri } : {}), foodsJson: JSON.stringify(items), ...options };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isServingUnitOption(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return ['g', 'ml', 'piece', 'cup', 'slice', 'serving'].includes(String(value.unit))
    && typeof value.gramsPerUnit === 'number' && Number.isFinite(value.gramsPerUnit) && value.gramsPerUnit > 0
    && typeof value.label === 'string';
}

function isRecognizedFoodItem(value: unknown): value is RecognizedFoodItem {
  if (!isRecord(value)) return false;
  const item = value;
  return typeof item.id === 'string' && typeof item.name === 'string'
    && typeof item.confidence === 'number' && Number.isFinite(item.confidence)
    && typeof item.servingSizeGrams === 'number' && Number.isFinite(item.servingSizeGrams) && item.servingSizeGrams > 0
    && typeof item.calories === 'number' && Number.isFinite(item.calories) && item.calories >= 0
    && typeof item.proteinGrams === 'number' && Number.isFinite(item.proteinGrams) && item.proteinGrams >= 0
    && typeof item.carbohydrateGrams === 'number' && Number.isFinite(item.carbohydrateGrams) && item.carbohydrateGrams >= 0
    && typeof item.fatGrams === 'number' && Number.isFinite(item.fatGrams) && item.fatGrams >= 0
    && (item.fiberGrams === undefined || item.fiberGrams === null || (typeof item.fiberGrams === 'number' && Number.isFinite(item.fiberGrams) && item.fiberGrams >= 0))
    && (item.thumbnailUri === null || typeof item.thumbnailUri === 'string')
    && (item.source === 'mock' || item.source === 'manual' || item.source === 'barcode' || item.source === 'catalog')
    && (item.brand === undefined || typeof item.brand === 'string')
    && (item.barcode === undefined || typeof item.barcode === 'string')
    && (item.catalogFoodId === undefined || typeof item.catalogFoodId === 'string')
    && (item.existingLogId === undefined || typeof item.existingLogId === 'string')
    && (item.servingUnits === undefined || (Array.isArray(item.servingUnits) && item.servingUnits.every(isServingUnitOption)));
}

export function parseRecognizedFoodItems(serialized: string | undefined): RecognizedFoodItem[] | null {
  if (!serialized) return null;
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed) || !parsed.every(isRecognizedFoodItem)) return null;
    return parsed;
  } catch {
    return null;
  }
}

