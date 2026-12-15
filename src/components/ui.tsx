import { useMemo, type PropsWithChildren, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radii, spacing, type ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';

function createStyles(palette: ForgePalette) {
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: palette.background, paddingHorizontal: spacing.md, paddingTop: spacing.md },
    card: { backgroundColor: palette.surface, borderRadius: radii.md, padding: spacing.md, borderWidth: 1, borderColor: palette.border, gap: spacing.sm },
    heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: spacing.sm },
    title: { fontSize: 20, fontWeight: '700', color: palette.text, fontFamily: 'Manrope_700Bold' },
    muted: { color: palette.muted, fontSize: 13, fontFamily: 'Manrope_400Regular' },
    button: { backgroundColor: palette.accent, minHeight: 48, borderRadius: radii.pill, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg },
    buttonText: { color: palette.background, fontSize: 14, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' },
    metric: { flex: 1, minHeight: 100, justifyContent: 'space-between' }, metricTop: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
    value: { color: palette.text, fontSize: 25, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' }, unit: { color: palette.muted, fontSize: 13, fontWeight: '500', fontFamily: 'Manrope_500Medium' },
    track: { height: 7, borderRadius: radii.pill, backgroundColor: palette.border, overflow: 'hidden' }, fill: { height: '100%', borderRadius: radii.pill, backgroundColor: palette.accent },
    ring: { width: 64, height: 64, borderRadius: radii.pill, borderWidth: 5, borderColor: palette.accent, justifyContent: 'center', alignItems: 'center' }, ringValue: { color: palette.text, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' },
    state: { flex: 1, gap: spacing.md, alignItems: 'center', justifyContent: 'center' },
  });
}
function useUIStyles() { const { palette } = useForgeTheme(); return useMemo(() => createStyles(palette), [palette]); }
export function Page({ children }: PropsWithChildren) { const { palette } = useForgeTheme(); const styles = useUIStyles(); return <SafeAreaView edges={['top']} style={[styles.page, { backgroundColor: palette.background }]}>{children}</SafeAreaView>; }
export function Card({ children, style }: PropsWithChildren<{ style?: object }>) { const styles = useUIStyles(); return <View style={[styles.card, style]}>{children}</View>; }
export function Heading({ title, detail }: { title: string; detail?: string }) { const styles = useUIStyles(); return <View style={styles.heading}><Text style={styles.title}>{title}</Text>{detail ? <Text style={styles.muted}>{detail}</Text> : null}</View>; }
export function ActionButton({ label, onPress }: { label: string; onPress?: () => void }) { const styles = useUIStyles(); return <Pressable accessibilityRole="button" onPress={onPress} style={styles.button}><Text style={styles.buttonText}>{label}</Text></Pressable>; }
export function Metric({ label, value, unit, icon }: { label: string; value: string; unit?: string; icon?: ReactNode }) { const styles = useUIStyles(); return <Card style={styles.metric}><View style={styles.metricTop}>{icon}<Text style={styles.muted}>{label}</Text></View><Text style={styles.value}>{value}<Text style={styles.unit}>{unit}</Text></Text></Card>; }
export function ProgressBar({ value, total }: { value: number; total: number }) { const styles = useUIStyles(); const width = `${Math.max(0, Math.min(100, total ? value / total * 100 : 0))}%` as `${number}%`; return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: value }} style={styles.track}><View style={[styles.fill, { width }]} /></View>; }
export function ProgressRing({ value, total }: { value: number; total: number }) { const styles = useUIStyles(); return <View style={styles.ring}><Text style={styles.ringValue}>{total ? Math.round(value / total * 100) : 0}%</Text></View>; }
export function LoadingState({ label = 'Loading' }: { label?: string }) { const { palette } = useForgeTheme(); const styles = useUIStyles(); return <View style={styles.state}><ActivityIndicator color={palette.accent} /><Text style={styles.muted}>{label}</Text></View>; }
export function EmptyState({ title, detail }: { title: string; detail: string }) { const styles = useUIStyles(); return <Card><Text style={styles.title}>{title}</Text><Text style={styles.muted}>{detail}</Text></Card>; }
