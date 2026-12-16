import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useRouter } from 'expo-router';
import { EmptyState, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { WorkoutRepository } from '../repositories/WorkoutRepository';
import type { WorkoutHistoryItem } from '../types';
import { ExerciseCard } from '../components/WorkoutUI';

function createStyles(palette: ForgePalette) { return StyleSheet.create({ page: { flex: 1, backgroundColor: palette.background }, content: { padding: 16, gap: 14, paddingBottom: 36 }, title: { fontFamily: 'Manrope_400Regular', color: palette.text, fontSize: 26, fontWeight: '900' }, muted: { fontFamily: 'Manrope_400Regular', color: palette.muted, fontSize: 13 }, error: { fontFamily: 'Manrope_400Regular', color: '#FF8179' } }); }
export default function WorkoutHistoryScreen() {
  const { palette } = useForgeTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const db = useSQLiteContext(); const repo = useMemo(() => new WorkoutRepository(db), [db]); const router = useRouter(); const [rows, setRows] = useState<WorkoutHistoryItem[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void repo.getHistory().then((result) => { if (active) { setRows(result); setError(''); } }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'History could not be loaded.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [repo]);
  if (loading) return <Page><LoadingState label="Loading workout history" /></Page>;
  return <Page><ScrollView style={styles.page} contentContainerStyle={styles.content}><Text style={styles.title}>Workout history</Text><Text style={styles.muted}>Completed sessions saved on this device.</Text>{error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}{rows.length ? rows.map((item) => <ExerciseCard key={item.id} title={item.name} detail={`${new Date(item.started_at).toLocaleString()} - ${Math.round(item.duration_seconds / 60)} min - ${item.exercise_count} movements - ${item.completed_sets} sets - ${Math.round(item.total_volume_kg)} kg volume`} onPress={() => router.push(`./${item.id}`)} />) : <EmptyState title="No completed workouts yet" detail="Once you finish your first session, its exercises and training volume will show up here." />}</ScrollView></Page>;
}
