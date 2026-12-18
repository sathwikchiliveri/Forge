const { describe, expect, it } = require('@jest/globals');
const { BarcodeScanGuard, validateBarcode, expandUpcE, cameraPermissionAction, selectedGalleryImageUri } = require('../src/features/nutrition/services/barcode');
const { MOCK_PACKAGED_PRODUCTS } = require('../src/features/nutrition/data/mockPackagedProducts');
const { MockPackagedProductLookupService } = require('../src/features/nutrition/services/packagedProductLookup');
const { calculatePortionNutrition, createPortionFood, changeServingUnit } = require('../src/features/nutrition/services/portionEditor');
const { FOOD_REVIEW_ROUTE, parseRecognizedFoodItems } = require('../src/features/nutrition/services/foodReviewNavigation');

describe('packaged barcode frontend flow', () => {
  it('validates EAN-13, EAN-8, UPC-A and UPC-E including check digits', () => {
    expect(validateBarcode('4006381333931')).toEqual({ value: '4006381333931', format: 'ean13' });
    expect(validateBarcode('96385074')).toEqual({ value: '96385074', format: 'ean8' });
    expect(validateBarcode('036000291452')).toEqual({ value: '036000291452', format: 'upc_a' });
    expect(validateBarcode('04252614', 'upc_e')).toEqual({ value: '04252614', format: 'upc_e' });
    expect(expandUpcE('04252614')).toBe('042100005264');
    expect(validateBarcode('4006381333932')).toBeNull();
    expect(validateBarcode('12ABC456')).toBeNull();
  });

  it('prevents duplicate scans while a lookup is processing', () => {
    const guard = new BarcodeScanGuard();
    expect(guard.acquire()).toBe(true);
    expect(guard.acquire()).toBe(false);
    guard.release();
    expect(guard.acquire()).toBe(true);
  });

  it('handles denied camera permissions and gallery cancellation safely', () => {
    expect(cameraPermissionAction(null)).toBe('request');
    expect(cameraPermissionAction({ granted: true, canAskAgain: false })).toBe('ready');
    expect(cameraPermissionAction({ granted: false, canAskAgain: false })).toBe('settings');
    expect(selectedGalleryImageUri({ canceled: true })).toBeNull();
    expect(selectedGalleryImageUri({ canceled: false, assets: [] })).toBeNull();
    expect(selectedGalleryImageUri({ canceled: false, assets: [{ uri: 'file:///cache/barcode.jpg' }] })).toBe('file:///cache/barcode.jpg');
  });

  it('returns only clearly marked local development fixtures and supports not found/error states', async () => {
    const service = new MockPackagedProductLookupService();
    await expect(service.lookup('2000000000015')).resolves.toEqual(expect.objectContaining({ brand: 'FORGE Demo Foods' }));
    await expect(service.lookup('2000000000016')).resolves.toBeNull();
    await expect(new MockPackagedProductLookupService(MOCK_PACKAGED_PRODUCTS, true).lookup('2000000000015')).rejects.toThrow(/development product lookup failed/i);
  });

  it('uses shared portion math for serving and manual quantity changes', () => {
    const product = MOCK_PACKAGED_PRODUCTS[0];
    const item = { id: 'barcode', name: product.name, brand: product.brand, barcode: product.barcode, confidence: 0, servingSizeGrams: product.servingGrams,
      calories: product.nutritionPer100g.calories * product.servingGrams / 100,
      proteinGrams: product.nutritionPer100g.proteinGrams * product.servingGrams / 100,
      carbohydrateGrams: product.nutritionPer100g.carbohydrateGrams * product.servingGrams / 100,
      fatGrams: product.nutritionPer100g.fatGrams * product.servingGrams / 100,
      thumbnailUri: null, source: 'barcode', servingUnits: [{ unit: 'g', gramsPerUnit: 1, label: 'Grams' }, { unit: 'serving', gramsPerUnit: 40, label: 'Serving' }] };
    const portion = createPortionFood(item);
    expect(calculatePortionNutrition(portion)).toMatchObject({ valid: true, nutrition: { calories: 152.8, proteinGrams: 4.08 } });
    const grams = changeServingUnit(portion, 'g');
    expect(calculatePortionNutrition({ ...grams, quantity: 80 })).toMatchObject({ valid: true, nutrition: { calories: 305.6, proteinGrams: 8.16 } });
  });

  it('transfers barcode results into the existing meal review parser without storing them', () => {
    const food = { id: 'barcode-1', name: 'Sample product', brand: 'FORGE Demo Foods', barcode: '2000000000015', confidence: 0,
      servingSizeGrams: 40, calories: 152.8, proteinGrams: 4.08, carbohydrateGrams: 25.8, fatGrams: 3.36,
      thumbnailUri: null, source: 'barcode', servingUnits: [{ unit: 'g', gramsPerUnit: 1, label: 'Grams' }] };
    expect(FOOD_REVIEW_ROUTE).toBe('./review');
    expect(parseRecognizedFoodItems(JSON.stringify([food]))).toEqual([food]);
  });
});
