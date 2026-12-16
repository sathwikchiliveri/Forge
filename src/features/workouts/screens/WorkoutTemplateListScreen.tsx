import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useRouter } from 'expo-router';
import { ActionButton, EmptyState, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { WorkoutRepository } from '../repositories/WorkoutRepository';
import type { WorkoutTemplate } from '../types';
import { ExerciseCard } from '../components/WorkoutUI';

function createStyles(palette: ForgePalette) { return StyleSheet.create({ page: { flex: 1, backgroundColor: palette.background }, content: { padding: 16, gap: 14, paddingBottom: 36 }, title: { fontFamily: 'Manrope_400Regular', color: palette.text, fontSize: 26, fontWeight: '900' }, detail: { fontFamily: 'Manrope_400Regular', color: palette.muted, fontSize: 13 }, row: { flexDirection: 'row', gap: 8 }, flex: { flex: 1 }, error: { fontFamily: 'Manrope_400Regular', color: '#FF8179' } }); }
export default function WorkoutTemplateListScreen() {
  const { palette } = useForgeTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const db = useSQLiteContext(); const router = useRouter(); const repo = useMemo(() => new WorkoutRepository(db), [db]);
  const [rows, setRows] = useState<WorkoutTemplate[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void repo.getTemplates().then((result) => { if (active) { setRows(result); setError(''); } }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Workout templates failed to load.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [repo]);
  if (loading) return <Page><LoadingState label="Loading workout templates" /></Page>;
  return <Page><ScrollView style={styles.page} contentContainerStyle={styles.content}><Text style={styles.title}>Workout templates</Text><Text style={styles.detail}>Build once, then follow the same plan each session.</Text>{error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}<ActionButton label="Create template" onPress={() => router.push('./new')} />{rows.length ? rows.map((item) => <ExerciseCard key={item.id} title={item.name} detail={`${item.exercises.length} exercises · ${item.exercises.reduce((sum, exercise) => sum + exercise.target_sets, 0)} working sets${item.description ? ` · ${item.description}` : ''}`} trailing="OPEN" onPress={() => router.push(`./${item.id}?mode=view`)} />) : <EmptyState title="No workout templates" detail="Add exercises, set your rep targets, and save a reusable routine." />}</ScrollView></Page>;
}
