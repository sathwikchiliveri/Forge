import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ActionButton, Card, Heading, LoadingState, Page } from '@/src/components/ui';
import { colors, radii } from '@/src/theme';
import { localDateKey, shiftDateKey } from '@/src/utils/dates';
import { FoodRepository } from './repositories/FoodRepository';
import { NutritionRepository } from './repositories/NutritionRepository';
import { MEAL_CATEGORIES, type DailyNutrition, type Food, type FoodCategory, type FoodInput, type FoodLog, type MealCategory, type WaterLog, type WeeklyNutrition } from './types';
import { catalogFoodToReviewItem, isValidLocalNutritionDate } from './services/foodLogging';
import { FOOD_REVIEW_ROUTE } from './services/foodReviewNavigation';
import type { RecognizedFoodItem } from './services/foodRecognition';
import { calculateNutrition } from './services/calculations';
import { createId } from '@/src/utils/id';
import { CalorieProgressCard, DateSelector, EmptyFoodState, FoodDetailsCard, FoodResultCard, FoodSearchBar, MacroProgressCard, MealSection, QuantitySelector, WaterTracker, WeeklyNutritionChart } from './components/NutritionComponents';

const FOOD_CATEGORIES: FoodCategory[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Protein', 'Fruit', 'Dairy', 'Other'];
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.background }, content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 36, gap: 18 }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, entryActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, entryTile: { width: '48%', minHeight: 54, paddingHorizontal: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radii.md, justifyContent: 'center' }, entryTileText: { color: colors.text, fontSize: 13, fontWeight: '700' }, subheading: { color: colors.text, fontSize: 18, fontWeight: '800' }, muted: { color: colors.muted, fontSize: 13, lineHeight: 19 }, accent: { color: colors.accent, fontWeight: '800' }, modal: { flex: 1, backgroundColor: colors.background, paddingTop: 16 }, modalContent: { padding: 16, gap: 14, paddingBottom: 36 }, input: { minHeight: 48, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.backgroundSecondary, borderColor: colors.border, borderWidth: 1, borderRadius: radii.sm }, label: { color: colors.muted, fontSize: 12, marginBottom: 5 }, field: { gap: 4 }, chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.pill, minHeight: 40, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' }, chipText: { color: colors.text, fontSize: 12, fontWeight: '600' }, activeChip: { backgroundColor: colors.accent, borderColor: colors.accent }, activeChipText: { color: colors.background }, close: { padding: 10, minHeight: 44, justifyContent: 'center' }, error: { color: '#FF8888', fontSize: 13 }, rowFields: { flexDirection: 'row', gap: 8 }, macroText: { color: colors.text, fontSize: 15, fontWeight: '700' }, warning: { color: colors.warning, fontSize: 12 },
});

function Field({ label, value, onChange, placeholder, keyboard = 'default' }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; keyboard?: 'default' | 'decimal-pad' }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder ?? label} placeholderTextColor={colors.muted} keyboardType={keyboard} style={styles.input}/></View>;
}

function ModalShell({ visible, title, onClose, children }: React.PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}><KeyboardAvoidingView style={styles.modal} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><View style={[styles.row, { paddingHorizontal: 16 }]}><Text style={styles.subheading}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><Text style={styles.accent}>Close</Text></Pressable></View><ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">{children}</ScrollView></KeyboardAvoidingView></Modal>;
}

function initialFoodForm(food?: Food): FoodInput {
  return {
    name: food?.name ?? '', category: food?.category ?? 'Other', calories: food?.calories ?? 0,
    protein_g: food?.protein_g ?? 0, carbs_g: food?.carbs_g ?? 0, fat_g: food?.fat_g ?? 0,
    fiber_g: food?.fiber_g ?? null, serving_label: food?.serving_label ?? '1 serving',
    serving_grams: food?.serving_grams ?? 100, preparation_state: food?.preparation_state ?? 'as prepared',
  };
}

export default function NutritionScreen() {
  const router = useRouter();
  const { date: routeDate } = useLocalSearchParams<{ date?: string }>();
  const routeDateValue = Array.isArray(routeDate) ? routeDate[0] : routeDate;
  const db = useSQLiteContext();
  const foodRepo = useMemo(() => new FoodRepository(db), [db]);
  const nutritionRepo = useMemo(() => new NutritionRepository(db), [db]);
  const [date, setDate] = useState(() => routeDateValue && isValidLocalNutritionDate(routeDateValue) ? routeDateValue : localDateKey(new Date()));
  const [today] = useState(() => localDateKey(new Date()));
  const [daily, setDaily] = useState<DailyNutrition | null>(null);
  const [weekly, setWeekly] = useState<WeeklyNutrition | null>(null);
  const [foods, setFoods] = useState<Food[]>([]);
  const [query, setQuery] = useState('');
  const [foodCategory, setFoodCategory] = useState<FoodCategory | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [selectedMeal, setSelectedMeal] = useState<MealCategory>('Breakfast');
  const [quantity, setQuantity] = useState('');
  const [stagedFoods, setStagedFoods] = useState<RecognizedFoodItem[]>([]);
  const [mealToEdit, setMealToEdit] = useState<MealCategory | null>(null);
  const [editedMealCategory, setEditedMealCategory] = useState<MealCategory>('Breakfast');
  const [customOpen, setCustomOpen] = useState(false);
  const [editingCustom, setEditingCustom] = useState<Food | null>(null);
  const [foodForm, setFoodForm] = useState<FoodInput>(initialFoodForm());
  const [foodNumberText, setFoodNumberText] = useState({ calories: '0', protein_g: '0', carbs_g: '0', fat_g: '0', fiber_g: '', serving_grams: '100' });
  const [targetOpen, setTargetOpen] = useState(false);
  const [targetForm, setTargetForm] = useState({ calories: '', protein_g: '', carbs_g: '', fat_g: '', water_target_ml: '' });
  const [waterOpen, setWaterOpen] = useState(false);
  const [waterEdit, setWaterEdit] = useState<WaterLog | null>(null);
  const [waterQuantity, setWaterQuantity] = useState('');

  const loadData = useCallback(async () => {
    const [day, week] = await Promise.all([nutritionRepo.getDay(date), nutritionRepo.getWeek(date)]);
    return { day, week };
  }, [date, nutritionRepo]);
  const applyLoadedData = useCallback(({ day, week }: { day: DailyNutrition; week: WeeklyNutrition }) => {
    setDaily(day);
    setWeekly(week);
    if (day.target) setTargetForm({ calories: String(day.target.calories), protein_g: String(day.target.protein_g), carbs_g: String(day.target.carbs_g), fat_g: String(day.target.fat_g), water_target_ml: String(day.target.water_target_ml) });
    setError('');
  }, []);
  const refresh = useCallback(async () => {
    setLoading(true);
    try { applyLoadedData(await loadData()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Nutrition data could not be loaded.'); }
    finally { setLoading(false); }
  }, [applyLoadedData, loadData]);

  useEffect(() => { if (routeDateValue && isValidLocalNutritionDate(routeDateValue)) setDate(routeDateValue); }, [routeDateValue]);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    void loadData().then((result) => { if (active) applyLoadedData(result); }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Nutrition data could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applyLoadedData, loadData]));
  useEffect(() => {
    if (!pickerOpen) return;
    let active = true;
    void foodRepo.search(query, foodCategory).then((result) => { if (active) setFoods(result); }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Food search failed.'); });
    return () => { active = false; };
  }, [foodRepo, pickerOpen, query, foodCategory]);

  function showPicker(category: MealCategory) {
    setSelectedMeal(category); setSelectedFood(null); setStagedFoods([]); setQuantity(''); setQuery(''); setFoodCategory(undefined); setPickerOpen(true);
  }

  async function selectLog(log: FoodLog) {
    const food = await foodRepo.getById(log.food_id);
    if (!food) { Alert.alert('Food unavailable', 'This saved food is no longer in the catalog.'); return; }
    const grams = log.quantity_grams ?? food.serving_grams;
    const values = log.snapshot_complete ? { calories: log.calories, protein: log.protein_g, carbs: log.carbs_g, fat: log.fat_g, fiber: log.fiber_g }
      : calculateNutrition(food, grams);
    const item: RecognizedFoodItem = {
      id: `edit-${log.id}`, name: log.food_name, brand: food.brand ?? undefined, catalogFoodId: log.food_id, existingLogId: log.id,
      confidence: 0, servingSizeGrams: grams, calories: values.calories, proteinGrams: values.protein,
      carbohydrateGrams: values.carbs, fatGrams: values.fat, fiberGrams: values.fiber,
      thumbnailUri: null, source: 'catalog', servingUnits: [{ unit: 'g', gramsPerUnit: 1, label: 'Grams' }],
    };
    router.push({ pathname: FOOD_REVIEW_ROUTE, params: { foodsJson: JSON.stringify([item]), date, mealCategory: log.meal_category, submissionId: createId('nutrition-edit') } });
  }

  function addSelectedFoodToReview() {
    if (!selectedFood) return;
    try {
      const item = catalogFoodToReviewItem(selectedFood, Number(quantity));
      setStagedFoods((current) => [...current, item]);
      setSelectedFood(null); setQuantity('');
    } catch (cause) { Alert.alert('Food not added', cause instanceof Error ? cause.message : 'Enter a valid amount.'); }
  }

  function reviewStagedFoods() {
    if (!stagedFoods.length) return;
    router.push({ pathname: FOOD_REVIEW_ROUTE, params: { foodsJson: JSON.stringify(stagedFoods), date, mealCategory: selectedMeal, submissionId: createId('nutrition-entry') } });
  }

  function openManualReview(category: MealCategory = 'Breakfast') {
    router.push({ pathname: FOOD_REVIEW_ROUTE, params: { foodsJson: '[]', date, mealCategory: category, submissionId: createId('nutrition-entry') } });
  }

  function confirmDeleteLog(log: FoodLog) {
    Alert.alert('Remove food log?', `Remove ${log.food_name} from ${log.meal_category.toLowerCase()}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void nutritionRepo.deleteFoodLog(log.id).then(refresh).catch((cause: unknown) => Alert.alert('Could not remove food', String(cause))); } },
    ]);
  }

  function openMealEditor(category: MealCategory) {
    setMealToEdit(category);
    setEditedMealCategory(category);
  }

  async function saveMealCategory() {
    if (!mealToEdit) return;
    try {
      await nutritionRepo.moveMealCategory(date, mealToEdit, editedMealCategory);
      setMealToEdit(null);
      await refresh();
    } catch (cause) { Alert.alert('Meal not updated', cause instanceof Error ? cause.message : 'Try again.'); }
  }

  function confirmDeleteMeal(category: MealCategory) {
    Alert.alert('Delete meal?', `Remove all ${category.toLowerCase()} foods for this day?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete meal', style: 'destructive', onPress: () => { void nutritionRepo.deleteMeal(date, category).then(refresh).catch((cause: unknown) => Alert.alert('Meal not deleted', cause instanceof Error ? cause.message : 'Try again.')); } },
    ]);
  }

  function openCustomFood(food?: Food) {
    const form = initialFoodForm(food);
    setEditingCustom(food ?? null); setFoodForm(form);
    setFoodNumberText({ calories: String(form.calories), protein_g: String(form.protein_g), carbs_g: String(form.carbs_g), fat_g: String(form.fat_g), fiber_g: form.fiber_g === null ? '' : String(form.fiber_g), serving_grams: String(form.serving_grams) });
    setCustomOpen(true);
  }

  async function saveCustomFood() {
    try {
      if (editingCustom) await foodRepo.updateCustom(editingCustom.id, foodForm);
      else await foodRepo.createCustom(foodForm);
      setCustomOpen(false); setPickerOpen(true); setSelectedFood(null);
      const result = await foodRepo.search(query, foodCategory); setFoods(result);
    } catch (cause) { Alert.alert('Food not saved', cause instanceof Error ? cause.message : 'Check the values and try again.'); }
  }

  function confirmDeleteCustom(food: Food) {
    Alert.alert('Delete custom food?', `Delete ${food.name}? Built-in foods cannot be deleted. Existing logs are protected.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void foodRepo.deleteCustom(food.id).then(() => foodRepo.search(query, foodCategory)).then(setFoods).catch((cause: unknown) => Alert.alert('Food was not deleted', cause instanceof Error ? cause.message : 'It may be used by saved logs.')); } },
    ]);
  }

  function openTargets() {
    const target = daily?.target;
    setTargetForm({ calories: target ? String(target.calories) : '', protein_g: target ? String(target.protein_g) : '', carbs_g: target ? String(target.carbs_g) : '', fat_g: target ? String(target.fat_g) : '', water_target_ml: target ? String(target.water_target_ml) : '' });
    setTargetOpen(true);
  }

  async function saveTargets() {
    try {
      await nutritionRepo.setTargets({ calories: Number(targetForm.calories), protein_g: Number(targetForm.protein_g), carbs_g: Number(targetForm.carbs_g), fat_g: Number(targetForm.fat_g), water_target_ml: Number(targetForm.water_target_ml) }, date);
      setTargetOpen(false); await refresh();
    } catch (cause) { Alert.alert('Targets not saved', cause instanceof Error ? cause.message : 'Enter valid targets.'); }
  }

  function addWater(ml: number) {
    void nutritionRepo.addWater(ml, date).then(refresh).catch((cause: unknown) => Alert.alert('Water not saved', cause instanceof Error ? cause.message : 'Try again.'));
  }

  function openWaterEdit(log: WaterLog) { setWaterEdit(log); setWaterQuantity(String(log.quantity_ml)); setWaterOpen(true); }
  async function saveWaterEdit() {
    if (!waterEdit) return;
    try { await nutritionRepo.updateWater(waterEdit.id, Number(waterQuantity)); setWaterOpen(false); setWaterEdit(null); await refresh(); }
    catch (cause) { Alert.alert('Water not updated', cause instanceof Error ? cause.message : 'Enter a valid amount.'); }
  }

  function deleteWater(log: WaterLog) {
    Alert.alert('Remove water entry?', `Remove ${log.quantity_ml} ml?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void nutritionRepo.deleteWater(log.id).then(refresh).catch((cause: unknown) => Alert.alert('Could not remove water', String(cause))); } },
    ]);
  }

  const selectedCalculation = useMemo(() => {
    if (!selectedFood || !quantity.trim()) return null;
    try { return calculateNutrition(selectedFood, Number(quantity)); } catch { return null; }
  }, [quantity, selectedFood]);
  const dateLabel = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00`)), [date]);
  const hasLogs = Boolean(daily?.meals.some((meal) => meal.foods.length > 0));

  if (!daily || daily.date !== date) return <Page>{error ? <View style={{ padding: 20, gap: 16 }}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><ActionButton label="Retry" onPress={() => { void refresh(); }}/></View> : <LoadingState label="Loading nutrition"/>}</Page>;
  return <Page><View style={styles.page}><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.row}><View><Text style={styles.accent}>NUTRITION</Text><Text style={styles.muted}>Offline food and hydration log</Text></View><Pressable accessibilityRole="button" onPress={openTargets}><Text style={styles.accent}>Targets</Text></Pressable></View>
    <DateSelector label={dateLabel} onPrevious={() => setDate((value) => shiftDateKey(value, -1))} onNext={() => setDate((value) => shiftDateKey(value, 1))} canGoNext={date < today}/>
    <View style={styles.entryActions}>
      <Pressable accessibilityRole="button" style={styles.entryTile} onPress={() => router.push({ pathname: '/nutrition/scan', params: { date } } as Href)}><Text style={styles.entryTileText}>Scan food photo</Text></Pressable>
      <Pressable accessibilityRole="button" style={styles.entryTile} onPress={() => router.push({ pathname: '/nutrition/barcode', params: { date } } as Href)}><Text style={styles.entryTileText}>Scan barcode</Text></Pressable>
      <Pressable accessibilityRole="button" style={styles.entryTile} onPress={() => showPicker('Breakfast')}><Text style={styles.entryTileText}>Search foods</Text></Pressable>
      <Pressable accessibilityRole="button" style={styles.entryTile} onPress={() => openManualReview()}><Text style={styles.entryTileText}>Add manually</Text></Pressable>
    </View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {loading ? <Text style={styles.muted}>Refreshing…</Text> : null}
    {daily ? <>
      <CalorieProgressCard consumed={daily.consumed.calories} target={daily.target} onSetTarget={openTargets}/>
      <Card><View style={styles.row}><Heading title="Macros" detail={daily.target ? 'Consumed / your targets' : 'Set targets to see progress'}/><Text style={styles.muted}>P · C · F</Text></View><View style={styles.row}><MacroProgressCard label="Protein" consumed={daily.consumed.protein_g} target={daily.target?.protein_g ?? null} onSetTarget={openTargets}/><MacroProgressCard label="Carbs" consumed={daily.consumed.carbs_g} target={daily.target?.carbs_g ?? null} onSetTarget={openTargets}/><MacroProgressCard label="Fat" consumed={daily.consumed.fat_g} target={daily.target?.fat_g ?? null} onSetTarget={openTargets}/></View><Text style={styles.muted}>Fiber {daily.consumed.fiber_g.toFixed(1)} g</Text></Card>
      {!hasLogs ? <EmptyFoodState onAddFood={() => showPicker('Breakfast')}/> : null}
      {daily.meals.map((meal) => <MealSection key={meal.category} meal={meal} onAdd={() => showPicker(meal.category)} onSelect={(log) => { void selectLog(log); }} onDelete={confirmDeleteLog} onEdit={() => openMealEditor(meal.category)} onDeleteMeal={() => confirmDeleteMeal(meal.category)}/>)}
      <WaterTracker amount={daily.water_ml} target={daily.target?.water_target_ml ?? null} logs={daily.water_logs} onAdd={addWater} onEdit={openWaterEdit} onDelete={deleteWater} onSetTarget={openTargets}/>
      {weekly ? <WeeklyNutritionChart weekly={weekly}/> : null}
      <Text style={styles.muted}>Food values are estimates. Check labels for packaged foods. FORGE does not provide diet or medical advice.</Text>
    </> : null}
  </ScrollView></View>

  <ModalShell visible={pickerOpen} title={selectedFood ? 'Food details' : 'Search foods'} onClose={() => { setPickerOpen(false); setSelectedFood(null); }}>
    {selectedFood ? <>
      <QuantitySelector value={quantity} onChange={setQuantity} servingLabel={selectedFood.serving_label} servingGrams={selectedFood.serving_grams}/>
      {selectedCalculation ? <FoodDetailsCard food={selectedFood} quantityGrams={quantity} calories={selectedCalculation.calories} protein={selectedCalculation.protein} carbs={selectedCalculation.carbs} fat={selectedCalculation.fat}/> : <Text style={styles.error}>Enter a valid quantity above 0 g.</Text>}
      <Text style={styles.label}>Meal</Text><View style={styles.chipRow}>{MEAL_CATEGORIES.map((category) => <Pressable accessibilityRole="button" key={category} onPress={() => setSelectedMeal(category)} style={[styles.chip, category === selectedMeal && styles.activeChip]}><Text style={[styles.chipText, category === selectedMeal && styles.activeChipText]}>{category}</Text></Pressable>)}</View>
      <ActionButton label="Add to meal review" onPress={addSelectedFoodToReview}/>
      <Pressable accessibilityRole="button" onPress={() => setSelectedFood(null)}><Text style={styles.accent}>← Back to food search</Text></Pressable>
    </> : <>
      <FoodSearchBar value={query} onChange={setQuery}/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>{['All', ...FOOD_CATEGORIES].map((category) => <Pressable key={category} accessibilityRole="button" onPress={() => setFoodCategory(category === 'All' ? undefined : category as FoodCategory)} style={[styles.chip, (category === 'All' ? !foodCategory : foodCategory === category) && styles.activeChip]}><Text style={[styles.chipText, (category === 'All' ? !foodCategory : foodCategory === category) && styles.activeChipText]}>{category}</Text></Pressable>)}</ScrollView>
      <ActionButton label="＋ Create custom food" onPress={() => openCustomFood()}/>
      {foods.map((food) => <FoodResultCard key={food.id} food={food} onPress={() => { setSelectedFood(food); setQuantity(String(food.serving_grams)); }} onEdit={food.is_custom ? () => openCustomFood(food) : undefined} onDelete={food.is_custom ? () => confirmDeleteCustom(food) : undefined}/>)}
      {foods.length === 0 ? <Text style={styles.muted}>No foods match this search.</Text> : null}
      {stagedFoods.length ? <ActionButton label={`Review ${stagedFoods.length} ${stagedFoods.length === 1 ? 'food' : 'foods'}`} onPress={reviewStagedFoods}/> : null}
    </>}
  </ModalShell>

  <ModalShell visible={mealToEdit !== null} title="Edit meal" onClose={() => setMealToEdit(null)}>
    <Text style={styles.muted}>Move every food in this meal to another category for {dateLabel}.</Text>
    <View style={styles.chipRow}>{MEAL_CATEGORIES.map((category) => <Pressable accessibilityRole="button" accessibilityState={{ selected: category === editedMealCategory }} key={category} onPress={() => setEditedMealCategory(category)} style={[styles.chip, category === editedMealCategory && styles.activeChip]}><Text style={[styles.chipText, category === editedMealCategory && styles.activeChipText]}>{category === 'Evening snacks' ? 'Snacks' : category}</Text></Pressable>)}</View>
    <ActionButton label="Save meal category" onPress={() => { void saveMealCategory(); }}/>
  </ModalShell>

  <ModalShell visible={customOpen} title={editingCustom ? 'Edit custom food' : 'Create custom food'} onClose={() => setCustomOpen(false)}>
    <Text style={styles.muted}>Enter the nutrition values shown on your food label or a trusted source. Values are stored per 100 g.</Text>
    <Field label="Food name" value={foodForm.name} onChange={(value) => setFoodForm((form) => ({ ...form, name: value }))}/>
    <Text style={styles.label}>Category</Text><View style={styles.chipRow}>{FOOD_CATEGORIES.map((category) => <Pressable key={category} accessibilityRole="button" onPress={() => setFoodForm((form) => ({ ...form, category }))} style={[styles.chip, foodForm.category === category && styles.activeChip]}><Text style={[styles.chipText, foodForm.category === category && styles.activeChipText]}>{category}</Text></Pressable>)}</View>
    <View style={styles.rowFields}><Field label="Calories / 100 g" keyboard="decimal-pad" value={foodNumberText.calories} onChange={(v) => { setFoodNumberText((f) => ({ ...f, calories: v })); setFoodForm((f) => ({ ...f, calories: Number(v) })); }}/><Field label="Protein g / 100 g" keyboard="decimal-pad" value={foodNumberText.protein_g} onChange={(v) => { setFoodNumberText((f) => ({ ...f, protein_g: v })); setFoodForm((f) => ({ ...f, protein_g: Number(v) })); }}/></View>
    <View style={styles.rowFields}><Field label="Carbs g / 100 g" keyboard="decimal-pad" value={foodNumberText.carbs_g} onChange={(v) => { setFoodNumberText((f) => ({ ...f, carbs_g: v })); setFoodForm((f) => ({ ...f, carbs_g: Number(v) })); }}/><Field label="Fat g / 100 g" keyboard="decimal-pad" value={foodNumberText.fat_g} onChange={(v) => { setFoodNumberText((f) => ({ ...f, fat_g: v })); setFoodForm((f) => ({ ...f, fat_g: Number(v) })); }}/></View>
    <View style={styles.rowFields}><Field label="Fiber g / 100 g (optional)" keyboard="decimal-pad" value={foodNumberText.fiber_g} onChange={(v) => { setFoodNumberText((f) => ({ ...f, fiber_g: v })); setFoodForm((f) => ({ ...f, fiber_g: v.trim() === '' ? null : Number(v) })); }}/><Field label="Serving weight (g)" keyboard="decimal-pad" value={foodNumberText.serving_grams} onChange={(v) => { setFoodNumberText((f) => ({ ...f, serving_grams: v })); setFoodForm((f) => ({ ...f, serving_grams: Number(v) })); }}/></View>
    <View style={styles.rowFields}><Field label="Serving name" value={foodForm.serving_label} onChange={(v) => setFoodForm((form) => ({ ...form, serving_label: v }))}/><Field label="Preparation state" value={foodForm.preparation_state} onChange={(v) => setFoodForm((form) => ({ ...form, preparation_state: v }))}/></View>
    <ActionButton label={editingCustom ? 'Save custom food' : 'Create food'} onPress={() => { void saveCustomFood(); }}/>
  </ModalShell>

  <ModalShell visible={targetOpen} title="Your daily targets" onClose={() => setTargetOpen(false)}>
    <Text style={styles.muted}>Enter targets from your own plan or a qualified professional. FORGE does not calculate or recommend personalized targets.</Text>
    <Field label="Calories (kcal)" keyboard="decimal-pad" value={targetForm.calories} onChange={(v) => setTargetForm((form) => ({ ...form, calories: v }))}/>
    <View style={styles.rowFields}><Field label="Protein (g)" keyboard="decimal-pad" value={targetForm.protein_g} onChange={(v) => setTargetForm((form) => ({ ...form, protein_g: v }))}/><Field label="Carbohydrates (g)" keyboard="decimal-pad" value={targetForm.carbs_g} onChange={(v) => setTargetForm((form) => ({ ...form, carbs_g: v }))}/></View>
    <Field label="Fat (g)" keyboard="decimal-pad" value={targetForm.fat_g} onChange={(v) => setTargetForm((form) => ({ ...form, fat_g: v }))}/>
    <Field label="Water target (ml)" keyboard="decimal-pad" value={targetForm.water_target_ml} onChange={(v) => setTargetForm((form) => ({ ...form, water_target_ml: v }))}/>
    <ActionButton label="Save targets" onPress={() => { void saveTargets(); }}/>
  </ModalShell>

  <ModalShell visible={waterOpen} title="Edit water entry" onClose={() => setWaterOpen(false)}>
    <Field label="Water amount (ml)" keyboard="decimal-pad" value={waterQuantity} onChange={setWaterQuantity}/>
    <ActionButton label="Save water entry" onPress={() => { void saveWaterEdit(); }}/>
  </ModalShell>
  </Page>;
}
