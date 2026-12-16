import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useRouter } from 'expo-router';
import { EmptyState, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { EQUIPMENT_GROUPS, MUSCLE_GROUPS, type EquipmentGroup, type Exercise, type MuscleGroup } from '../types';
import { WorkoutRepository } from '../repositories/WorkoutRepository';
import { Chip, ExerciseCard, SearchInput } from '../components/WorkoutUI';

function createStyles(palette: ForgePalette) { return StyleSheet.create({ page: { flex: 1, backgroundColor: palette.background }, content: { padding: 16, gap: 14, paddingBottom: 36 }, title: { fontFamily: 'Manrope_400Regular', color: palette.text, fontSize: 26, fontWeight: '900' }, detail: { fontFamily: 'Manrope_400Regular', color: palette.muted, fontSize: 13 }, heading: { fontFamily: 'Manrope_800ExtraBold', color: palette.text, fontSize: 15, fontWeight: '800' }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, error: { fontFamily: 'Manrope_400Regular', color: '#FF8179' } }); }

export default function ExerciseLibraryScreen() {
  const { palette } = useForgeTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const db = useSQLiteContext(); const router = useRouter(); const repo = useMemo(() => new WorkoutRepository(db), [db]);
  const [rows, setRows] = useState<Exercise[]>([]); const [query, setQuery] = useState(''); const [muscle, setMuscle] = useState<MuscleGroup | undefined>(); const [equipment, setEquipment] = useState<EquipmentGroup | undefined>(); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; void repo.searchExercises({ query, muscle, equipment }).then((result) => { if (alive) setRows(result); }).catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Exercise library failed to load.'); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [equipment, muscle, query, repo]);
  if (loading) return <Page><LoadingState label="Loading exercise library" /></Page>;
  return <Page><ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.title}>Exercise library</Text><Text style={styles.detail}>Offline reference - {rows.length} matching movements</Text>
    <SearchInput value={query} onChange={setQuery} />
    <Text style={styles.heading}>Muscle group</Text><View style={styles.wrap}>{MUSCLE_GROUPS.map((value) => <Chip key={value} label={value} selected={muscle === value} onPress={() => setMuscle(muscle === value ? undefined : value)} />)}</View>
    <Text style={styles.heading}>Equipment</Text><View style={styles.wrap}>{EQUIPMENT_GROUPS.map((value) => <Chip key={value} label={value} selected={equipment === value} onPress={() => setEquipment(equipment === value ? undefined : value)} />)}</View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {rows.length ? rows.map((exercise) => <ExerciseCard key={exercise.id} title={exercise.name} detail={`${exercise.category} - ${exercise.equipment_group} - ${exercise.target_muscles.join(', ')}`} onPress={() => router.push(`./${exercise.id}`)} />) : <EmptyState title="No matching exercises" detail="Try another name, muscle group, or equipment filter." />}
  </ScrollView></Page>;
}
