import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActionButton, Card, EmptyState, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { CalisthenicsRepository } from '../repositories/CalisthenicsRepository';
import type { CalisthenicsExercise } from '../types';
import { WorkoutRepository } from '@/src/features/workouts/repositories/WorkoutRepository';

function stylesFor(palette: ForgePalette) { return StyleSheet.create({ content: { padding: 16, gap: 14, paddingBottom: 36 }, title: { color: palette.text, fontSize: 25, fontFamily: 'Manrope_800ExtraBold', fontWeight: '900' }, label: { color: palette.accent, fontFamily: 'Manrope_700Bold', fontWeight: '800' }, body: { color: palette.muted, fontFamily: 'Manrope_400Regular', fontSize: 14, lineHeight: 21 }, error: { color: '#FF8179' } }); }

export default function CalisthenicsExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { palette } = useForgeTheme(); const styles = useMemo(() => stylesFor(palette), [palette]);
  const db = useSQLiteContext(); const router = useRouter(); const repo = useMemo(() => new CalisthenicsRepository(db), [db]); const workoutRepo = useMemo(() => new WorkoutRepository(db), [db]);
  const [exercise, setExercise] = useState<CalisthenicsExercise | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; void repo.searchExercises().then((items) => { if (alive) setExercise(items.find((item) => item.id === id) ?? null); }).catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Exercise details could not be loaded.'); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [id, repo]);
  async function addToWorkout() { try { let session = await workoutRepo.getActiveSession(); if (!session) { await workoutRepo.startSession(); session = await workoutRepo.getActiveSession(); } if (session && !session.exercises.some((item) => item.exercise.id === id)) await workoutRepo.addExerciseToSession(session.id, id); router.push('/workouts/session'); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not add this exercise to a workout.'); } }
  if (loading) return <Page><LoadingState label="Loading movement" /></Page>;
  if (!exercise) return <Page><EmptyState title="Movement unavailable" detail={error || 'This movement is not in the local catalog.'} /></Page>;
  return <Page><ScrollView contentContainerStyle={styles.content}><Text style={styles.label}>{exercise.movement_type.replace('_', ' ').toUpperCase()} · {exercise.difficulty.toUpperCase()}</Text><Text style={styles.title}>{exercise.name}</Text><Card><Text style={styles.body}>{exercise.description}</Text><Text style={styles.label}>Target muscles</Text><Text style={styles.body}>{exercise.target_muscles.join(' · ')}</Text><Text style={styles.label}>Training type</Text><Text style={styles.body}>{exercise.training_type.replace('_', ' ')}</Text><Text style={styles.label}>Equipment</Text><Text style={styles.body}>{exercise.equipment_group}</Text><Text style={styles.label}>Instructions</Text><Text style={styles.body}>{exercise.instructions}</Text><Text style={styles.label}>Prerequisite movements</Text><Text style={styles.body}>{exercise.prerequisites.length ? exercise.prerequisites.join(', ') : 'No catalog prerequisite'}</Text></Card>{error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}<ActionButton label="Add to workout" onPress={() => { void addToWorkout(); }} /><ActionButton label="Back to calisthenics" onPress={() => router.back()} /></ScrollView></Page>;
}
