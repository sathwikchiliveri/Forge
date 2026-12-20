import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Camera, CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, Card, Heading, Page } from '@/src/components/ui';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { radii, type ForgePalette } from '@/src/theme';
import { calculatePortionNutrition, changeServingUnit, createPortionFood, formatNutritionValue, type PortionFood } from '../services/portionEditor';
import { validateBarcode, barcodeFormatLabel, BarcodeScanGuard, cameraPermissionAction, selectedGalleryImageUri, type BarcodeFormat } from '../services/barcode';
import { MockPackagedProductLookupService, type PackagedProductLookupService } from '../services/packagedProductLookup';
import type { PackagedProduct } from '../data/mockPackagedProducts';
import { FOOD_REVIEW_ROUTE } from '../services/foodReviewNavigation';
import type { RecognizedFoodItem } from '../services/foodRecognition';
import { createId } from '@/src/utils/id';
import { isValidLocalNutritionDate } from '../services/foodLogging';

type Phase = 'ready' | 'loading' | 'found' | 'not-found' | 'invalid' | 'error';
const lookupService: PackagedProductLookupService = new MockPackagedProductLookupService();
const SCAN_FORMATS: BarcodeFormat[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];
const stylesFor = (p: ForgePalette) => StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 30, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  body: { color: p.text, fontFamily: 'Manrope_500Medium', fontSize: 15, lineHeight: 22 },
  muted: { color: p.muted, fontFamily: 'Manrope_400Regular', fontSize: 13, lineHeight: 20 },
  accent: { color: p.accent, fontFamily: 'Manrope_800ExtraBold', fontSize: 12, letterSpacing: 0.7 },
  outline: { minHeight: 46, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: p.border, borderRadius: radii.pill, paddingHorizontal: 14 },
  outlineText: { color: p.text, fontFamily: 'Manrope_700Bold', fontSize: 13 },
  camera: { height: 380, borderRadius: radii.md, overflow: 'hidden', backgroundColor: '#080B09', borderWidth: 1, borderColor: p.border },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 20 },
  frame: { width: '78%', height: 150, borderColor: p.accent, borderWidth: 2, borderRadius: 18, backgroundColor: 'transparent' },
  scanHint: { color: '#FFFFFF', backgroundColor: '#00000099', paddingHorizontal: 14, paddingVertical: 9, overflow: 'hidden', borderRadius: radii.pill, fontFamily: 'Manrope_600SemiBold', textAlign: 'center' },
  input: { minHeight: 50, borderRadius: radii.sm, borderWidth: 1, borderColor: p.border, backgroundColor: p.backgroundSecondary, color: p.text, paddingHorizontal: 14, fontFamily: 'Manrope_500Medium' },
  error: { color: '#FF8888', fontFamily: 'Manrope_500Medium', fontSize: 13, lineHeight: 20 },
  servingChip: { borderWidth: 1, borderColor: p.border, paddingHorizontal: 12, minHeight: 40, borderRadius: radii.pill, justifyContent: 'center' },
  servingSelected: { backgroundColor: p.accent, borderColor: p.accent },
  servingText: { color: p.text, fontFamily: 'Manrope_600SemiBold', fontSize: 12 },
  field: { flex: 1, gap: 6 },
  label: { color: p.muted, fontFamily: 'Manrope_500Medium', fontSize: 12 },
  macro: { flexDirection: 'row', gap: 9 },
  placeholder: { height: 100, borderRadius: radii.md, backgroundColor: p.backgroundSecondary, borderWidth: 1, borderColor: p.border, alignItems: 'center', justifyContent: 'center' },
});

export default function BarcodeScannerScreen() {
  const router = useRouter();
  const { date: routeDate } = useLocalSearchParams<{ date?: string }>();
  const { palette } = useForgeTheme();
  const s = stylesFor(palette);
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>('ready');
  const [manualOpen, setManualOpen] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const [barcode, setBarcode] = useState<{ value: string; format: BarcodeFormat } | null>(null);
  const [product, setProduct] = useState<PackagedProduct | null>(null);
  const [portion, setPortion] = useState<PortionFood | null>(null);
  const [torch, setTorch] = useState(false);
  const [error, setError] = useState('');
  const guard = useRef(new BarcodeScanGuard());
  const lookupAbort = useRef<AbortController | null>(null);

  async function lookup(raw: string, format?: BarcodeFormat) {
    if (!guard.current.acquire()) return;
    setManualValue(raw);
    lookupAbort.current?.abort();
    const controller = new AbortController();
    lookupAbort.current = controller;
    const valid = validateBarcode(raw, format);
    setProduct(null); setPortion(null); setError('');
    if (!valid) { setBarcode(null); setPhase('invalid'); setError('Enter a valid EAN-13, EAN-8, UPC-A or UPC-E barcode.'); guard.current.release(); return; }
    setBarcode(valid); setPhase('loading');
    try {
      const found = await lookupService.lookup(valid.value, controller.signal);
      if (controller.signal.aborted) return;
      if (!found) { setPhase('not-found'); return; }
      const item: RecognizedFoodItem = {
        id: `barcode-${valid.value}`, name: found.name, brand: found.brand, barcode: valid.value,
        confidence: 0, servingSizeGrams: found.servingGrams,
        calories: found.nutritionPer100g.calories * found.servingGrams / 100,
        proteinGrams: found.nutritionPer100g.proteinGrams * found.servingGrams / 100,
        carbohydrateGrams: found.nutritionPer100g.carbohydrateGrams * found.servingGrams / 100,
        fatGrams: found.nutritionPer100g.fatGrams * found.servingGrams / 100,
        thumbnailUri: null, source: 'barcode',
        servingUnits: [
          { unit: 'g', gramsPerUnit: 1, label: 'Grams' },
          { unit: 'serving', gramsPerUnit: found.servingGrams, label: 'Serving' },
          { unit: 'piece', gramsPerUnit: found.servingGrams, label: 'Piece' },
        ],
      };
      setProduct(found); setPortion(createPortionFood(item)); setPhase('found');
    } catch (cause) {
      if (!controller.signal.aborted) { setPhase('error'); setError(cause instanceof Error ? cause.message : 'Product lookup failed.'); }
    } finally { guard.current.release(); }
  }

  function handleScan(result: BarcodeScanningResult) {
    const formatMap: Record<string, BarcodeFormat> = { ean13: 'ean13', ean8: 'ean8', upc_a: 'upc_a', upc_e: 'upc_e' };
    const format = formatMap[result.type];
    if (format) void lookup(result.data, format);
    else { setPhase('invalid'); setError('This barcode format is not supported for packaged food lookup.'); }
  }

  async function scanGallery() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
      const imageUri = selectedGalleryImageUri(result);
      if (!imageUri) return;
      const scans = await Camera.scanFromURLAsync(imageUri, SCAN_FORMATS);
      const first = scans[0];
      if (!first) { setPhase('not-found'); setError('No supported barcode was found in that image. Enter the barcode manually or scan with the camera.'); return; }
      const type = first.type as string;
      if (SCAN_FORMATS.includes(type as BarcodeFormat)) void lookup(first.data, type as BarcodeFormat);
      else void lookup(first.data);
    } catch (cause) { setPhase('error'); setError(cause instanceof Error ? cause.message : 'Could not scan that image. Enter the barcode manually.'); }
  }

  function submitManual() { setManualOpen(false); void lookup(manualValue); }
  function reset() { lookupAbort.current?.abort(); guard.current.release(); setPhase('ready'); setBarcode(null); setProduct(null); setPortion(null); setError(''); setManualValue(''); }

  function addToReview() {
    if (!product || !portion) return;
    const result = calculatePortionNutrition(portion);
    if (!result.valid) { setError(result.error); return; }
    const item: RecognizedFoodItem = {
      id: `barcode-${barcode?.value ?? 'product'}`, name: `${product.brand} ${portion.name}`.trim(), brand: product.brand,
      barcode: barcode?.value, confidence: 0, servingSizeGrams: result.nutrition.weightGrams,
      calories: result.nutrition.calories, proteinGrams: result.nutrition.proteinGrams,
      carbohydrateGrams: result.nutrition.carbohydrateGrams, fatGrams: result.nutrition.fatGrams,
      thumbnailUri: null, source: 'barcode',
      servingUnits: portion.servingUnits,
    };
    const candidateDate = Array.isArray(routeDate) ? routeDate[0] : routeDate;
    router.push({ pathname: FOOD_REVIEW_ROUTE, params: { foodsJson: JSON.stringify([item]), date: candidateDate && isValidLocalNutritionDate(candidateDate) ? candidateDate : undefined, mealCategory: 'Breakfast', submissionId: createId('nutrition-entry') } });
  }

  const showCamera = permission?.granted === true && phase !== 'loading' && phase !== 'found' && phase !== 'not-found' && phase !== 'error' && phase !== 'invalid';
  const calculation = portion ? calculatePortionNutrition(portion) : null;
  return <Page><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <View style={s.row}><Heading title="Barcode scanner" detail="Packaged food lookup"/><Pressable accessibilityRole="button" onPress={() => router.back()} style={s.outline}><Text style={s.outlineText}>Cancel</Text></Pressable></View>
    {showCamera ? <View style={s.camera}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: SCAN_FORMATS }} onBarcodeScanned={handleScan} />
      <View pointerEvents="none" style={s.overlay}><View style={s.frame}/><Text style={s.scanHint}>Align a product barcode in the frame</Text></View>
    </View> : null}
    {cameraPermissionAction(permission) !== 'ready' && phase === 'ready' ? <Card><Text style={s.body}>Camera access is needed for live barcode scanning. Manual entry and image selection are also available.</Text><ActionButton label={cameraPermissionAction(permission) === 'settings' ? 'Open camera settings' : 'Allow camera'} onPress={() => { if (cameraPermissionAction(permission) === 'settings') void Linking.openSettings(); else void requestPermission(); }}/></Card> : null}
    {phase === 'ready' && showCamera ? <View style={s.row}><Pressable accessibilityRole="button" onPress={() => setTorch((value) => !value)} style={s.outline}><Text style={s.outlineText}>{torch ? 'Flashlight on' : 'Flashlight off'}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setManualOpen(true)} style={s.outline}><Text style={s.outlineText}>Enter barcode</Text></Pressable></View> : null}
    {phase === 'loading' ? <Card><View style={s.row}><ActivityIndicator color={palette.accent}/><Text style={s.body}>Looking up {barcode?.value}…</Text></View><Text style={s.muted}>Local development fixture lookup. No product database is connected.</Text></Card> : null}
    {phase === 'invalid' || phase === 'error' || phase === 'not-found' ? <Card><Text accessibilityRole="alert" style={s.error}>{error || (phase === 'not-found' ? 'No development product fixture matches this barcode.' : 'Barcode could not be processed.')}</Text><View style={s.row}><Pressable accessibilityRole="button" onPress={() => setManualOpen(true)} style={s.outline}><Text style={s.outlineText}>Edit barcode</Text></Pressable><Pressable accessibilityRole="button" onPress={reset} style={s.outline}><Text style={s.outlineText}>Rescan</Text></Pressable></View></Card> : null}
    {phase === 'found' && product && portion ? <>
      <Card><Text style={s.accent}>DEVELOPMENT MOCK · NOT VERIFIED</Text><Text style={s.muted}>This fictional local fixture is not retrieved from a real product database. Check the package label before logging.</Text></Card>
      <Card><View style={s.row}><View style={s.placeholder}><Text style={s.accent}>FOOD</Text></View><View style={{ flex: 1, gap: 5 }}><Text style={s.body}>{portion.name}</Text><Text style={s.muted}>{product.brand}</Text></View></View><Text style={s.muted}>{barcode?.value} · {barcode ? barcodeFormatLabel(barcode.format) : ''}</Text></Card>
      <Card><Heading title="Serving" detail="Edit quantity and supported unit"/><View style={s.row}>{portion.servingUnits.map((unit) => <Pressable key={unit.unit} accessibilityRole="button" accessibilityState={{ selected: portion.unit === unit.unit }} onPress={() => setPortion(changeServingUnit(portion, unit.unit))} style={[s.servingChip, portion.unit === unit.unit && s.servingSelected]}><Text style={[s.servingText, portion.unit === unit.unit && { color: palette.background }]}>{unit.label}</Text></Pressable>)}</View><View style={s.row}><TextInput accessibilityLabel="Product quantity" keyboardType="decimal-pad" value={String(portion.quantity)} onChangeText={(text) => setPortion((current) => current ? { ...current, quantity: text.trim() ? Number(text) : Number.NaN } : current)} style={[s.input, { flex: 1 }]}/><Text style={s.muted}>{portion.unit}</Text></View></Card>
      <Card><Heading title="Nutrition" detail="Editable values per 100 g"/><MacroInput label="Calories kcal" value={portion.nutritionPer100g.calories} onChange={(value) => setPortion({ ...portion, nutritionPer100g: { ...portion.nutritionPer100g, calories: value } })} styles={s}/><View style={s.row}><MacroInput label="Protein g" value={portion.nutritionPer100g.proteinGrams} onChange={(value) => setPortion({ ...portion, nutritionPer100g: { ...portion.nutritionPer100g, proteinGrams: value } })} styles={s}/><MacroInput label="Carbs g" value={portion.nutritionPer100g.carbohydrateGrams} onChange={(value) => setPortion({ ...portion, nutritionPer100g: { ...portion.nutritionPer100g, carbohydrateGrams: value } })} styles={s}/><MacroInput label="Fat g" value={portion.nutritionPer100g.fatGrams} onChange={(value) => setPortion({ ...portion, nutritionPer100g: { ...portion.nutritionPer100g, fatGrams: value } })} styles={s}/></View>{calculation?.valid ? <Text style={s.body}>Your portion · {formatNutritionValue(calculation.nutrition.calories, 0)} kcal · P {formatNutritionValue(calculation.nutrition.proteinGrams)} g · C {formatNutritionValue(calculation.nutrition.carbohydrateGrams)} g · F {formatNutritionValue(calculation.nutrition.fatGrams)} g</Text> : <Text style={s.error}>{calculation?.error}</Text>}<Text style={s.muted}>Per 100 g: {product.nutritionPer100g.calories} kcal · P {product.nutritionPer100g.proteinGrams} g · C {product.nutritionPer100g.carbohydrateGrams} g · F {product.nutritionPer100g.fatGrams} g</Text></Card>
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}<ActionButton label="Add to meal review" onPress={addToReview}/><Pressable accessibilityRole="button" onPress={reset} style={s.outline}><Text style={s.outlineText}>Scan another product</Text></Pressable>
    </> : null}
    {phase !== 'loading' && phase !== 'found' ? <View style={s.row}><Pressable accessibilityRole="button" onPress={scanGallery} style={[s.outline, { flex: 1 }]}><Text style={s.outlineText}>Scan from image</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setManualOpen(true)} style={[s.outline, { flex: 1 }]}><Text style={s.outlineText}>Manual entry</Text></Pressable></View> : null}
    <Text style={s.muted}>Product lookup is development-only and offline. No scanned item is saved until a later meal-logging stage.</Text>
  </ScrollView>
  {manualOpen ? <View style={StyleSheet.absoluteFill}><Pressable accessibilityRole="button" accessibilityLabel="Close manual entry" onPress={() => setManualOpen(false)} style={{ flex: 1, backgroundColor: '#0009' }}/><View style={{ padding: 20, gap: 14, backgroundColor: palette.surface }}><Heading title="Enter barcode" detail="Digits only; check digit required"/><TextInput accessibilityLabel="Barcode number" autoFocus keyboardType="number-pad" value={manualValue} onChangeText={setManualValue} style={s.input} placeholder="EAN-13, EAN-8, UPC-A or UPC-E" placeholderTextColor={palette.muted}/><View style={s.row}><Pressable accessibilityRole="button" onPress={() => setManualOpen(false)} style={s.outline}><Text style={s.outlineText}>Cancel</Text></Pressable><ActionButton label="Look up" onPress={submitManual}/></View></View></View> : null}
  </Page>;
}

function MacroInput({ label, value, onChange, styles }: { label: string; value: number; onChange: (value: number) => void; styles: ReturnType<typeof stylesFor> }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} keyboardType="decimal-pad" value={String(value)} onChangeText={(text) => onChange(text.trim() ? Number(text) : Number.NaN)} style={styles.input}/></View>;
}
