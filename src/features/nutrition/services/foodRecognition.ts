import type { ServingUnitOption } from '../types';

export type RecognizedFoodItem = {
  id: string;
  name: string;
  confidence: number;
  servingSizeGrams: number;
  calories: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
  fiberGrams?: number | null;
  thumbnailUri: string | null;
  source: 'mock' | 'manual' | 'barcode' | 'catalog';
  brand?: string;
  barcode?: string;
  catalogFoodId?: string;
  existingLogId?: string;
  servingUnits?: ServingUnitOption[];
};

export type FoodRecognitionProvider = 'mock' | 'remote';
export type FoodRecognitionResult = {
  provider: FoodRecognitionProvider;
  items: RecognizedFoodItem[];
  completedAt: string;
};

export type FoodRecognitionInput = { imageUri: string };
export interface FoodRecognitionService {
  recognize(input: FoodRecognitionInput, signal?: AbortSignal): Promise<FoodRecognitionResult>;
}

export type RecognitionSummary = {
  itemCount: number;
  calories: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
};

export type EditableFoodFields = Pick<RecognizedFoodItem, 'name' | 'servingSizeGrams' | 'calories' | 'proteinGrams' | 'carbohydrateGrams' | 'fatGrams'>;

export function summarizeRecognizedFoods(items: readonly RecognizedFoodItem[]): RecognitionSummary {
  return items.reduce<RecognitionSummary>((summary, item) => ({
    itemCount: summary.itemCount + 1,
    calories: summary.calories + item.calories,
    proteinGrams: summary.proteinGrams + item.proteinGrams,
    carbohydrateGrams: summary.carbohydrateGrams + item.carbohydrateGrams,
    fatGrams: summary.fatGrams + item.fatGrams,
  }), { itemCount: 0, calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0 });
}

export function replaceRecognizedFood(items: readonly RecognizedFoodItem[], food: RecognizedFoodItem): RecognizedFoodItem[] {
  return items.map((item) => item.id === food.id ? food : item);
}

export function removeRecognizedFood(items: readonly RecognizedFoodItem[], id: string): RecognizedFoodItem[] {
  return items.filter((item) => item.id !== id);
}

export function appendRecognizedFood(items: readonly RecognizedFoodItem[], food: RecognizedFoodItem): RecognizedFoodItem[] {
  return [...items, food];
}

export function createManualFood(id: string, fields: EditableFoodFields): RecognizedFoodItem {
  return { id, ...fields, confidence: 1, thumbnailUri: null, source: 'manual' };
}

export type RecognitionScreenStatus = 'scanning' | 'results' | 'empty' | 'error';
export type RecognitionScreenState = {
  status: RecognitionScreenStatus;
  result: FoodRecognitionResult | null;
  items: RecognizedFoodItem[];
  error: string | null;
};
export type RecognitionScreenAction =
  | { type: 'scanning' }
  | { type: 'success'; result: FoodRecognitionResult }
  | { type: 'failure'; error: string }
  | { type: 'replace'; item: RecognizedFoodItem }
  | { type: 'remove'; id: string }
  | { type: 'add'; item: RecognizedFoodItem };

export const initialRecognitionScreenState: RecognitionScreenState = { status: 'scanning', result: null, items: [], error: null };

export function recognitionScreenReducer(state: RecognitionScreenState, action: RecognitionScreenAction): RecognitionScreenState {
  switch (action.type) {
    case 'scanning': return { ...state, status: 'scanning', error: null };
    case 'success': return { status: action.result.items.length ? 'results' : 'empty', result: action.result, items: [...action.result.items], error: null };
    case 'failure': return { ...state, status: 'error', error: action.error };
    case 'replace': {
      const items = replaceRecognizedFood(state.items, action.item);
      return { ...state, status: items.length ? 'results' : 'empty', items };
    }
    case 'remove': {
      const items = removeRecognizedFood(state.items, action.id);
      return { ...state, status: items.length ? 'results' : 'empty', items };
    }
    case 'add': return { ...state, status: 'results', items: appendRecognizedFood(state.items, action.item), error: null };
  }
}

