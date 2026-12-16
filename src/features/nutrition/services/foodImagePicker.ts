import * as ImagePicker from 'expo-image-picker';

export type FoodImageSource = 'camera' | 'gallery';
export type SelectedFoodImage = {
  uri: string;
  width: number;
  height: number;
  mimeType: string;
  fileName: string | null;
  fileSize: number | null;
};

type PickerAsset = Pick<ImagePicker.ImagePickerAsset, 'uri' | 'width' | 'height' | 'mimeType' | 'fileName' | 'fileSize'>;
type PickerResult = { canceled: boolean; assets: PickerAsset[] | null };
export type FoodImagePickerAdapter = {
  requestCameraPermissionsAsync: () => Promise<{ granted: boolean }>;
  launchCameraAsync: (options: ImagePicker.ImagePickerOptions) => Promise<PickerResult>;
  launchImageLibraryAsync: (options: ImagePicker.ImagePickerOptions) => Promise<PickerResult>;
};

export type FoodImagePickerErrorCode = 'permission-denied' | 'invalid-image' | 'picker-failed';
export class FoodImagePickerError extends Error {
  constructor(public readonly code: FoodImagePickerErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'FoodImagePickerError';
  }
}

const pickerAdapter: FoodImagePickerAdapter = {
  requestCameraPermissionsAsync: ImagePicker.requestCameraPermissionsAsync,
  launchCameraAsync: (options) => ImagePicker.launchCameraAsync(options),
  launchImageLibraryAsync: (options) => ImagePicker.launchImageLibraryAsync(options),
};

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif']);
const EXTENSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
};

function resolveMimeType(asset: PickerAsset): string | null {
  const provided = asset.mimeType?.toLowerCase();
  if (provided) return IMAGE_TYPES.has(provided) ? provided : null;
  const path = asset.uri.split(/[?#]/, 1)[0] ?? '';
  const extension = path.split('.').pop()?.toLowerCase();
  return extension ? EXTENSION_TYPES[extension] ?? null : null;
}

export function validateFoodImage(asset: PickerAsset): SelectedFoodImage {
  const mimeType = resolveMimeType(asset);
  if (!asset.uri.trim() || !mimeType || !Number.isFinite(asset.width) || asset.width <= 0 || !Number.isFinite(asset.height) || asset.height <= 0) {
    throw new FoodImagePickerError('invalid-image', 'Choose a valid JPEG, PNG, WebP, HEIC, or AVIF image.');
  }
  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    mimeType,
    fileName: asset.fileName ?? null,
    fileSize: asset.fileSize ?? null,
  };
}

export async function chooseFoodImage(source: FoodImageSource, adapter: FoodImagePickerAdapter = pickerAdapter): Promise<SelectedFoodImage | null> {
  try {
    if (source === 'camera' && !(await adapter.requestCameraPermissionsAsync()).granted) {
      throw new FoodImagePickerError('permission-denied', 'Camera access is off. Allow camera access in Settings to take a food photo.');
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
    const result = source === 'camera' ? await adapter.launchCameraAsync(options) : await adapter.launchImageLibraryAsync(options);
    if (result.canceled) return null;
    const asset = result.assets?.[0];
    if (!asset) throw new FoodImagePickerError('invalid-image', 'No image was returned. Choose another image.');
    return validateFoodImage(asset);
  } catch (cause) {
    if (cause instanceof FoodImagePickerError) throw cause;
    throw new FoodImagePickerError('picker-failed', 'Could not open the image picker. Please try again.', { cause });
  }
}

export type FoodImageSelectionState = { image: SelectedFoodImage | null; loading: boolean; error: string | null; permissionDenied: boolean };
export type FoodImageSelectionAction =
  | { type: 'loading' }
  | { type: 'selected'; image: SelectedFoodImage }
  | { type: 'cancelled' }
  | { type: 'failed'; error: string; permissionDenied: boolean }
  | { type: 'retake' };

export const initialFoodImageSelection: FoodImageSelectionState = { image: null, loading: false, error: null, permissionDenied: false };

export function foodImageSelectionReducer(state: FoodImageSelectionState, action: FoodImageSelectionAction): FoodImageSelectionState {
  switch (action.type) {
    case 'loading': return { ...state, loading: true, error: null, permissionDenied: false };
    case 'selected': return { image: action.image, loading: false, error: null, permissionDenied: false };
    case 'cancelled': return { ...state, loading: false, error: null, permissionDenied: false };
    case 'failed': return { ...state, loading: false, error: action.error, permissionDenied: action.permissionDenied };
    case 'retake': return initialFoodImageSelection;
  }
}

