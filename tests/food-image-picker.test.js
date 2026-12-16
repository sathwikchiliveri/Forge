const { afterEach, describe, expect, it, jest } = require('@jest/globals');
const {
  chooseFoodImage,
  FoodImagePickerError,
  foodImageSelectionReducer,
  initialFoodImageSelection,
  validateFoodImage,
} = require('../src/features/nutrition/services/foodImagePicker');

const image = {
  uri: 'file:///cache/meal.jpg', width: 1200, height: 900,
  mimeType: 'image/jpeg', fileName: 'meal.jpg', fileSize: 123456,
};
const adapterWith = (overrides = {}) => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [image] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [image] })),
  ...overrides,
});

describe('food image capture and selection', () => {
  afterEach(() => jest.clearAllMocks());

  it('requests camera permission and opens the camera when granted', async () => {
    const adapter = adapterWith();
    await expect(chooseFoodImage('camera', adapter)).resolves.toMatchObject({ uri: image.uri, mimeType: 'image/jpeg' });
    expect(adapter.requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(adapter.launchCameraAsync).toHaveBeenCalledTimes(1);
  });

  it('handles camera permission denial without opening the camera', async () => {
    const adapter = adapterWith({ requestCameraPermissionsAsync: jest.fn(async () => ({ granted: false })) });
    await expect(chooseFoodImage('camera', adapter)).rejects.toMatchObject({ code: 'permission-denied' });
    expect(adapter.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('handles camera cancellation', async () => {
    const adapter = adapterWith({ launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })) });
    await expect(chooseFoodImage('camera', adapter)).resolves.toBeNull();
  });

  it('handles gallery cancellation without requesting camera permission', async () => {
    const adapter = adapterWith({ launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })) });
    await expect(chooseFoodImage('gallery', adapter)).resolves.toBeNull();
    expect(adapter.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });

  it('returns a validated image from the gallery', async () => {
    const adapter = adapterWith();
    await expect(chooseFoodImage('gallery', adapter)).resolves.toEqual(image);
  });

  it('rejects unsupported formats, empty URIs, and invalid dimensions', async () => {
    expect(() => validateFoodImage({ ...image, mimeType: 'application/pdf' })).toThrow(FoodImagePickerError);
    expect(() => validateFoodImage({ ...image, uri: ' ' })).toThrow(/valid JPEG/);
    expect(() => validateFoodImage({ ...image, width: 0 })).toThrow(/valid JPEG/);
    const noAsset = adapterWith({ launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [] })) });
    await expect(chooseFoodImage('gallery', noAsset)).rejects.toMatchObject({ code: 'invalid-image' });
  });

  it('keeps the selected image for preview and clears it on retake', () => {
    const selected = foodImageSelectionReducer(initialFoodImageSelection, { type: 'selected', image });
    expect(selected.image).toEqual(image);
    expect(foodImageSelectionReducer(selected, { type: 'retake' })).toEqual(initialFoodImageSelection);
  });

  it('keeps the current preview when a replacement picker is cancelled', () => {
    const selected = foodImageSelectionReducer(initialFoodImageSelection, { type: 'selected', image });
    expect(foodImageSelectionReducer(selected, { type: 'cancelled' }).image).toEqual(image);
  });
});
