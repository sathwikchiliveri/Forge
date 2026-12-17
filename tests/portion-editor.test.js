const { describe, expect, it } = require('@jest/globals');
const { MOCK_RECOGNIZED_FOODS } = require('../src/features/nutrition/data/mockFoodRecognitionFixtures');
const { FOOD_REVIEW_ROUTE, buildFoodReviewParams, parseRecognizedFoodItems } = require('../src/features/nutrition/services/foodReviewNavigation');
const {
  adjustPortionQuantity,
  calculatePortionNutrition,
  changeServingUnit,
  createFoodLoggingDraft,
  createManualPortionFood,
  createPortionFood,
  formatNutritionValue,
  removePortionFood,
  restoreRecognizedPortion,
  roundNutritionValue,
  summarizePortions,
  validatePortionFood,
} = require('../src/features/nutrition/services/portionEditor');

const simpleFood = () => createPortionFood({
  id: 'rice-test', name: 'Test rice', confidence: 0.9, servingSizeGrams: 100,
  calories: 200, proteinGrams: 10, carbohydrateGrams: 40, fatGrams: 2,
  thumbnailUri: null, source: 'mock', servingUnits: [{ unit: 'g', gramsPerUnit: 1, label: 'Grams' }],
});

describe('portion editor nutrition calculations', () => {
  it('scales nutrition values correctly by gram quantity', () => {
    const food = { ...simpleFood(), quantity: 150 };
    expect(calculatePortionNutrition(food)).toEqual({ valid: true, nutrition: {
      weightGrams: 150, calories: 300, proteinGrams: 15, carbohydrateGrams: 60, fatGrams: 3,
    } });
  });

  it('updates nutrition when serving quantity changes', () => {
    const food = simpleFood();
    const increased = adjustPortionQuantity(food, 1);
    expect(increased.quantity).toBe(110);
    expect(calculatePortionNutrition(increased)).toMatchObject({ valid: true, nutrition: { calories: 220, proteinGrams: 11 } });
  });

  it('converts between only the units supported by that food', () => {
    const rice = createPortionFood(MOCK_RECOGNIZED_FOODS[1]);
    expect(rice.servingUnits.map((item) => item.unit)).toEqual(['g', 'cup', 'serving']);
    const cup = changeServingUnit(rice, 'cup');
    expect(cup.unit).toBe('cup');
    expect(cup.quantity).toBeCloseTo(180 / 158, 2);
    expect(calculatePortionNutrition(cup)).toMatchObject({ valid: true, nutrition: { weightGrams: 180.12, calories: 234.16 } });
    expect(changeServingUnit(rice, 'slice')).toBe(rice);
  });

  it('supports millilitres and slices when an item provides those serving units', () => {
    const soup = createPortionFood({ ...MOCK_RECOGNIZED_FOODS[0], id: 'soup', name: 'Soup', servingSizeGrams: 250,
      calories: 100, proteinGrams: 5, carbohydrateGrams: 15, fatGrams: 2,
      servingUnits: [{ unit: 'g', gramsPerUnit: 1, label: 'Grams' }, { unit: 'ml', gramsPerUnit: 1, label: 'Millilitres' }] });
    const bread = createPortionFood({ ...MOCK_RECOGNIZED_FOODS[0], id: 'bread', name: 'Bread', servingSizeGrams: 30,
      calories: 75, proteinGrams: 3, carbohydrateGrams: 14, fatGrams: 1,
      servingUnits: [{ unit: 'g', gramsPerUnit: 1, label: 'Grams' }, { unit: 'slice', gramsPerUnit: 30, label: 'Slices' }] });
    expect(calculatePortionNutrition(changeServingUnit(soup, 'ml'))).toMatchObject({ valid: true, nutrition: { weightGrams: 250, calories: 100 } });
    expect(calculatePortionNutrition(changeServingUnit(bread, 'slice'))).toMatchObject({ valid: true, nutrition: { weightGrams: 30, calories: 75 } });
  });

  it('applies manual per-100g macro corrections to the current portion', () => {
    const corrected = { ...simpleFood(), quantity: 200, nutritionPer100g: { calories: 180, proteinGrams: 12, carbohydrateGrams: 35, fatGrams: 3 } };
    expect(calculatePortionNutrition(corrected)).toMatchObject({ valid: true, nutrition: { calories: 360, proteinGrams: 24, carbohydrateGrams: 70, fatGrams: 6 } });
  });

  it('sums multiple foods and recalculates the meal summary after removal', () => {
    const foods = MOCK_RECOGNIZED_FOODS.map(createPortionFood);
    expect(summarizePortions(foods)).toMatchObject({ itemCount: 2, invalidItemCount: 0, calories: 482, proteinGrams: 50.3, carbohydrateGrams: 51.4, fatGrams: 5.9 });
    const remaining = removePortionFood(foods, foods[0].id);
    expect(summarizePortions(remaining)).toMatchObject({ itemCount: 1, calories: 234, proteinGrams: 4.3, carbohydrateGrams: 51.4, fatGrams: 0.5 });
  });

  it('rejects zero, negative, non-finite quantities, and invalid nutrition values', () => {
    const food = simpleFood();
    for (const quantity of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(calculatePortionNutrition({ ...food, quantity }).valid).toBe(false);
    }
    expect(calculatePortionNutrition({ ...food, nutritionPer100g: { ...food.nutritionPer100g, fatGrams: -1 } })).toMatchObject({ valid: false });
    expect(validatePortionFood({ ...food, quantity: 0 })).toMatch(/greater than zero/);
  });

  it('rounds calculations and displays decimals without binary floating-point artifacts', () => {
    expect(roundNutritionValue(0.1 + 0.2)).toBe(0.3);
    expect(formatNutritionValue(1.2 + 0.1)).toBe('1.3');
    expect(formatNutritionValue(12.00001, 2)).toBe('12');
  });

  it('restores recognized serving and nutrition values after edits', () => {
    const original = createPortionFood(MOCK_RECOGNIZED_FOODS[0]);
    const changed = { ...original, name: 'Changed name', quantity: 250, nutritionPer100g: { ...original.nutritionPer100g, calories: 999 } };
    expect(restoreRecognizedPortion(changed)).toMatchObject({ name: original.name, quantity: original.quantity, unit: original.unit, nutritionPer100g: original.nutritionPer100g });
  });

  it('keeps manually added foods gram-based until users provide another supported unit', () => {
    const food = createManualPortionFood('manual-1');
    expect(food.servingUnits.map((unit) => unit.unit)).toEqual(['g']);
    expect(validatePortionFood({ ...food, name: 'Plain yogurt' })).toBeNull();
  });

  it('builds a non-persisted Stage 5E draft with meal category and final totals', () => {
    const foods = MOCK_RECOGNIZED_FOODS.map(createPortionFood);
    const draft = createFoodLoggingDraft('file:///cache/meal.jpg', 'Evening snacks', foods);
    expect(draft).toMatchObject({ imageUri: 'file:///cache/meal.jpg', mealCategory: 'Evening snacks', totals: { calories: 482, proteinGrams: 50.3 } });
    expect(draft.foods).toHaveLength(2);
    expect(draft.foods[0]).toHaveProperty('weightGrams');
  });

  it('passes recognition items and image URI through the review navigation route', () => {
    const params = buildFoodReviewParams('file:///cache/meal.jpg', MOCK_RECOGNIZED_FOODS);
    expect(FOOD_REVIEW_ROUTE).toBe('./review');
    expect(params.imageUri).toBe('file:///cache/meal.jpg');
    expect(parseRecognizedFoodItems(params.foodsJson)).toEqual(MOCK_RECOGNIZED_FOODS);
    expect(parseRecognizedFoodItems('{bad json')).toBeNull();
  });
});
