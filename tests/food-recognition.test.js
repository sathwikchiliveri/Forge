const { describe, expect, it } = require('@jest/globals');
const { MOCK_RECOGNIZED_FOODS } = require('../src/features/nutrition/data/mockFoodRecognitionFixtures');
const {
  appendRecognizedFood,
  createManualFood,
  initialRecognitionScreenState,
  recognitionScreenReducer,
  removeRecognizedFood,
  replaceRecognizedFood,
  summarizeRecognizedFoods,
} = require('../src/features/nutrition/services/foodRecognition');
const { FOOD_RECOGNITION_ROUTE, buildFoodRecognitionParams } = require('../src/features/nutrition/services/foodRecognitionNavigation');
const { MockFoodRecognitionService } = require('../src/features/nutrition/services/mockFoodRecognitionService');

const image = { imageUri: 'file:///cache/meal.jpg' };

describe('food recognition frontend service and review state', () => {
  it('returns isolated development fixture results without claiming AI inference', async () => {
    const service = new MockFoodRecognitionService('results', 0);
    const result = await service.recognize(image);
    expect(result.provider).toBe('mock');
    expect(result.items).toHaveLength(2);
    expect(result.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Grilled chicken breast', confidence: 0.92, source: 'mock' }),
      expect.objectContaining({ name: 'Steamed white rice', confidence: 0.87, source: 'mock' }),
    ]));
  });

  it('summarizes all detected foods and recalculates totals after edits', () => {
    expect(summarizeRecognizedFoods(MOCK_RECOGNIZED_FOODS)).toEqual({ itemCount: 2, calories: 482, proteinGrams: 50.3, carbohydrateGrams: 51.4, fatGrams: 5.9 });
    const edited = replaceRecognizedFood(MOCK_RECOGNIZED_FOODS, { ...MOCK_RECOGNIZED_FOODS[0], name: 'Roast chicken', calories: 300 });
    expect(summarizeRecognizedFoods(edited).calories).toBe(534);
    expect(edited[0].name).toBe('Roast chicken');
  });

  it('removes incorrect detections and updates item counts and macros', () => {
    const remaining = removeRecognizedFood(MOCK_RECOGNIZED_FOODS, MOCK_RECOGNIZED_FOODS[0].id);
    expect(summarizeRecognizedFoods(remaining)).toEqual({ itemCount: 1, calories: 234, proteinGrams: 4.3, carbohydrateGrams: 51.4, fatGrams: 0.5 });
  });

  it('adds a manual food and includes it in the totals', () => {
    const manual = createManualFood('manual-1', { name: 'Plain yogurt', servingSizeGrams: 125, calories: 80, proteinGrams: 5, carbohydrateGrams: 7, fatGrams: 3 });
    const items = appendRecognizedFood(MOCK_RECOGNIZED_FOODS, manual);
    expect(manual).toMatchObject({ source: 'manual', confidence: 1, name: 'Plain yogurt' });
    expect(summarizeRecognizedFoods(items)).toMatchObject({ itemCount: 3, calories: 562, proteinGrams: 55.3, carbohydrateGrams: 58.4, fatGrams: 8.9 });
  });

  it('shows the no-food state when recognition returns an empty result', async () => {
    const result = await new MockFoodRecognitionService('empty', 0).recognize(image);
    const state = recognitionScreenReducer(initialRecognitionScreenState, { type: 'success', result });
    expect(state.status).toBe('empty');
    expect(state.items).toEqual([]);
  });

  it('supports error and retry states', async () => {
    await expect(new MockFoodRecognitionService('error', 0).recognize(image)).rejects.toThrow(/Mock recognition failed/);
    const failed = recognitionScreenReducer(initialRecognitionScreenState, { type: 'failure', error: 'Unavailable' });
    expect(failed.status).toBe('error');
    expect(recognitionScreenReducer(failed, { type: 'scanning' })).toMatchObject({ status: 'scanning', error: null });
    const retried = recognitionScreenReducer(failed, { type: 'success', result: await new MockFoodRecognitionService('results', 0).recognize(image) });
    expect(retried.status).toBe('results');
  });

  it('routes Stage 5A Continue to recognition with the selected image URI', () => {
    expect(FOOD_RECOGNITION_ROUTE).toBe('./recognition');
    expect(buildFoodRecognitionParams({ uri: image.imageUri })).toEqual({ imageUri: image.imageUri });
  });
});
