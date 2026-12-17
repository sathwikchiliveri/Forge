import FoodRecognitionScreen from '@/src/features/nutrition/screens/FoodRecognitionScreen';
import { MockFoodRecognitionService } from '@/src/features/nutrition/services/mockFoodRecognitionService';

const mockRecognitionService = new MockFoodRecognitionService();

export default function FoodRecognitionRoute() {
  return <FoodRecognitionScreen service={mockRecognitionService} />;
}

