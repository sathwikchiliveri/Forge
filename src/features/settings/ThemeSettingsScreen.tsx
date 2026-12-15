import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Card, Heading, Page } from '@/src/components/ui';
import { useForgeTheme, type ColorScheme } from '@/src/theme/ThemeProvider';

const options: { value: ColorScheme; title: string; detail: string }[] = [
  { value: 'system', title: 'System', detail: 'Follow the appearance setting on this device.' },
  { value: 'dark', title: 'Dark', detail: 'FORGE black surfaces with neon green accents.' },
  { value: 'light', title: 'Light', detail: 'Bright surfaces with a readable green accent.' },
];
const styles = StyleSheet.create({ content: { padding: 16, gap: 14 }, title: { color: '#F5F7F4', fontSize: 17, fontWeight: '800', fontFamily: 'Manrope_800ExtraBold' }, detail: { color: '#9BA69D', fontSize: 13, lineHeight: 19, fontFamily: 'Manrope_400Regular' }, error: { color: '#FF8179', fontFamily: 'Manrope_400Regular' } });
export default function ThemeSettingsScreen() {
  const { mode, palette, setMode } = useForgeTheme(); const [error, setError] = useState(''); const [saving, setSaving] = useState(false);
  async function choose(value: ColorScheme) { setSaving(true); setError(''); try { await setMode(value); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Appearance setting could not be saved.'); } finally { setSaving(false); } }
  return <Page><ScrollView contentContainerStyle={styles.content}><Heading title="Appearance" detail="Choose how FORGE looks on this device." />{options.map((option) => <Card key={option.value} style={{ borderColor: mode === option.value ? palette.accent : palette.border }}><View style={{ gap: 8 }}><Text style={[styles.title, { color: palette.text }]}>{option.title}{mode === option.value ? ' · Selected' : ''}</Text><Text style={[styles.detail, { color: palette.muted }]}>{option.detail}</Text><ActionButton label={saving ? 'Saving…' : mode === option.value ? 'Selected' : `Use ${option.title.toLowerCase()}`} onPress={() => { void choose(option.value); }} /></View></Card>)}{error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}</ScrollView></Page>;
}
