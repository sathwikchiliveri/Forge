import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { radii, type ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { Card } from '@/src/components/ui';

function createStyles(palette: ForgePalette) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    input: { minHeight: 46, paddingHorizontal: 12, color: palette.text, backgroundColor: palette.backgroundSecondary, borderColor: palette.border, borderWidth: 1, borderRadius: radii.sm, fontFamily: 'Manrope_400Regular' },
    flex: { flex: 1 }, chip: { minHeight: 40, borderRadius: radii.pill, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' },
    selected: { backgroundColor: palette.accent, borderColor: palette.accent }, text: { color: palette.text, fontWeight: '600', fontSize: 13, fontFamily: 'Manrope_600SemiBold' }, selectedText: { color: palette.background },
    title: { color: palette.text, fontSize: 16, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' }, detail: { color: palette.muted, fontSize: 12, lineHeight: 18, fontFamily: 'Manrope_400Regular' },
    iconButton: { padding: 10, minHeight: 42, justifyContent: 'center' }, action: { color: palette.accent, fontWeight: '800', fontSize: 13, fontFamily: 'Manrope_700Bold' },
  });
}
function useWorkoutStyles() { const { palette } = useForgeTheme(); return useMemo(() => createStyles(palette), [palette]); }

export function SearchInput({ value, onChange, placeholder = 'Search exercises' }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const styles = useWorkoutStyles(); const { palette } = useForgeTheme();
  return <TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={palette.muted} style={styles.input} />;
}
export function TextField({ label, value, onChange, keyboardType = 'default', multiline = false }: { label: string; value: string; onChange: (value: string) => void; keyboardType?: 'default' | 'numeric' | 'decimal-pad'; multiline?: boolean }) {
  const styles = useWorkoutStyles(); const { palette } = useForgeTheme();
  return <View style={{ gap: 5 }}><Text style={styles.detail}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType={keyboardType} multiline={multiline} placeholderTextColor={palette.muted} style={[styles.input, multiline && { minHeight: 78, paddingTop: 10, textAlignVertical: 'top' }]} /></View>;
}
export function Chip({ label, selected = false, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const styles = useWorkoutStyles();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.selected]}><Text style={[styles.text, selected && styles.selectedText]}>{label}</Text></Pressable>;
}
export function ExerciseCard({ title, detail, onPress, trailing }: { title: string; detail: string; onPress: () => void; trailing?: string }) {
  const styles = useWorkoutStyles();
  return <Card><View style={styles.row}><Pressable accessibilityRole="button" onPress={onPress} style={[styles.flex, { gap: 5 }]}><Text style={styles.title}>{title}</Text><Text style={styles.detail}>{detail}</Text></Pressable>{trailing ? <Text style={styles.action}>{trailing}</Text> : null}</View></Card>;
}
export function TextAction({ label, onPress, destructive = false }: { label: string; onPress: () => void; destructive?: boolean }) {
  const styles = useWorkoutStyles();
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.iconButton}><Text style={[styles.action, destructive && { color: '#FF8179' }]}>{label}</Text></Pressable>;
}
