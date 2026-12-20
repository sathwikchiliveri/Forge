import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActionButton, Card, Heading, Page } from '@/src/components/ui';
import { radii, type ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { MEAL_CATEGORIES, type MealCategory, type ServingUnit } from '../types';
import { parseRecognizedFoodItems } from '../services/foodReviewNavigation';
import { calculatePortionNutrition, changeServingUnit, createFoodLoggingDraft, createManualPortionFood, createPortionFood, formatNutritionValue, removePortionFood, summarizePortions, validatePortionFood, type FoodLoggingDraft, type PortionFood } from '../services/portionEditor';
import { portionToMealLogInput, validMealCategory, isValidLocalNutritionDate, catalogFoodToReviewItem } from '../services/foodLogging';
import { NutritionRepository } from '../repositories/NutritionRepository';
import { FoodRepository } from '../repositories/FoodRepository';
import { FoodResultCard, FoodSearchBar } from '../components/NutritionComponents';
import { localDateKey } from '@/src/utils/dates';
import { createId } from '@/src/utils/id';

type FoodDraft = {
  name: string;
  quantity: string;
  unit: ServingUnit;
  calories: string;
  proteinGrams: string;
  carbohydrateGrams: string;
  fatGrams: string;
};
type Editor = { original: PortionFood; draft: FoodDraft; isNew: boolean };

const stylesFor = (palette: ForgePalette) => StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 36, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  body: { color: palette.text, fontSize: 14, lineHeight: 21, fontFamily: 'Manrope_400Regular' },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 18, fontFamily: 'Manrope_400Regular' },
  accent: { color: palette.accent, fontSize: 13, fontWeight: '700', fontFamily: 'Manrope_700Bold' },
  error: { color: '#FF7777', fontSize: 13, lineHeight: 19, fontFamily: 'Manrope_600SemiBold' },
  imageFrame: { width: '100%', height: 180, borderWidth: 1, borderColor: palette.border, borderRadius: radii.md, overflow: 'hidden' },
  reviewImage: { width: '100%', height: '100%', backgroundColor: palette.backgroundSecondary },
  itemName: { flex: 1, color: palette.text, fontSize: 16, fontWeight: '700', fontFamily: 'Manrope_700Bold' },
  card: { gap: 10 },
  thumbnail: { width: 48, height: 48, borderRadius: radii.sm, backgroundColor: palette.backgroundSecondary, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  thumbnailImage: { width: 48, height: 48 },
  thumbnailFallback: { color: palette.accent, fontSize: 10, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' },
  macroLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  macro: { color: palette.muted, fontSize: 12, fontFamily: 'Manrope_500Medium' },
  button: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  buttonText: { color: palette.accent, fontSize: 13, fontWeight: '700', fontFamily: 'Manrope_700Bold' },
  removeText: { color: '#FF7777' },
  totalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  totalCell: { width: '48%', minHeight: 66, padding: 12, borderRadius: radii.sm, backgroundColor: palette.backgroundSecondary, justifyContent: 'space-between' },
  totalValue: { color: palette.text, fontSize: 18, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' },
  totalLabel: { color: palette.muted, fontSize: 11, fontFamily: 'Manrope_500Medium' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: radii.pill, borderWidth: 1, borderColor: palette.border, justifyContent: 'center', alignItems: 'center' },
  selectedChip: { backgroundColor: palette.accent, borderColor: palette.accent },
  chipText: { color: palette.text, fontSize: 12, fontWeight: '600', fontFamily: 'Manrope_600SemiBold' },
  selectedChipText: { color: palette.background },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' },
  modal: { maxHeight: '94%', backgroundColor: palette.background, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, padding: 18, paddingBottom: 32, gap: 14 },
  fieldRow: { flexDirection: 'row', gap: 9 },
  field: { flex: 1, gap: 5 },
  fieldLabel: { color: palette.muted, fontSize: 12, fontFamily: 'Manrope_500Medium' },
  input: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: palette.border, borderRadius: radii.sm, color: palette.text, backgroundColor: palette.backgroundSecondary, fontFamily: 'Manrope_500Medium' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepButton: { width: 46, height: 46, borderWidth: 1, borderColor: palette.border, borderRadius: radii.pill, justifyContent: 'center', alignItems: 'center' },
  stepText: { color: palette.accent, fontSize: 22, fontWeight: '700' },
  weight: { color: palette.text, fontSize: 13, fontWeight: '600', fontFamily: 'Manrope_600SemiBold' },
});

export default function FoodNutritionReviewScreen({ onContinue }: { onContinue?: (draft: FoodLoggingDraft) => void }) {
  const { imageUri: rawImageUri, foodsJson } = useLocalSearchParams<{ imageUri?: string; foodsJson?: string }>();
  const imageUri = Array.isArray(rawImageUri) ? rawImageUri[0] : rawImageUri ?? null;
  const recognizedItems = useMemo(() => parseRecognizedFoodItems(Array.isArray(foodsJson) ? foodsJson[0] : foodsJson), [foodsJson]);
  const initialFoods = useMemo(() => recognizedItems?.map(createPortionFood) ?? [], [recognizedItems]);
  const { palette } = useForgeTheme();
  const styles = useMemo(() => stylesFor(palette), [palette]);
  const router = useRouter();
  const [foods, setFoods] = useState<PortionFood[]>(initialFoods);
  const [mealCategory, setMealCategory] = useState<MealCategory>('Breakfast');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState('');
  const summary = useMemo(() => summarizePortions(foods), [foods]);

  function beginEdit(food: PortionFood) {
    setEditor({ original: food, isNew: false, draft: toDraft(food) });
    setError('');
  }

  function beginAdd() {
    const food = createManualPortionFood(`manual-${Date.now()}`);
    setEditor({ original: food, isNew: true, draft: toDraft(food) });
    setError('');
  }

  function updateDraft<Key extends keyof FoodDraft>(key: Key, value: FoodDraft[Key]) {
    setEditor((current) => current ? { ...current, draft: { ...current.draft, [key]: value } } : current);
    setError('');
  }

  function saveFood() {
    if (!editor) return;
    const food = fromDraft(editor.original, editor.draft);
    const validationError = validatePortionFood(food);
    if (validationError) { setError(validationError); return; }
    setFoods((current) => editor.isNew ? [...current, food] : current.map((item) => item.id === food.id ? food : item));
    setEditor(null);
    setError('');
  }

  function removeFood(id: string) {
    setFoods((current) => removePortionFood(current, id));
  }

  function continueToStage5E() {
    const validationError = foods.map(validatePortionFood).find(Boolean);
    if (validationError) { setError(validationError); return; }
    if (foods.length === 0) { setError('Add at least one food item before continuing.'); return; }
    const draft = createFoodLoggingDraft(imageUri, mealCategory, foods);
    if (onContinue) onContinue(draft);
    else Alert.alert('Stage 5E handoff ready', 'This review has not been saved. Meal logging will be connected in Stage 5E.');
  }

  if (recognizedItems === null) return <Page><Card style={styles.card}><Text style={styles.error}>The food review data is missing or invalid.</Text><ActionButton label="Back to recognition" onPress={() => router.back()} /></Card></Page>;

  return <Page><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.row}><Heading title="Review your meal" detail="Check portions and nutrition before continuing." /><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}><Text style={styles.buttonText}>Back</Text></Pressable></View>
    {imageUri ? <View style={styles.imageFrame}><Image accessibilityLabel="Meal image for review" source={{ uri: imageUri }} style={styles.reviewImage} resizeMode="cover" /></View> : null}
    <Card style={styles.card}><Text style={styles.accent}>ESTIMATES · PLEASE REVIEW</Text><Text style={styles.muted}>These values came from a development mock and your edits. They are not verified nutrition facts and have not been logged.</Text></Card>

    <View><Heading title="Foods and portions" detail={`${foods.length} ${foods.length === 1 ? 'item' : 'items'}`} />
      {foods.map((food) => <PortionFoodCard key={food.id} food={food} styles={styles} onEdit={() => beginEdit(food)} onRemove={() => removeFood(food.id)} />)}
      {foods.length === 0 ? <Card style={styles.card}><Text style={styles.body}>No food items yet. Add items manually to prepare this review.</Text></Card> : null}
    </View>
    <ActionButton label="＋ Add another food" onPress={beginAdd} />

    <Card style={styles.card}><Heading title="Meal totals" detail={`${summary.itemCount - summary.invalidItemCount} items included`} />
      {summary.invalidItemCount ? <Text style={styles.error}>{summary.invalidItemCount} item(s) have an invalid portion and are excluded until corrected.</Text> : null}
      <View style={styles.totalGrid}>
        <TotalCell styles={styles} label="Calories" value={`${formatNutritionValue(summary.calories, 0)} kcal`} />
        <TotalCell styles={styles} label="Protein" value={`${formatNutritionValue(summary.proteinGrams)} g`} />
        <TotalCell styles={styles} label="Carbohydrates" value={`${formatNutritionValue(summary.carbohydrateGrams)} g`} />
        <TotalCell styles={styles} label="Fat" value={`${formatNutritionValue(summary.fatGrams)} g`} />
      </View>
    </Card>

    <Card style={styles.card}><Heading title="Meal category" detail="Choose where this food will be logged in Stage 5E." />
      <View style={styles.chips}>{MEAL_CATEGORIES.map((category) => <MealCategoryChip key={category} category={category} styles={styles} selected={mealCategory === category} onSelect={setMealCategory} />)}</View>
    </Card>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <ActionButton label="Continue to Stage 5E" onPress={continueToStage5E} />
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.button}><Text style={styles.buttonText}>Back to recognition</Text></Pressable>
  </ScrollView>
  <PortionFoodEditor editor={editor} styles={styles} palette={palette} error={error} onClose={() => { setEditor(null); setError(''); }} onDraftChange={updateDraft} onSave={saveFood} />
  </Page>;
}

function toDraft(food: PortionFood): FoodDraft {
  return {
    name: food.name, quantity: formatNutritionValue(food.quantity, 2), unit: food.unit,
    calories: formatNutritionValue(food.nutritionPer100g.calories, 2),
    proteinGrams: formatNutritionValue(food.nutritionPer100g.proteinGrams, 2),
    carbohydrateGrams: formatNutritionValue(food.nutritionPer100g.carbohydrateGrams, 2),
    fatGrams: formatNutritionValue(food.nutritionPer100g.fatGrams, 2),
  };
}

function fromDraft(original: PortionFood, draft: FoodDraft): PortionFood {
  const numeric = (value: string) => value.trim() === '' ? Number.NaN : Number(value);
  return {
    ...original,
    name: draft.name,
    quantity: numeric(draft.quantity),
    unit: draft.unit,
    nutritionPer100g: {
      calories: numeric(draft.calories), proteinGrams: numeric(draft.proteinGrams),
      carbohydrateGrams: numeric(draft.carbohydrateGrams), fatGrams: numeric(draft.fatGrams),
    },
  };
}

function PortionFoodCard({ food, styles, onEdit, onRemove }: { food: PortionFood; styles: ReturnType<typeof stylesFor>; onEdit: () => void; onRemove: () => void }) {
  const calculation = calculatePortionNutrition(food);
  return <Card style={styles.card}>
    <View style={styles.row}><View style={styles.thumbnail}>{food.thumbnailUri ? <Image source={{ uri: food.thumbnailUri }} style={styles.thumbnailImage} /> : <Text style={styles.thumbnailFallback}>FOOD</Text>}</View><Text style={styles.itemName}>{food.name || 'Unnamed food'}</Text><Text style={styles.accent}>{food.source === 'manual' ? 'MANUAL' : food.source === 'barcode' ? 'PRODUCT MOCK' : `${Math.round((food.confidence ?? 0) * 100)}%`}</Text></View>
    {calculation.valid ? <>
      <Text style={styles.body}>{formatNutritionValue(food.quantity, 2)} {getUnitLabel(food.unit)} · {formatNutritionValue(calculation.nutrition.weightGrams, 1)} g · {formatNutritionValue(calculation.nutrition.calories, 0)} kcal</Text>
      <View style={styles.macroLine}><Text style={styles.macro}>P {formatNutritionValue(calculation.nutrition.proteinGrams)} g</Text><Text style={styles.macro}>C {formatNutritionValue(calculation.nutrition.carbohydrateGrams)} g</Text><Text style={styles.macro}>F {formatNutritionValue(calculation.nutrition.fatGrams)} g</Text></View>
    </> : <Text style={styles.error}>{calculation.error}</Text>}
    <View style={[styles.row, { justifyContent: 'flex-end' }]}><Pressable accessibilityRole="button" onPress={onEdit} style={styles.button}><Text style={styles.buttonText}>Edit</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${food.name}`} onPress={onRemove} style={styles.button}><Text style={[styles.buttonText, styles.removeText]}>Remove</Text></Pressable></View>
  </Card>;
}

function getUnitLabel(unit: ServingUnit): string {
  return ({ g: 'g', ml: 'ml', piece: 'piece(s)', cup: 'cup(s)', slice: 'slice(s)', serving: 'serving(s)' })[unit];
}

function TotalCell({ styles, label, value }: { styles: ReturnType<typeof stylesFor>; label: string; value: string }) {
  return <View style={styles.totalCell}><Text style={styles.totalValue}>{value}</Text><Text style={styles.totalLabel}>{label}</Text></View>;
}

function MealCategoryChip({ category, styles, selected, onSelect }: { category: MealCategory; styles: ReturnType<typeof stylesFor>; selected: boolean; onSelect: (category: MealCategory) => void }) {
  const label = category === 'Evening snacks' ? 'Snacks' : category;
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onSelect(category)} style={[styles.chip, selected && styles.selectedChip]}><Text style={[styles.chipText, selected && styles.selectedChipText]}>{label}</Text></Pressable>;
}

function PortionFoodEditor({ editor: editorState, styles, palette, error, onClose, onDraftChange, onSave }: {
  editor: Editor | null;
  styles: ReturnType<typeof stylesFor>;
  palette: ForgePalette;
  error: string;
  onClose: () => void;
  onDraftChange: <Key extends keyof FoodDraft>(key: Key, value: FoodDraft[Key]) => void;
  onSave: () => void;
}) {
  if (!editorState) return null;
  const editor = editorState;
  const previewFood = fromDraft(editor.original, editor.draft);
  const calculation = calculatePortionNutrition(previewFood);
  const serving = editor.original.servingUnits.find((item) => item.unit === editor.draft.unit);
  function adjustQuantity(direction: -1 | 1) {
    if (!serving) return;
    const quantity = Number(editor.draft.quantity);
    const safeQuantity = Number.isFinite(quantity) ? quantity : 0;
    const step = editor.draft.unit === 'g' || editor.draft.unit === 'ml' ? 10 : editor.draft.unit === 'cup' ? 0.25 : 1;
    onDraftChange('quantity', formatNutritionValue(Math.max(0, safeQuantity + direction * step), 2));
  }
  function chooseUnit(unit: ServingUnit) {
    const changed = changeServingUnit(previewFood, unit);
    onDraftChange('unit', changed.unit);
    onDraftChange('quantity', formatNutritionValue(changed.quantity, 2));
  }
  function resetToRecognized() {
    onDraftChange('name', editor.original.recognizedSnapshot.name);
    onDraftChange('quantity', formatNutritionValue(editor.original.recognizedSnapshot.quantity, 2));
    onDraftChange('unit', editor.original.recognizedSnapshot.unit);
    onDraftChange('calories', formatNutritionValue(editor.original.recognizedSnapshot.nutritionPer100g.calories, 2));
    onDraftChange('proteinGrams', formatNutritionValue(editor.original.recognizedSnapshot.nutritionPer100g.proteinGrams, 2));
    onDraftChange('carbohydrateGrams', formatNutritionValue(editor.original.recognizedSnapshot.nutritionPer100g.carbohydrateGrams, 2));
    onDraftChange('fatGrams', formatNutritionValue(editor.original.recognizedSnapshot.nutritionPer100g.fatGrams, 2));
  }
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.modalBackdrop}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modal}>
      <View style={styles.row}><Text style={styles.itemName}>{editor.isNew ? 'Add food' : 'Edit food'}</Text><Pressable accessibilityRole="button" onPress={onClose} style={styles.button}><Text style={styles.buttonText}>Cancel</Text></Pressable></View>
      <EditorField label="Food name" value={editor.draft.name} onChange={(value) => onDraftChange('name', value)} styles={styles} palette={palette} />
      <Text style={styles.fieldLabel}>Serving unit</Text>
      <View style={styles.chips}>{editor.original.servingUnits.map((option) => <Pressable key={option.unit} accessibilityRole="button" accessibilityState={{ selected: editor.draft.unit === option.unit }} onPress={() => chooseUnit(option.unit)} style={[styles.chip, editor.draft.unit === option.unit && styles.selectedChip]}><Text style={[styles.chipText, editor.draft.unit === option.unit && styles.selectedChipText]}>{option.label}</Text></Pressable>)}</View>
      <View style={styles.fieldRow}><View style={styles.field}><Text style={styles.fieldLabel}>Quantity</Text><View style={styles.stepper}><Pressable accessibilityRole="button" accessibilityLabel="Decrease quantity" onPress={() => adjustQuantity(-1)} style={styles.stepButton}><Text style={styles.stepText}>−</Text></Pressable><TextInput accessibilityLabel="Serving quantity" value={editor.draft.quantity} onChangeText={(value) => onDraftChange('quantity', value)} keyboardType="decimal-pad" style={[styles.input, { flex: 1, textAlign: 'center' }]} placeholderTextColor={palette.muted} /><Pressable accessibilityRole="button" accessibilityLabel="Increase quantity" onPress={() => adjustQuantity(1)} style={styles.stepButton}><Text style={styles.stepText}>＋</Text></Pressable></View></View></View>
      <Text style={styles.weight}>{calculation.valid ? `About ${formatNutritionValue(calculation.nutrition.weightGrams, 1)} g` : calculation.error}</Text>
      <Text style={styles.fieldLabel}>Nutrition per 100 g</Text>
      <View style={styles.fieldRow}><EditorField label="Calories" value={editor.draft.calories} onChange={(value) => onDraftChange('calories', value)} keyboard="decimal-pad" styles={styles} palette={palette} /><EditorField label="Protein (g)" value={editor.draft.proteinGrams} onChange={(value) => onDraftChange('proteinGrams', value)} keyboard="decimal-pad" styles={styles} palette={palette} /></View>
      <View style={styles.fieldRow}><EditorField label="Carbohydrates (g)" value={editor.draft.carbohydrateGrams} onChange={(value) => onDraftChange('carbohydrateGrams', value)} keyboard="decimal-pad" styles={styles} palette={palette} /><EditorField label="Fat (g)" value={editor.draft.fatGrams} onChange={(value) => onDraftChange('fatGrams', value)} keyboard="decimal-pad" styles={styles} palette={palette} /></View>
      {calculation.valid ? <Text style={styles.body}>This portion: {formatNutritionValue(calculation.nutrition.calories, 0)} kcal · P {formatNutritionValue(calculation.nutrition.proteinGrams)} g · C {formatNutritionValue(calculation.nutrition.carbohydrateGrams)} g · F {formatNutritionValue(calculation.nutrition.fatGrams)} g</Text> : null}
      {!editor.isNew && editor.original.source === 'mock' ? <Pressable accessibilityRole="button" onPress={resetToRecognized} style={styles.button}><Text style={styles.buttonText}>Reset to recognized values</Text></Pressable> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <ActionButton label={editor.isNew ? 'Add food item' : 'Save changes'} onPress={onSave} />
    </ScrollView></View>
  </Modal>;
}

function EditorField({ label, value, onChange, styles, palette, keyboard = 'default' }: { label: string; value: string; onChange: (value: string) => void; styles: ReturnType<typeof stylesFor>; palette: ForgePalette; keyboard?: 'default' | 'decimal-pad' }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType={keyboard} style={styles.input} placeholderTextColor={palette.muted} /></View>;
}

