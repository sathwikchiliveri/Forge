import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActionButton, Card, EmptyState, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { WorkoutRepository } from '../repositories/WorkoutRepository';
import type { Exercise, ExerciseProgress, PersonalRecord } from '../types';
import { compareExerciseSessions } from '../services/progression';
import { ExerciseCard } from '../components/WorkoutUI';

function createStyles(palette: ForgePalette) { return StyleSheet.create({ page: { flex: 1, backgroundColor: palette.background }, content: { padding: 16, gap: 14, paddingBottom: 36 }, title: { fontFamily: 'Manrope_400Regular', color: palette.text, fontSize: 26, fontWeight: '900' }, label: { fontFamily: 'Manrope_400Regular', color: palette.accent, fontWeight: '800' }, body: { fontFamily: 'Manrope_400Regular', color: palette.muted, fontSize: 14, lineHeight: 22 }, error: { fontFamily: 'Manrope_400Regular', color: '#FF8179' } }); }

export default function ExerciseDetailsScreen() {
  const { palette } = useForgeTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { id } = useLocalSearchParams<{ id: string }>(); const db = useSQLiteContext(); const repo = useMemo(() => new WorkoutRepository(db), [db]); const router = useRouter();
  const [exercise, setExercise] = useState<Exercise | null>(null); const [progress, setProgress] = useState<ExerciseProgress[]>([]); const [records, setRecords] = useState<PersonalRecord[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; void Promise.all([repo.getExercise(id), repo.getProgress(id), repo.getPersonalRecords(id)]).then(([item, history, prs]) => { if (alive) { setExercise(item); setProgress(history); setRecords(prs); } }).catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Exercise details failed to load.'); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [id, repo]);
  async function addToWorkout() { try { let session = await repo.getActiveSession(); if (!session) { await repo.startSession(); session = await repo.getActiveSession(); } if (session && !session.exercises.some((item) => item.exercise.id === id)) await repo.addExerciseToSession(session.id, id); router.push('../session'); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not add exercise.'); } }
  if (loading) return <Page><LoadingState label="Loading exercise" /></Page>;
  if (!exercise) return <Page><EmptyState title="Exercise unavailable" detail={error || 'This exercise is not in the local catalog.'} /></Page>;
  const comparison = progress.length > 1 ? compareExerciseSessions(progress[0], progress[1]) : null;
  return <Page><ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.label}>{exercise.category.toUpperCase()} / {exercise.equipment_group.toUpperCase()}</Text><Text style={styles.title}>{exercise.name}</Text>
    <Card><Text style={styles.label}>Target muscles</Text><Text style={styles.body}>{exercise.target_muscles.join(' · ')}</Text><Text style={styles.label}>How to perform</Text><Text style={styles.body}>{exercise.instructions}</Text><Text style={styles.body}>Equipment: {exercise.equipment ?? 'Bodyweight'}</Text></Card>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}<ActionButton label="Add to active workout" onPress={() => { void addToWorkout(); }} />
    <Text style={styles.title}>Strength progression</Text>
    {comparison ? <Card><Text style={styles.label}>Latest session vs previous</Text><Text style={styles.body}>Weight {comparison.weight_delta_kg > 0 ? '+' : ''}{comparison.weight_delta_kg} kg · Reps {comparison.reps_delta > 0 ? '+' : ''}{comparison.reps_delta} · Volume {comparison.volume_delta_kg > 0 ? '+' : ''}{comparison.volume_delta_kg} kg</Text></Card> : null}
    {records.length ? records.map((record) => <Card key={record.record_type}><Text style={styles.body}>{record.record_type === 'max_weight' ? 'Best completed weight' : 'Most reps in a set'}</Text><Text style={styles.title}>{record.value}{record.record_type === 'max_weight' ? ' kg' : ' reps'}</Text></Card>) : <EmptyState title="No personal records yet" detail="Complete sets for this exercise to build your progression history." />}
    {progress.map((row) => <ExerciseCard key={row.session_id} title={new Date(row.date).toLocaleDateString()} detail={`${row.session_name} · max ${row.max_weight_kg ?? 0} kg × ${row.max_reps ?? 0} reps · ${Math.round(row.total_volume_kg)} kg volume`} onPress={() => router.push({ pathname: '../history/', params: { id: row.session_id } })} />)}
  </ScrollView></Page>;
}
