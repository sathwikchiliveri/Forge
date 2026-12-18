import { MOCK_RECOGNIZED_FOODS } from '../data/mockFoodRecognitionFixtures';
import type { FoodRecognitionInput, FoodRecognitionResult, FoodRecognitionService } from './foodRecognition';

export type MockRecognitionMode = 'results' | 'empty' | 'error';

/** Development-only fixture service. It never reads image pixels or performs AI inference. */
export class MockFoodRecognitionService implements FoodRecognitionService {
  constructor(private readonly mode: MockRecognitionMode = 'results', private readonly delayMs = 900) {}

  async recognize(_input: FoodRecognitionInput, signal?: AbortSignal): Promise<FoodRecognitionResult> {
    await wait(this.delayMs, signal);
    if (signal?.aborted) throw new Error('Recognition was cancelled.');
    if (this.mode === 'error') throw new Error('Mock recognition failed. Try again.');
    return {
      provider: 'mock',
      items: this.mode === 'empty' ? [] : MOCK_RECOGNIZED_FOODS.map((item) => ({ ...item })),
      completedAt: new Date().toISOString(),
    };
  }
}

function wait(delayMs: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new Error('Recognition was cancelled.'));
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, delayMs);
    function abort() {
      clearTimeout(timeout);
      reject(new Error('Recognition was cancelled.'));
    }
    signal?.addEventListener('abort', abort, { once: true });
  });
}

