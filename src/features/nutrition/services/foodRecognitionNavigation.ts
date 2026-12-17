import type { SelectedFoodImage } from './foodImagePicker';

export const FOOD_RECOGNITION_ROUTE = './recognition' as const;

export function buildFoodRecognitionParams(image: SelectedFoodImage, date?: string): { imageUri: string; date?: string } {
  return { imageUri: image.uri, ...(date ? { date } : {}) };
}

