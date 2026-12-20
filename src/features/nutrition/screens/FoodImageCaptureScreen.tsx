import { useReducer } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ActionButton, Card, Heading, Page } from '@/src/components/ui';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { radii, type ForgePalette } from '@/src/theme';
import { chooseFoodImage, FoodImagePickerError, foodImageSelectionReducer, initialFoodImageSelection, type FoodImageSource, type SelectedFoodImage } from '../services/foodImagePicker';
import { buildFoodRecognitionParams, FOOD_RECOGNITION_ROUTE } from '../services/foodRecognitionNavigation';
import { useLocalSearchParams } from 'expo-router';

const stylesFor = (palette: ForgePalette) => StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 28, gap: 18 },
  description: { color: palette.muted, fontSize: 14, lineHeight: 21, fontFamily: 'Manrope_400Regular' },
  preview: { width: '100%', height: 340, borderRadius: radii.md, backgroundColor: palette.backgroundSecondary },
  previewFrame: { overflow: 'hidden', borderRadius: radii.md, borderWidth: 1, borderColor: palette.border },
  actions: { gap: 10 },
  secondary: { minHeight: 48, borderRadius: radii.pill, borderWidth: 1, borderColor: palette.border, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18 },
  secondaryText: { color: palette.text, fontSize: 14, fontWeight: '700', fontFamily: 'Manrope_700Bold' },
  error: { color: '#FF7777', fontSize: 13, lineHeight: 19, fontFamily: 'Manrope_500Medium' },
  status: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 40 },
  meta: { color: palette.muted, fontSize: 12, fontFamily: 'Manrope_400Regular' },
});

export default function FoodImageCaptureScreen({ onContinue }: { onContinue?: (image: SelectedFoodImage) => void }) {
  const { palette } = useForgeTheme();
  const styles = stylesFor(palette);
  const router = useRouter();
  const { date } = useLocalSearchParams<{ date?: string }>();
  const [state, dispatch] = useReducer(foodImageSelectionReducer, initialFoodImageSelection);

  async function openPicker(source: FoodImageSource) {
    dispatch({ type: 'loading' });
    try {
      const image = await chooseFoodImage(source);
      dispatch(image ? { type: 'selected', image } : { type: 'cancelled' });
    } catch (error) {
      const permissionDenied = error instanceof FoodImagePickerError && error.code === 'permission-denied';
      dispatch({ type: 'failed', permissionDenied, error: error instanceof Error ? error.message : 'Could not select this image.' });
    }
  }

  function continueWithImage() {
    if (!state.image) return;
    if (onContinue) {
      onContinue(state.image);
      return;
    }
    router.push({ pathname: FOOD_RECOGNITION_ROUTE, params: buildFoodRecognitionParams(state.image, Array.isArray(date) ? date[0] : date) });
  }

  return <Page><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <Heading title="Scan a meal" detail="Add a clear photo of your food. Recognition and nutrition estimates are not available yet." />
    {state.image ? <>
      <View style={styles.previewFrame}><Image accessibilityLabel="Selected food image preview" source={{ uri: state.image.uri }} style={styles.preview} resizeMode="cover" /></View>
      <Text style={styles.meta}>{state.image.width} × {state.image.height}{state.image.fileSize ? ` · ${(state.image.fileSize / 1_000_000).toFixed(1)} MB` : ''}</Text>
      <View style={styles.actions}>
        <ActionButton label={state.loading ? 'Opening camera…' : 'Retake photo'} onPress={() => { void openPicker('camera'); }} />
        <Pressable accessibilityRole="button" disabled={state.loading} onPress={() => { void openPicker('gallery'); }} style={styles.secondary}><Text style={styles.secondaryText}>Choose another image</Text></Pressable>
      </View>
      <ActionButton label="Continue" onPress={continueWithImage} />
    </> : <Card>
      <Text style={styles.description}>Choose a new photo or select an existing food image. Your selection stays in temporary app storage and is not added to your nutrition log.</Text>
      <View style={styles.actions}>
        <ActionButton label={state.loading ? 'Opening camera…' : 'Take a photo'} onPress={() => { void openPicker('camera'); }} />
        <Pressable accessibilityRole="button" disabled={state.loading} onPress={() => { void openPicker('gallery'); }} style={styles.secondary}><Text style={styles.secondaryText}>Choose from gallery</Text></Pressable>
      </View>
    </Card>}
    {state.loading ? <View accessibilityRole="progressbar" style={styles.status}><ActivityIndicator color={palette.accent} /><Text style={styles.description}>Preparing image picker…</Text></View> : null}
    {state.error ? <View><Text accessibilityRole="alert" style={styles.error}>{state.error}</Text>{state.permissionDenied ? <Pressable accessibilityRole="button" onPress={() => { void Linking.openSettings(); }} style={[styles.secondary, { marginTop: 10 }]}><Text style={styles.secondaryText}>Open settings</Text></Pressable> : null}</View> : null}
    <Pressable accessibilityRole="button" disabled={state.loading} onPress={() => router.back()} style={styles.secondary}><Text style={styles.secondaryText}>Cancel</Text></Pressable>
  </ScrollView></Page>;
}
