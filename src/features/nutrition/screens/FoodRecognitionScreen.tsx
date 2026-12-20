import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, Card, Heading, Page } from '@/src/components/ui';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { radii, type ForgePalette } from '@/src/theme';
import { initialRecognitionScreenState, recognitionScreenReducer, summarizeRecognizedFoods, createManualFood, type EditableFoodFields, type FoodRecognitionService, type RecognizedFoodItem } from '../services/foodRecognition';
import { buildFoodReviewParams, FOOD_REVIEW_ROUTE } from '../services/foodReviewNavigation';
import { createId } from '@/src/utils/id';

const stylesFor = (palette: ForgePalette) => StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 36, gap: 16 },
  imageFrame: { borderWidth: 1, borderColor: palette.border, borderRadius: radii.md, overflow: 'hidden' },
  selectedImage: { width: '100%', height: 220, backgroundColor: palette.backgroundSecondary },
  card: { gap: 10 },
  text: { color: palette.text, fontSize: 14, lineHeight: 20, fontFamily: 'Manrope_400Regular' },
  muted: { color: palette.muted, fontSize: 12, lineHeight: 18, fontFamily: 'Manrope_400Regular' },
  label: { color: palette.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1, fontFamily: 'Manrope_800ExtraBold' },
  error: { color: '#FF7777', fontSize: 14, lineHeight: 20, fontFamily: 'Manrope_600SemiBold' },
  progressTrack: { height: 8, borderRadius: radii.pill, backgroundColor: palette.border, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: palette.accent, borderRadius: radii.pill },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  foodHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 48, height: 48, borderRadius: radii.sm, backgroundColor: palette.backgroundSecondary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImage: { width: 48, height: 48 },
  thumbText: { color: palette.accent, fontSize: 10, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' },
  foodName: { flex: 1, color: palette.text, fontSize: 16, fontWeight: '700', fontFamily: 'Manrope_700Bold' },
  confidence: { color: palette.accent, fontSize: 12, fontWeight: '700', fontFamily: 'Manrope_700Bold' },
  macros: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  macro: { color: palette.muted, fontSize: 12, fontFamily: 'Manrope_500Medium' },
  itemActions: { flexDirection: 'row', gap: 18, justifyContent: 'flex-end' },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  actionText: { color: palette.accent, fontSize: 13, fontWeight: '700', fontFamily: 'Manrope_700Bold' },
  destructive: { color: '#FF7777' },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryCell: { width: '48%', minHeight: 68, padding: 12, borderRadius: radii.sm, backgroundColor: palette.backgroundSecondary, justifyContent: 'space-between' },
  summaryValue: { color: palette.text, fontSize: 18, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' },
  summaryLabel: { color: palette.muted, fontSize: 11, fontFamily: 'Manrope_500Medium' },
  modal: { flex: 1, backgroundColor: palette.background, padding: 18, paddingTop: 28, gap: 14 },
  field: { gap: 5, flex: 1 },
  fieldLabel: { color: palette.muted, fontSize: 12, fontFamily: 'Manrope_500Medium' },
  input: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: palette.border, borderRadius: radii.sm, color: palette.text, backgroundColor: palette.backgroundSecondary, fontFamily: 'Manrope_500Medium' },
  fieldRow: { flexDirection: 'row', gap: 8 },
  mockBadge: { paddingHorizontal: 10, paddingVertical: 7, alignSelf: 'flex-start', borderWidth: 1, borderColor: palette.accent, borderRadius: radii.pill },
});

type EditorDraft = { id: string | null; fields: EditableFoodFields };
const emptyFields: EditableFoodFields = { name: '', servingSizeGrams: 100, calories: 0, proteinGrams: 0, carbohydrateGrams: 0, fatGrams: 0 };

export default function FoodRecognitionScreen({ service, onContinue }: { service: FoodRecognitionService; onContinue?: (result: { imageUri: string; items: RecognizedFoodItem[] }) => void }) {
  const { imageUri, date } = useLocalSearchParams<{ imageUri?: string; date?: string }>();
  const { palette } = useForgeTheme();
  const styles = useMemo(() => stylesFor(palette), [palette]);
  const router = useRouter();
  const [state, dispatch] = useReducer(recognitionScreenReducer, initialRecognitionScreenState);
  const [retryCount, setRetryCount] = useState(0);
  const [editor, setEditor] = useState<EditorDraft | null>(null);
  const [editorError, setEditorError] = useState('');
  const [progress] = useState(() => new Animated.Value(0));
  const scanningTextIndex = useRef(0);
  const [scanningText, setScanningText] = useState('Preparing your photo…');
  const summary = useMemo(() => summarizeRecognizedFoods(state.items), [state.items]);

  useEffect(() => {
    const uri = Array.isArray(imageUri) ? imageUri[0] : imageUri;
    if (!uri) {
      dispatch({ type: 'failure', error: 'The selected image is missing. Go back and choose an image again.' });
      return;
    }
    const controller = new AbortController();
    dispatch({ type: 'scanning' });
    void service.recognize({ imageUri: uri }, controller.signal)
      .then((result) => dispatch({ type: 'success', result }))
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) dispatch({ type: 'failure', error: cause instanceof Error ? cause.message : 'Food recognition failed. Please try again.' });
      });
    return () => controller.abort();
  }, [imageUri, retryCount, service]);

  useEffect(() => {
    if (state.status !== 'scanning') return;
    progress.setValue(0);
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(progress, { toValue: 1, duration: 950, useNativeDriver: false }),
      Animated.timing(progress, { toValue: 0, duration: 950, useNativeDriver: false }),
    ]));
    animation.start();
    const messages = ['Preparing your photo…', 'Reviewing the image…', 'Organizing sample results…'];
    const timer = setInterval(() => {
      scanningTextIndex.current = (scanningTextIndex.current + 1) % messages.length;
      setScanningText(messages[scanningTextIndex.current]);
    }, 850);
    return () => { animation.stop(); clearInterval(timer); };
  }, [progress, state.status]);

  const animatedWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['12%', '92%'] });

  function openEditor(item?: RecognizedFoodItem) {
    setEditor({ id: item?.id ?? null, fields: item ? {
      name: item.name, servingSizeGrams: item.servingSizeGrams, calories: item.calories,
      proteinGrams: item.proteinGrams, carbohydrateGrams: item.carbohydrateGrams, fatGrams: item.fatGrams,
    } : emptyFields });
    setEditorError('');
  }

  function saveEditor() {
    if (!editor) return;
    const fields = editor.fields;
    if (!fields.name.trim()) { setEditorError('Enter a food name.'); return; }
    const numbers = [fields.servingSizeGrams, fields.calories, fields.proteinGrams, fields.carbohydrateGrams, fields.fatGrams];
    if (numbers.some((value) => !Number.isFinite(value) || value < 0) || fields.servingSizeGrams <= 0) {
      setEditorError('Serving size must be above 0 g. Nutrient values must be zero or more.');
      return;
    }
    if (editor.id) {
      const original = state.items.find((item) => item.id === editor.id);
      if (original) dispatch({ type: 'replace', item: { ...original, ...fields } });
    } else {
      dispatch({ type: 'add', item: createManualFood(`manual-${Date.now()}`, fields) });
    }
    setEditor(null);
  }

  function continueToStage5C() {
    const uri = Array.isArray(imageUri) ? imageUri[0] : imageUri;
    if (!uri) return;
    if (onContinue) onContinue({ imageUri: uri, items: state.items });
    else router.push({ pathname: FOOD_REVIEW_ROUTE, params: buildFoodReviewParams(uri, state.items, { date: Array.isArray(date) ? date[0] : date, mealCategory: 'Breakfast', submissionId: createId('nutrition-entry') }) });
  }

  const selectedUri = Array.isArray(imageUri) ? imageUri[0] : imageUri;
  return <Page><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.row}><Heading title="Food recognition" detail="Review the items found in your meal photo." /><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.action}><Text style={styles.actionText}>Back</Text></Pressable></View>
    {selectedUri ? <View style={styles.imageFrame}><Image accessibilityLabel="Image being reviewed" source={{ uri: selectedUri }} style={styles.selectedImage} resizeMode="cover" /></View> : null}

    {state.status === 'scanning' ? <Card style={styles.card}>
      <View style={styles.row}><ActivityIndicator color={palette.accent} /><Text style={[styles.text, { flex: 1 }]}>{scanningText}</Text></View>
      <View accessibilityRole="progressbar" style={styles.progressTrack}><Animated.View style={[styles.progressFill, { width: animatedWidth }]} /></View>
      <Text style={styles.muted}>Development preview: loading local sample results. No AI inference is running.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.action}><Text style={styles.actionText}>Cancel scan</Text></Pressable>
    </Card> : null}

    {state.status === 'error' ? <Card style={styles.card}>
      <Text style={styles.label}>SCAN COULD NOT FINISH</Text><Text accessibilityRole="alert" style={styles.error}>{state.error}</Text>
      <ActionButton label="Retry scan" onPress={() => setRetryCount((count) => count + 1)} />
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.action}><Text style={styles.actionText}>Back to image selection</Text></Pressable>
    </Card> : null}

    {state.status === 'results' || state.status === 'empty' ? <>
      {state.result?.provider === 'mock' ? <View style={styles.mockBadge}><Text style={styles.label}>DEVELOPMENT MOCK · NOT AI</Text></View> : null}
      <Text style={styles.muted}>Sample estimates only. Nothing here has been saved to your food log.</Text>
      {state.status === 'empty' ? <Card style={styles.card}>
        <Text style={styles.foodName}>No foods detected</Text><Text style={styles.muted}>The sample recognition returned no items. Add a food manually or retry with another image.</Text>
        <ActionButton label="＋ Add food manually" onPress={() => openEditor()} />
        <Pressable accessibilityRole="button" onPress={() => setRetryCount((count) => count + 1)} style={styles.action}><Text style={styles.actionText}>Retry scan</Text></Pressable>
      </Card> : <>
        <View><Heading title="Detected items" detail={`${summary.itemCount} ${summary.itemCount === 1 ? 'item' : 'items'} to review`} />
          {state.items.map((item) => <RecognizedFoodCard key={item.id} item={item} styles={styles} onEdit={() => openEditor(item)} onRemove={() => dispatch({ type: 'remove', id: item.id })} />)}
        </View>
        <ActionButton label="＋ Add another food manually" onPress={() => openEditor()} />
      </>}
      <Card style={styles.card}>
        <Heading title="Estimated total" detail="Updates when you edit the items above" />
        <View style={styles.summaryGrid}>
          <SummaryCell styles={styles} label="Calories" value={`${Math.round(summary.calories)} kcal`} />
          <SummaryCell styles={styles} label="Protein" value={`${summary.proteinGrams.toFixed(1)} g`} />
          <SummaryCell styles={styles} label="Carbohydrates" value={`${summary.carbohydrateGrams.toFixed(1)} g`} />
          <SummaryCell styles={styles} label="Fat" value={`${summary.fatGrams.toFixed(1)} g`} />
        </View>
      </Card>
      <ActionButton label="Continue to Stage 5C" onPress={continueToStage5C} />
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.action}><Text style={styles.actionText}>Back to image selection</Text></Pressable>
    </> : null}
  </ScrollView>
  <FoodItemEditor visible={editor !== null} draft={editor} error={editorError} palette={palette} onClose={() => setEditor(null)} onChange={(fields) => setEditor((current) => current ? { ...current, fields } : current)} onSave={saveEditor} />
  </Page>;
}

function RecognizedFoodCard({ item, styles, onEdit, onRemove }: { item: RecognizedFoodItem; styles: ReturnType<typeof stylesFor>; onEdit: () => void; onRemove: () => void }) {
  return <Card style={styles.card}>
    <View style={styles.foodHeader}><View style={styles.thumb}>{item.thumbnailUri ? <Image source={{ uri: item.thumbnailUri }} style={styles.thumbImage} /> : <Text style={styles.thumbText}>FOOD</Text>}</View>
      <Text style={styles.foodName}>{item.name}</Text><Text style={styles.confidence}>{item.source === 'manual' ? 'Manual' : item.source === 'barcode' ? 'Product mock' : `${Math.round(item.confidence * 100)}%`}</Text></View>
    <Text style={styles.muted}>Serving {item.servingSizeGrams} g · {Math.round(item.calories)} kcal</Text>
    <View style={styles.macros}><Text style={styles.macro}>P {item.proteinGrams.toFixed(1)} g</Text><Text style={styles.macro}>C {item.carbohydrateGrams.toFixed(1)} g</Text><Text style={styles.macro}>F {item.fatGrams.toFixed(1)} g</Text></View>
    <View style={styles.itemActions}><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} onPress={onEdit} style={styles.action}><Text style={styles.actionText}>Edit</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} onPress={onRemove} style={styles.action}><Text style={[styles.actionText, styles.destructive]}>Remove</Text></Pressable></View>
  </Card>;
}

function SummaryCell({ styles, label, value }: { styles: ReturnType<typeof stylesFor>; label: string; value: string }) {
  return <View style={styles.summaryCell}><Text style={styles.summaryValue}>{value}</Text><Text style={styles.summaryLabel}>{label}</Text></View>;
}

function FoodItemEditor({ visible, draft, error, palette, onClose, onChange, onSave }: { visible: boolean; draft: EditorDraft | null; error: string; palette: ForgePalette; onClose: () => void; onChange: (fields: EditableFoodFields) => void; onSave: () => void }) {
  const styles = useMemo(() => stylesFor(palette), [palette]);
  if (!draft) return null;
  const setText = (key: keyof EditableFoodFields, value: string) => onChange({ ...draft.fields, [key]: key === 'name' ? value : value === '' ? 0 : Number(value) });
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modal}>
      <View style={styles.row}><Text style={styles.foodName}>{draft.id ? 'Edit food item' : 'Add food item'}</Text><Pressable accessibilityRole="button" onPress={onClose} style={styles.action}><Text style={styles.actionText}>Close</Text></Pressable></View>
      <EditorField label="Food name" value={draft.fields.name} onChange={(value) => setText('name', value)} styles={styles} palette={palette} />
      <View style={styles.fieldRow}><EditorField label="Serving size (g)" value={String(draft.fields.servingSizeGrams)} onChange={(value) => setText('servingSizeGrams', value)} keyboard="decimal-pad" styles={styles} palette={palette} /><EditorField label="Calories (kcal)" value={String(draft.fields.calories)} onChange={(value) => setText('calories', value)} keyboard="decimal-pad" styles={styles} palette={palette} /></View>
      <View style={styles.fieldRow}><EditorField label="Protein (g)" value={String(draft.fields.proteinGrams)} onChange={(value) => setText('proteinGrams', value)} keyboard="decimal-pad" styles={styles} palette={palette} /><EditorField label="Carbohydrates (g)" value={String(draft.fields.carbohydrateGrams)} onChange={(value) => setText('carbohydrateGrams', value)} keyboard="decimal-pad" styles={styles} palette={palette} /></View>
      <EditorField label="Fat (g)" value={String(draft.fields.fatGrams)} onChange={(value) => setText('fatGrams', value)} keyboard="decimal-pad" styles={styles} palette={palette} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <ActionButton label="Save item" onPress={onSave} />
    </ScrollView></View>
  </Modal>;
}

function EditorField({ label, value, onChange, keyboard = 'default', styles, palette }: { label: string; value: string; onChange: (value: string) => void; keyboard?: 'default' | 'decimal-pad'; styles: ReturnType<typeof stylesFor>; palette: ForgePalette }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType={keyboard} style={styles.input} placeholderTextColor={palette.muted} /></View>;
}
