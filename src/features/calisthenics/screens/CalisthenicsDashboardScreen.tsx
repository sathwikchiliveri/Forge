import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useRouter } from 'expo-router';
import { ActionButton, Card, EmptyState, Heading, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { CalisthenicsRepository } from '../repositories/CalisthenicsRepository';
import type { SkillDashboard } from '../types';

function stylesFor(palette: ForgePalette) { return StyleSheet.create({ content: { padding: 16, gap: 15, paddingBottom: 36 }, hero: { backgroundColor: palette.surface, borderRadius: 24, borderColor: palette.border, borderWidth: 1, padding: 20, gap: 12 }, title: { color: palette.text, fontFamily: 'Manrope_800ExtraBold', fontWeight: '900', fontSize: 26 }, body: { color: palette.muted, fontFamily: 'Manrope_400Regular', fontSize: 13, lineHeight: 20 }, accent: { color: palette.accent, fontFamily: 'Manrope_700Bold', fontWeight: '800', fontSize: 12, letterSpacing: 1.2 }, row: { flexDirection: 'row', gap: 10 }, flex: { flex: 1 }, skillTitle: { color: palette.text, fontFamily: 'Manrope_700Bold', fontWeight: '800', fontSize: 16 }, skillDetail: { color: palette.muted, fontFamily: 'Manrope_400Regular', fontSize: 12, lineHeight: 18 }, number: { color: palette.accent, fontFamily: 'Manrope_800ExtraBold', fontSize: 26, fontWeight: '900' } }); }

export default function CalisthenicsDashboardScreen() {
  const { palette } = useForgeTheme(); const styles = useMemo(() => stylesFor(palette), [palette]);
  const db = useSQLiteContext(); const router = useRouter(); const repo = useMemo(() => new CalisthenicsRepository(db), [db]);
  const [data, setData] = useState<SkillDashboard | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; void repo.getDashboard().then((result) => { if (alive) setData(result); }).catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Calisthenics training could not be loaded.'); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [repo]);
  if (loading) return <Page><LoadingState label="Loading skill training" /></Page>;
  return <Page><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.hero}><Text style={styles.accent}>FORGE / CALISTHENICS</Text><Text style={styles.title}>Build body control.</Text><Text style={styles.body}>Train foundational movements, log skill attempts, and advance only when your readiness criteria are met across multiple sessions.</Text><ActionButton label="Explore calisthenics exercises" onPress={() => router.push('/calisthenics/exercises')} />{error ? <Text accessibilityRole="alert" style={styles.body}>{error}</Text> : null}</View>
    <View style={styles.row}><Card style={styles.flex}><Text style={styles.number}>{data?.weekly_sessions ?? 0}</Text><Text style={styles.body}>Skill training days this week</Text></Card><Card style={styles.flex}><Text style={styles.number}>{data?.personal_records.length ?? 0}</Text><Text style={styles.body}>Personal records</Text></Card></View>
    <View><Heading title="Skill pathways" detail="Six long-term skills" />{data?.skills.map((skill) => <Pressable key={skill.id} accessibilityRole="button" onPress={() => router.push(`/calisthenics/skills/${skill.id}`)}><Card><Text style={styles.skillTitle}>{skill.name}</Text><Text style={styles.skillDetail}>{skill.current_progression_name ?? 'Pathway ready'} · {skill.completed_progressions} levels completed</Text><Text style={styles.skillDetail}>{skill.description}</Text></Card></Pressable>)}</View>
    <View><Heading title="Recent attempts" detail="Your saved training history" />{data?.recent_attempts.length ? data.recent_attempts.map((attempt) => <Card key={attempt.id}><Text style={styles.skillTitle}>{attempt.hold_seconds !== null ? `${attempt.hold_seconds}s hold` : `${attempt.repetitions ?? 0} reps`}</Text><Text style={styles.skillDetail}>{new Date(attempt.recorded_at).toLocaleDateString()} · {['Unassisted', 'Light band', 'Medium band', 'Heavy band'][attempt.assistance_level]}</Text></Card>) : <EmptyState title="No attempts recorded" detail="Open a skill pathway to start your first skill-specific training session." />}</View>
    <View><Heading title="Personal records" />{data?.personal_records.length ? data.personal_records.slice(0, 5).map((record) => <Card key={`${record.progression_id}-${record.record_type}`}><Text style={styles.skillTitle}>{record.skill_name}</Text><Text style={styles.skillDetail}>{record.progression_name} · {record.record_type.replace('_', ' ')}: {record.value}{record.record_type === 'hold_seconds' ? ' sec' : ''}</Text></Card>) : <EmptyState title="Records will appear here" detail="Your best holds, reps, and assistance level are tracked as you log attempts." />}</View>
    <ActionButton label="Back to workout training" onPress={() => router.replace('/(tabs)/train')} />
  </ScrollView></Page>;
}
