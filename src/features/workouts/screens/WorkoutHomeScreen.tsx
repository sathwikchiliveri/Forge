import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useRouter } from 'expo-router';
import { ActionButton, Card, EmptyState, Heading, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { WorkoutRepository } from '../repositories/WorkoutRepository';
import type { PersonalRecord, WorkoutHistoryItem, WorkoutSession, WorkoutTemplate } from '../types';
import { ExerciseCard } from '../components/WorkoutUI';

function createStyles(palette: ForgePalette) { return StyleSheet.create({ page: { flex: 1, backgroundColor: palette.background }, content: { padding: 16, gap: 16, paddingBottom: 36 }, row: { flexDirection: 'row', gap: 10 }, flex: { flex: 1 }, hero: { backgroundColor: palette.surface, borderRadius: 24, padding: 22, gap: 14, borderWidth: 1, borderColor: palette.border }, title: { fontFamily: 'Manrope_800ExtraBold',  fontSize: 26, fontWeight: '900', color: palette.text }, subtitle: { fontFamily: 'Manrope_400Regular', color: palette.muted, fontSize: 13, lineHeight: 19 }, accent: { fontFamily: 'Manrope_400Regular', color: palette.accent, fontWeight: '800' }, small: { fontFamily: 'Manrope_400Regular', color: palette.muted, fontSize: 12 }, link: { fontFamily: 'Manrope_400Regular', color: palette.accent, fontWeight: '800', paddingVertical: 8 }, error: { fontFamily: 'Manrope_400Regular', color: '#FF8179' }, section: { fontFamily: 'Manrope_800ExtraBold', color: palette.text, fontSize: 18, fontWeight: '800' }, divider: { height: 1, backgroundColor: palette.border } }); }

export default function WorkoutHomeScreen() {
  const { palette } = useForgeTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const db = useSQLiteContext(); const router = useRouter();
  const repo = useMemo(() => new WorkoutRepository(db), [db]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]); const [active, setActive] = useState<WorkoutSession | null>(null);
  const [history, setHistory] = useState<WorkoutHistoryItem[]>([]); const [records, setRecords] = useState<PersonalRecord[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void Promise.all([repo.getTemplates(), repo.getActiveSession(), repo.getHistory(3), repo.getPersonalRecords()]).then(([templateRows, session, historyRows, recordRows]) => {
      if (active) { setTemplates(templateRows); setActive(session); setHistory(historyRows); setRecords(recordRows); setError(''); }
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Training data could not be loaded.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [repo]);
  async function startQuick() {
    try { const id = await repo.startSession(); await router.push('../workouts/session'); setActive(await repo.getActiveSession()); void id; }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not start workout.'); }
  }
  if (loading) return <Page><LoadingState label="Loading training" /></Page>;
  return <Page><ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <View style={styles.hero}><Text style={styles.accent}>FORGE / TRAINING</Text><Text style={styles.title}>Build strength.</Text><Text style={styles.subtitle}>Plan each session, record every working set, and see your progress build over time. Workouts are saved on this device.</Text>
      {active ? <ActionButton label={`Resume ${active.name}`} onPress={() => router.push('../workouts/session')} /> : <ActionButton label="Start quick workout" onPress={() => { void startQuick(); }} />}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
    <View style={styles.row}><Card style={styles.flex}><Pressable accessibilityRole="button" onPress={() => router.push('../workouts/exercises')}><Text style={styles.section}>Exercise library</Text><Text style={styles.small}>28 exercises · 7 muscle groups</Text></Pressable></Card><Card style={styles.flex}><Pressable accessibilityRole="button" onPress={() => router.push('../workouts/templates')}><Text style={styles.section}>Templates</Text><Text style={styles.small}>{templates.length} saved routines</Text></Pressable></Card></View>
    <Card><Pressable accessibilityRole="button" onPress={() => router.push('/calisthenics')}><Text style={styles.section}>Calisthenics engine</Text><Text style={styles.small}>Train planche, lever, handstand, L-sit, and muscle-up pathways</Text></Pressable></Card>
    <View style={styles.row}><Card style={styles.flex}><Pressable accessibilityRole="button" onPress={() => router.push('../workouts/history')}><Text style={styles.section}>History</Text><Text style={styles.small}>Completed sessions</Text></Pressable></Card><Card style={styles.flex}><Pressable accessibilityRole="button" onPress={() => router.push('../workouts/exercises')}><Text style={styles.section}>Strength</Text><Text style={styles.small}>{records.length} personal records</Text></Pressable></Card></View>
    <Heading title="Your routines" detail="Start or fine-tune a saved plan" />
    {templates.length ? templates.slice(0, 4).map((template) => <ExerciseCard key={template.id} title={template.name} detail={`${template.exercises.length} exercises · ${template.exercises.reduce((sum, item) => sum + item.target_sets, 0)} working sets`} trailing="START" onPress={() => router.push(`../workouts/templates/${template.id}?mode=view`)} />) : <EmptyState title="No routines saved" detail="Build your first workout from exercises in the library." />}
    <Pressable accessibilityRole="button" onPress={() => router.push('../workouts/templates/new')}><Text style={styles.link}>＋ Create a workout template</Text></Pressable>
    <Heading title="Recent sessions" detail="Your training history" />
    {history.length ? history.map((item) => <ExerciseCard key={item.id} title={item.name} detail={`${new Date(item.started_at).toLocaleDateString()} · ${Math.round(item.duration_seconds / 60)} min · ${item.completed_sets} sets · ${Math.round(item.total_volume_kg)} kg volume`} onPress={() => router.push(`../workouts/history/${item.id}`)} />) : <EmptyState title="Your first workout is waiting" detail="Finished sessions will appear here with sets, volume, and duration." />}
  </ScrollView></Page>;
}
