import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useRouter } from 'expo-router';
import { EmptyState, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { CalisthenicsRepository } from '../repositories/CalisthenicsRepository';
import type { CalisthenicsExercise, MovementType } from '../types';
import { Chip, ExerciseCard, SearchInput } from '@/src/features/workouts/components/WorkoutUI';

const MOVEMENTS: { value: MovementType | undefined; label: string }[] = [{ value: undefined, label: 'All' }, { value: 'push', label: 'Push' }, { value: 'pull', label: 'Pull' }, { value: 'core', label: 'Core' }, { value: 'legs', label: 'Legs' }, { value: 'static_skill', label: 'Static skills' }, { value: 'dynamic_skill', label: 'Dynamic skills' }];
function stylesFor(palette: ForgePalette) { return StyleSheet.create({ content: { padding: 16, gap: 13, paddingBottom: 36 }, title: { color: palette.text, fontSize: 26, fontFamily: 'Manrope_800ExtraBold', fontWeight: '900' }, detail: { color: palette.muted, fontSize: 13, fontFamily: 'Manrope_400Regular' }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, label: { color: palette.text, fontFamily: 'Manrope_700Bold', fontWeight: '800' }, error: { color: '#FF8179' } }); }

export default function CalisthenicsExerciseLibraryScreen() {
  const { palette } = useForgeTheme(); const styles = useMemo(() => stylesFor(palette), [palette]); const db = useSQLiteContext(); const router = useRouter();
  const repo = useMemo(() => new CalisthenicsRepository(db), [db]); const [query, setQuery] = useState(''); const [movement, setMovement] = useState<MovementType>(); const [rows, setRows] = useState<CalisthenicsExercise[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; void repo.searchExercises(query, movement).then((result) => { if (alive) setRows(result); }).catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Exercise catalog could not be loaded.'); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [movement, query, repo]);
  if (loading) return <Page><LoadingState label="Loading calisthenics exercises" /></Page>;
  return <Page><ScrollView contentContainerStyle={styles.content}><Text style={styles.title}>Calisthenics library</Text><Text style={styles.detail}>{rows.length} curated bodyweight movements and skill drills</Text><SearchInput value={query} onChange={setQuery} /><View style={styles.wrap}>{MOVEMENTS.map((item) => <Chip key={item.label} label={item.label} selected={movement === item.value} onPress={() => setMovement(item.value)} />)}</View>{error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}{rows.length ? rows.map((exercise) => <ExerciseCard key={exercise.id} title={exercise.name} detail={`${exercise.movement_type.replace('_', ' ')} · ${exercise.difficulty} · ${exercise.training_type.replace('_', ' ')}`} onPress={() => router.push(`/calisthenics/exercises/${exercise.id}`)} />) : <EmptyState title="No matching movements" detail="Try a different search or training category." />}</ScrollView></Page>;
}
