import type { BarcodeFormat } from '../services/barcode';

export type PackagedProduct = {
  barcode: string;
  format: BarcodeFormat;
  name: string;
  brand: string;
  servingGrams: number;
  nutritionPer100g: { calories: number; proteinGrams: number; carbohydrateGrams: number; fatGrams: number };
};

// Fictional values for local UI development only; these are not verified products or labels.
export const MOCK_PACKAGED_PRODUCTS: readonly PackagedProduct[] = [
  { barcode: '2000000000015', format: 'ean13', name: 'Sample oat crunch', brand: 'FORGE Demo Foods', servingGrams: 40, nutritionPer100g: { calories: 382, proteinGrams: 10.2, carbohydrateGrams: 64.5, fatGrams: 8.4 } },
  { barcode: '20000004', format: 'ean8', name: 'Sample protein bite', brand: 'FORGE Demo Foods', servingGrams: 35, nutritionPer100g: { calories: 410, proteinGrams: 22, carbohydrateGrams: 42, fatGrams: 16 } },
  { barcode: '200000000004', format: 'upc_a', name: 'Sample almond spread', brand: 'FORGE Demo Foods', servingGrams: 32, nutritionPer100g: { calories: 614, proteinGrams: 21, carbohydrateGrams: 19, fatGrams: 55 } },
  { barcode: '04252614', format: 'upc_e', name: 'Sample energy wafer', brand: 'FORGE Demo Foods', servingGrams: 28, nutritionPer100g: { calories: 455, proteinGrams: 8, carbohydrateGrams: 68, fatGrams: 17 } },
];
