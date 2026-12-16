import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Card, EmptyState, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { WorkoutRepository } from '../repositories/WorkoutRepository';
import type { WorkoutSession } from '../types';

function createStyles(palette: ForgePalette) { return StyleSheet.create({ page: { flex: 1, backgroundColor: palette.background }, content: { padding: 16, gap: 14, paddingBottom: 36 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, title: { fontFamily: 'Manrope_400Regular', color: palette.text, fontSize: 26, fontWeight: '900' }, heading: { fontFamily: 'Manrope_800ExtraBold', color: palette.text, fontSize: 18, fontWeight: '800' }, muted: { fontFamily: 'Manrope_400Regular', color: palette.muted, fontSize: 13 }, accent: { fontFamily: 'Manrope_400Regular', color: palette.accent, fontWeight: '800' }, error: { fontFamily: 'Manrope_400Regular', color: '#FF8179' } }); }
function durationText(seconds: number): string { return `${Math.floor(seconds / 60)} min ${seconds % 60} sec`; }
export default function WorkoutHistoryDetailScreen() {
  const { palette } = useForgeTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { id } = useLocalSearchParams<{ id: string }>(); const db = useSQLiteContext(); const repo = useMemo(() => new WorkoutRepository(db), [db]); const [session, setSession] = useState<WorkoutSession | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; void repo.getCompletedSession(id).then((value) => { if (alive) setSession(value); }).catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Workout history could not be loaded.'); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [id, repo]);
  if (loading) return <Page><LoadingState label="Loading workout details" /></Page>;
  if (!session) return <Page><EmptyState title="Session not found" detail={error || 'This completed session is unavailable.'} /></Page>;
  const completedSets = session.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((set) => Boolean(set.completed_at)).length, 0);
  const volume = session.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((set) => Boolean(set.completed_at)).reduce((exerciseSum, set) => exerciseSum + (set.reps ?? 0) * (set.weight_kg ?? 0), 0), 0);
  return <Page><ScrollView style={styles.page} contentContainerStyle={styles.content}><Text style={styles.title}>{session.name}</Text><Text style={styles.muted}>{new Date(session.started_at).toLocaleString()} · {durationText(session.elapsed_seconds)}</Text><View style={styles.row}><Card style={{ flex: 1 }}><Text style={styles.muted}>Completed sets</Text><Text style={styles.title}>{completedSets}</Text></Card><Card style={{ flex: 1 }}><Text style={styles.muted}>Volume</Text><Text style={styles.title}>{Math.round(volume)} kg</Text></Card></View><Text style={styles.heading}>Exercises</Text>{session.exercises.map((exercise) => <Card key={exercise.id}><Text style={styles.heading}>{exercise.exercise.name}</Text><Text style={styles.muted}>{exercise.exercise.category} · {exercise.exercise.target_muscles.join(', ')}</Text>{exercise.sets.map((set) => <View key={set.id} style={[styles.row, { marginTop: 5 }]}><Text style={styles.muted}>Set {set.set_number}</Text><Text style={styles.accent}>{set.completed_at ? (set.hold_seconds !== null ? set.hold_seconds + " sec hold" : (set.reps ?? "—") + " reps") + (set.weight_kg === null ? "" : " · " + set.weight_kg + " kg") + (set.assistance_level === 0 ? "" : " · assistance " + set.assistance_level + "/3") : "Not completed"}</Text></View>)}</Card>)}</ScrollView></Page>;
}
