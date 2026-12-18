import { MOCK_PACKAGED_PRODUCTS, type PackagedProduct } from '../data/mockPackagedProducts';

export interface PackagedProductLookupService {
  lookup(barcode: string, signal?: AbortSignal): Promise<PackagedProduct | null>;
}

export class MockPackagedProductLookupService implements PackagedProductLookupService {
  constructor(private readonly products: readonly PackagedProduct[] = MOCK_PACKAGED_PRODUCTS, private readonly fail = false) {}
  async lookup(barcode: string, signal?: AbortSignal): Promise<PackagedProduct | null> {
    if (signal?.aborted) throw new Error('Product lookup cancelled.');
    await Promise.resolve();
    if (signal?.aborted) throw new Error('Product lookup cancelled.');
    if (this.fail) throw new Error('Development product lookup failed.');
    return this.products.find((product) => product.barcode === barcode) ?? null;
  }
}
