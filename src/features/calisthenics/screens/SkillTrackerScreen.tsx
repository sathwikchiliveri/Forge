import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActionButton, Card, EmptyState, Heading, LoadingState, Page } from '@/src/components/ui';
import type { ForgePalette } from '@/src/theme';
import { useForgeTheme } from '@/src/theme/ThemeProvider';
import { CalisthenicsRepository } from '../repositories/CalisthenicsRepository';
import type { AssistanceLevel, SkillAttempt, SkillProgression, SkillReadiness } from '../types';
import { Chip, TextField } from '@/src/features/workouts/components/WorkoutUI';

const ASSISTANCE: { value: AssistanceLevel; label: string }[] = [{ value: 0, label: 'None' }, { value: 1, label: 'Light band' }, { value: 2, label: 'Medium band' }, { value: 3, label: 'Heavy band' }];
function stylesFor(palette: ForgePalette) { return StyleSheet.create({ content: { padding: 16, gap: 14, paddingBottom: 40 }, title: { color: palette.text, fontFamily: 'Manrope_800ExtraBold', fontWeight: '900', fontSize: 25 }, label: { color: palette.accent, fontFamily: 'Manrope_700Bold', fontWeight: '800', fontSize: 12 }, body: { color: palette.muted, fontFamily: 'Manrope_400Regular', fontSize: 13, lineHeight: 20 }, heading: { color: palette.text, fontFamily: 'Manrope_800ExtraBold', fontWeight: '800', fontSize: 17 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, row: { flexDirection: 'row', gap: 8, alignItems: 'center' }, flex: { flex: 1 }, error: { color: '#FF8179', fontFamily: 'Manrope_400Regular' }, done: { color: palette.accent, fontFamily: 'Manrope_700Bold', fontWeight: '800' }, chart: { height: 128, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }, chartItem: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 5 }, chartBar: { width: '65%', minHeight: 3, borderRadius: 5, backgroundColor: palette.accent }, chartValue: { color: palette.text, fontFamily: 'Manrope_600SemiBold', fontSize: 10 }, chartDate: { color: palette.muted, fontFamily: 'Manrope_400Regular', fontSize: 9 } }); }

export default function SkillTrackerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { palette } = useForgeTheme(); const styles = useMemo(() => stylesFor(palette), [palette]);
  const db = useSQLiteContext(); const router = useRouter(); const repo = useMemo(() => new CalisthenicsRepository(db), [db]);
  const [path, setPath] = useState<SkillProgression[]>([]); const [attempts, setAttempts] = useState<SkillAttempt[]>([]); const [active, setActive] = useState<{ id: string; progression_id: string; started_at: string; workout_session_id: string | null } | null>(null);
  const [readiness, setReadiness] = useState<SkillReadiness | null>(null); const [metric, setMetric] = useState(''); const [assistance, setAssistance] = useState<AssistanceLevel>(0); const [notes, setNotes] = useState(''); const [sessionNotes, setSessionNotes] = useState(''); const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const loadSkillData = useCallback(async () => {
    const [nextPath, history, currentSession] = await Promise.all([repo.getPathway(id), repo.getAttempts(id), repo.getActiveSession(id)]);
    const progression = currentSession ? nextPath.find((item) => item.id === currentSession.progression_id) : nextPath.find((item) => item.status === 'current') ?? nextPath.find((item) => item.status === 'available');
    return { path: nextPath, attempts: history, active: currentSession, readiness: progression ? await repo.getReadiness(progression.id) : null };
  }, [id, repo]);
  const refresh = useCallback(async () => {
    const result = await loadSkillData();
    setPath(result.path); setAttempts(result.attempts); setActive(result.active); setReadiness(result.readiness);
  }, [loadSkillData]);
  useEffect(() => {
    let alive = true;
    void loadSkillData().then((result) => { if (alive) { setPath(result.path); setAttempts(result.attempts); setActive(result.active); setReadiness(result.readiness); } })
      .catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : 'Skill progression could not be loaded.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [loadSkillData]);
  const current = active ? path.find((item) => item.id === active.progression_id) : path.find((item) => item.status === 'current') ?? path.find((item) => item.status === 'available');
  const chartAttempts = current ? attempts.filter((item) => item.progression_id === current.id).slice(0, 7).reverse() : [];
  const chartMax = Math.max(1, ...chartAttempts.map((item) => current?.target_type === 'hold_seconds' ? item.hold_seconds ?? 0 : item.repetitions ?? 0));

  async function perform(action: () => Promise<unknown>, success?: () => void) { setSaving(true); setError(''); try { await action(); success?.(); await refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Skill training action failed.'); } finally { setSaving(false); } }
  function start() { void perform(async () => { const result = await repo.beginSession(id); setActive({ id: result.skillSessionId, progression_id: result.progression.id, started_at: new Date().toISOString(), workout_session_id: result.workoutSessionId }); }); }
  function saveAttempt() {
    if (!active || !current) return;
    const parsed = Number(metric);
    const holdSeconds = current.target_type === 'hold_seconds' ? parsed : null;
    const repetitions = current.target_type === 'repetitions' ? parsed : null;
    void perform(() => repo.recordAttempt({ skillSessionId: active.id, holdSeconds, repetitions, assistanceLevel: assistance, notes }), () => { setMetric(''); setNotes(''); });
  }
  function finish() { if (!active) return; void perform(() => repo.finishSession(active.id, sessionNotes), () => { setSessionNotes(''); }); }
  function complete() { if (!current) return; void perform(async () => { await repo.completeProgression(current.id); }); }
  function saveCriteria(target: number, sessions: number, maxAssistance: AssistanceLevel) { if (!current) return; void perform(() => repo.updateReadinessCriteria(current.id, target, maxAssistance, sessions)); }

  if (loading) return <Page><LoadingState label="Loading skill pathway" /></Page>;
  if (!path.length) return <Page><EmptyState title="Skill unavailable" detail={error || 'This skill is not in the local progression catalog.'} /></Page>;
  const skillName = path[0].skill_name;
  return <Page><ScrollView contentContainerStyle={styles.content}><Text style={styles.label}>SKILL TRACKER</Text><Text style={styles.title}>{skillName}</Text><Text style={styles.body}>Log attempts during separate training sessions. A level requires {current?.qualifying_sessions ?? 3} qualifying training days meeting its target and assistance limit. One strong session cannot unlock the next level.</Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <View><Heading title="Progression pathway" />{path.map((step) => <Card key={step.id}><View style={styles.row}><Text style={[styles.heading, styles.flex]}>{step.difficulty_order}. {step.name}</Text><Text style={step.status === 'completed' ? styles.done : styles.label}>{step.status.replace('_', ' ').toUpperCase()}</Text></View><Text style={styles.body}>Requirement: {step.target_value}{step.target_type === 'hold_seconds' ? ' sec hold' : ' reps'} · assistance at or below {ASSISTANCE[step.max_assistance_level].label} · {step.qualifying_sessions} separate days</Text>{step.prerequisites.length ? <Text style={styles.body}>Prerequisite: {step.prerequisites.join(', ')}</Text> : null}{step.status === 'current' || step.status === 'available' ? <Text style={styles.body}>Qualifying days: {step.qualifying_session_count}/{step.qualifying_sessions}</Text> : null}</Card>)}</View>
    {current ? <Card><Text style={styles.label}>CURRENT PROGRESSION</Text><Text style={styles.heading}>{current.name}</Text><Text style={styles.body}>Target: {current.target_value}{current.target_type === 'hold_seconds' ? ' seconds' : ' repetitions'} · {current.qualifying_sessions} qualifying sessions · max assistance: {ASSISTANCE[current.max_assistance_level].label}</Text>
      <ReadinessCriteriaForm key={current.id} progression={current} palette={palette} saving={saving} onSave={saveCriteria} />
      {active ? <><Text style={styles.body}>Session started {new Date(active.started_at).toLocaleString()}</Text><ActionButton label="Open linked workout set tracker" onPress={() => router.push('/workouts/session')} /><Text style={styles.heading}>Record attempt</Text><TextField label={current.target_type === 'hold_seconds' ? 'Hold duration (seconds)' : 'Completed repetitions'} value={metric} keyboardType="decimal-pad" onChange={setMetric} /><Text style={styles.body}>Assistance level</Text><View style={styles.wrap}>{ASSISTANCE.map((item) => <Chip key={item.value} label={item.label} selected={assistance === item.value} onPress={() => setAssistance(item.value)} />)}</View><TextField label="Attempt notes (optional)" value={notes} onChange={setNotes} multiline /><ActionButton label={saving ? 'Saving…' : 'Save attempt'} onPress={saveAttempt} /><TextField label="Session notes (optional)" value={sessionNotes} onChange={setSessionNotes} multiline /><ActionButton label="Finish skill session" onPress={finish} /></> : <ActionButton label={saving ? 'Starting…' : 'Start skill training'} onPress={start} />}
      {readiness?.ready ? <><Text style={styles.done}>Readiness criteria met across {readiness.qualifying_sessions} qualifying training days.</Text><ActionButton label="Complete level and set next progression" onPress={complete} /></> : <Text style={styles.body}>To advance, complete the target on {Math.max(0, (readiness?.required_sessions ?? current.qualifying_sessions) - (readiness?.qualifying_sessions ?? 0))} more separate training day(s). Then confirm level completion here.</Text>}
    </Card> : <EmptyState title="All levels completed" detail="You have completed every level in this skill pathway." />}
    <View><Heading title="Performance trend" detail={current?.target_type === 'hold_seconds' ? 'Hold duration by attempt' : 'Repetitions by attempt'} />{chartAttempts.length ? <Card><View accessibilityRole="image" accessibilityLabel={`Recent ${current?.target_type === 'hold_seconds' ? 'hold duration' : 'repetition'} history chart`} style={styles.chart}>{chartAttempts.map((attempt) => { const value = current?.target_type === 'hold_seconds' ? attempt.hold_seconds ?? 0 : attempt.repetitions ?? 0; return <View key={attempt.id} style={styles.chartItem}><Text style={styles.chartValue}>{value}</Text><View style={[styles.chartBar, { height: `${Math.max(3, value / chartMax * 72)}%` }]} /><Text style={styles.chartDate}>{new Date(attempt.recorded_at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })}</Text></View>; })}</View></Card> : <EmptyState title="Trend appears after your first attempt" detail="Log attempts for this level to see performance change over time." />}</View>
    <View><Heading title="Performance history" detail="Newest attempts first" />{attempts.length ? attempts.map((attempt) => <Card key={attempt.id}><Text style={styles.heading}>{attempt.hold_seconds !== null ? `${attempt.hold_seconds} sec hold` : `${attempt.repetitions} repetitions`}</Text><Text style={styles.body}>{new Date(attempt.recorded_at).toLocaleString()} · {ASSISTANCE[attempt.assistance_level].label}{attempt.notes ? ` · ${attempt.notes}` : ''}</Text></Card>) : <EmptyState title="No saved attempts" detail="Start a session and log your first performance to build history." />}</View>
  </ScrollView></Page>;
}

function ReadinessCriteriaForm({ progression, palette, saving, onSave }: { progression: SkillProgression; palette: ForgePalette; saving: boolean; onSave: (target: number, sessions: number, assistance: AssistanceLevel) => void }) {
  const styles = useMemo(() => stylesFor(palette), [palette]);
  const [target, setTarget] = useState(String(progression.target_value));
  const [sessions, setSessions] = useState(String(progression.qualifying_sessions));
  const [maxAssistance, setMaxAssistance] = useState<AssistanceLevel>(progression.max_assistance_level);
  return <><Text style={styles.heading}>Readiness criteria</Text><TextField label={progression.target_type === 'hold_seconds' ? 'Target hold (seconds)' : 'Target reps'} value={target} keyboardType="decimal-pad" onChange={setTarget} /><TextField label="Required separate sessions (2–12)" value={sessions} keyboardType="numeric" onChange={setSessions} /><Text style={styles.body}>Maximum assistance allowed</Text><View style={styles.wrap}>{ASSISTANCE.map((item) => <Chip key={item.value} label={item.label} selected={maxAssistance === item.value} onPress={() => setMaxAssistance(item.value)} />)}</View><ActionButton label={saving ? 'Saving…' : 'Save readiness criteria'} onPress={() => onSave(Number(target), Number(sessions), maxAssistance)} /></>;
}
