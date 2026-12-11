import type { FoodCategory } from '../types';

export type SeedFood = {
  id: string; name: string; category: FoodCategory; calories: number; protein: number; carbs: number; fat: number;
  fiber: number | null; serving: string; grams: number; preparation: string; source: string;
};

// Reference values are per 100 g. Indian dishes are marked approximate because recipes vary.
// Composition references: ICMR-NIN Indian Food Composition Tables 2017; USDA FoodData Central for generic foods.
export const SEED_FOODS: SeedFood[] = [
  { id: 'seed-idli', name: 'Idli', category: 'Breakfast', calories: 58, protein: 2, carbs: 12, fat: 0.4, fiber: 0.8, serving: '1 idli', grams: 40, preparation: 'steamed', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-dosa', name: 'Dosa', category: 'Breakfast', calories: 168, protein: 4, carbs: 29, fat: 3.7, fiber: 1.2, serving: '1 medium dosa', grams: 100, preparation: 'cooked; oil varies', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-upma', name: 'Upma', category: 'Breakfast', calories: 140, protein: 3.5, carbs: 22, fat: 4, fiber: 2, serving: '1 cup', grams: 200, preparation: 'cooked; recipe varies', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-poha', name: 'Poha', category: 'Breakfast', calories: 130, protein: 2.5, carbs: 25, fat: 3, fiber: 1.5, serving: '1 cup', grams: 150, preparation: 'cooked; recipe varies', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-bread', name: 'Bread, white', category: 'Breakfast', calories: 266, protein: 8.9, carbs: 49.4, fat: 3.3, fiber: 2.7, serving: '1 slice', grams: 30, preparation: 'ready to eat', source: 'USDA FoodData Central; generic white bread' },
  { id: 'seed-oats', name: 'Oats, rolled (dry)', category: 'Breakfast', calories: 379, protein: 13.2, carbs: 67.7, fat: 6.5, fiber: 10.1, serving: '1/2 cup dry', grams: 40, preparation: 'dry/raw; weigh before cooking', source: 'USDA FoodData Central; generic rolled oats' },
  { id: 'seed-egg', name: 'Egg, whole', category: 'Breakfast', calories: 155, protein: 13, carbs: 1.1, fat: 11, fiber: null, serving: '1 large egg', grams: 50, preparation: 'cooked, without added fat', source: 'USDA FoodData Central; whole egg' },
  { id: 'seed-milk', name: 'Milk, whole', category: 'Dairy', calories: 61, protein: 3.2, carbs: 4.8, fat: 3.3, fiber: null, serving: '1 glass', grams: 200, preparation: 'ready to drink', source: 'USDA FoodData Central; whole milk' },
  { id: 'seed-rice-white', name: 'White rice (cooked)', category: 'Lunch', calories: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4, serving: '1 bowl', grams: 150, preparation: 'cooked; not dry weight', source: 'USDA FoodData Central, FDC 168878' },
  { id: 'seed-rice-brown', name: 'Brown rice (cooked)', category: 'Lunch', calories: 123, protein: 2.7, carbs: 25.6, fat: 1, fiber: 1.6, serving: '1 bowl', grams: 150, preparation: 'cooked; not dry weight', source: 'USDA FoodData Central; cooked long-grain brown rice' },
  { id: 'seed-dal', name: 'Dal (cooked)', category: 'Lunch', calories: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 7.9, serving: '1 bowl', grams: 180, preparation: 'cooked; recipe varies', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-sambar', name: 'Sambar', category: 'Lunch', calories: 60, protein: 3, carbs: 8, fat: 2, fiber: 2.5, serving: '1 bowl', grams: 200, preparation: 'cooked; recipe varies', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-curd', name: 'Curd, plain', category: 'Dairy', calories: 61, protein: 3.5, carbs: 4.7, fat: 3.3, fiber: null, serving: '1 small bowl', grams: 150, preparation: 'plain, whole milk', source: 'USDA FoodData Central; plain whole-milk yogurt' },
  { id: 'seed-chapati', name: 'Chapati', category: 'Lunch', calories: 264, protein: 8.5, carbs: 45, fat: 5, fiber: 4.5, serving: '1 chapati', grams: 40, preparation: 'cooked; oil-free estimate', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-roti', name: 'Roti, whole wheat', category: 'Dinner', calories: 264, protein: 8.5, carbs: 45, fat: 5, fiber: 4.5, serving: '1 roti', grams: 40, preparation: 'cooked; oil-free estimate', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-paneer', name: 'Paneer', category: 'Dairy', calories: 265, protein: 18.3, carbs: 1.2, fat: 20.8, fiber: null, serving: 'small portion', grams: 50, preparation: 'fresh paneer', source: 'ICMR-NIN IFCT 2017; approximate composition' },
  { id: 'seed-veg-curry', name: 'Vegetable curry', category: 'Dinner', calories: 90, protein: 2.5, carbs: 10, fat: 4.5, fiber: 3, serving: '1 bowl', grams: 180, preparation: 'cooked; recipe and oil vary', source: 'ICMR-NIN IFCT 2017; prepared-dish estimate' },
  { id: 'seed-chicken', name: 'Chicken breast', category: 'Protein', calories: 165, protein: 31, carbs: 0, fat: 3.6, fiber: null, serving: '1 portion', grams: 120, preparation: 'cooked, skinless', source: 'USDA FoodData Central; cooked chicken breast' },
  { id: 'seed-fish', name: 'Fish (cooked)', category: 'Protein', calories: 128, protein: 26, carbs: 0, fat: 2.7, fiber: null, serving: '1 portion', grams: 120, preparation: 'cooked; species varies', source: 'USDA FoodData Central; generic cooked fish estimate' },
  { id: 'seed-banana', name: 'Banana', category: 'Fruit', calories: 89, protein: 1.1, carbs: 22.8, fat: 0.3, fiber: 2.6, serving: '1 medium banana', grams: 118, preparation: 'raw, edible portion', source: 'USDA FoodData Central; raw banana' },
  { id: 'seed-apple', name: 'Apple', category: 'Fruit', calories: 52, protein: 0.3, carbs: 13.8, fat: 0.2, fiber: 2.4, serving: '1 medium apple', grams: 180, preparation: 'raw, edible portion', source: 'USDA FoodData Central; raw apple with skin' },
  { id: 'seed-peanut-butter', name: 'Peanut butter', category: 'Snacks', calories: 588, protein: 25, carbs: 20, fat: 50, fiber: 6, serving: '1 tbsp', grams: 16, preparation: 'smooth, unsweetened estimate', source: 'USDA FoodData Central; peanut butter' },
  { id: 'seed-almonds', name: 'Almonds', category: 'Snacks', calories: 579, protein: 21.2, carbs: 21.6, fat: 49.9, fiber: 12.5, serving: '10 almonds', grams: 12, preparation: 'raw', source: 'USDA FoodData Central; raw almonds' },
  { id: 'seed-groundnuts', name: 'Groundnuts (peanuts)', category: 'Snacks', calories: 567, protein: 25.8, carbs: 16.1, fat: 49.2, fiber: 8.5, serving: 'small handful', grams: 30, preparation: 'dry roasted, unsalted estimate', source: 'USDA FoodData Central; dry-roasted peanuts' },
  { id: 'seed-protein-shake', name: 'Protein shake (whey powder)', category: 'Protein', calories: 400, protein: 80, carbs: 8, fat: 6, fiber: 0, serving: '1 scoop powder', grams: 30, preparation: 'powder only; mix-in not included', source: 'Approximate generic label; check product packaging' },
  { id: 'seed-yogurt', name: 'Yogurt, plain', category: 'Dairy', calories: 61, protein: 3.5, carbs: 4.7, fat: 3.3, fiber: null, serving: '1 cup', grams: 170, preparation: 'plain, whole milk', source: 'USDA FoodData Central; plain whole-milk yogurt' },
];
