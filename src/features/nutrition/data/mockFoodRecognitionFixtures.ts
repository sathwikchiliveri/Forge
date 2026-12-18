import type { RecognizedFoodItem } from '../services/foodRecognition';

export const MOCK_RECOGNIZED_FOODS: readonly RecognizedFoodItem[] = [
  {
    id: 'mock-grilled-chicken', name: 'Grilled chicken breast', confidence: 0.92,
    servingSizeGrams: 150, calories: 248, proteinGrams: 46, carbohydrateGrams: 0,
    fatGrams: 5.4, thumbnailUri: null, source: 'mock',
    servingUnits: [
      { unit: 'g', gramsPerUnit: 1, label: 'Grams' },
      { unit: 'piece', gramsPerUnit: 150, label: 'Pieces' },
      { unit: 'serving', gramsPerUnit: 150, label: 'Servings' },
    ],
  },
  {
    id: 'mock-steamed-rice', name: 'Steamed white rice', confidence: 0.87,
    servingSizeGrams: 180, calories: 234, proteinGrams: 4.3, carbohydrateGrams: 51.4,
    fatGrams: 0.5, thumbnailUri: null, source: 'mock',
    servingUnits: [
      { unit: 'g', gramsPerUnit: 1, label: 'Grams' },
      { unit: 'cup', gramsPerUnit: 158, label: 'Cups' },
      { unit: 'serving', gramsPerUnit: 180, label: 'Servings' },
    ],
  },
];
