import { useEffect, useState } from 'react';
import { AppState, ScrollView, Text, View, Pressable } from 'react-native';
import { Link } from 'expo-router';
import { Card, Heading, Metric, Page, ProgressBar, ProgressRing } from '@/src/components/ui';
import { colors } from '@/src/theme';

export default function HomeScreen() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refreshTime = () => setNow(new Date());
    const timer = setInterval(refreshTime, 60_000);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshTime();
    });
    return () => {
      clearInterval(timer);
      appState.remove();
    };
  }, []);

  const hour = now.getHours();
  const greeting = hour < 5 ? 'Good night.' : hour < 12 ? 'Good morning.' : hour < 17 ? 'Good afternoon.' : hour < 21 ? 'Good evening.' : 'Good night.';
  const today = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
  return <Page><ScrollView contentContainerStyle={{ gap: 22, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View><Text style={{ color: colors.accent, fontSize: 12, letterSpacing: 3, fontWeight: '900' }}>FORGE</Text><Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>{today}</Text></View><Text style={{ color: colors.text, fontSize: 12, backgroundColor: colors.surface, padding: 10, borderRadius: 18 }}>SAMPLE DASHBOARD</Text></View>
    <View><Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{greeting}</Text><Text style={{ color: colors.muted, marginTop: 4 }}>Build your strength. Master your body.</Text></View>
    <View><Heading title="Daily overview" detail="Sample values"/><View style={{ flexDirection: 'row', gap: 10 }}><Metric label="Calories" value="1,420" unit=" / 2,400"/><Metric label="Protein" value="86" unit="g / 160g"/></View><View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}><Metric label="Training" value="45" unit="min"/><Metric label="Sleep" value="7.5" unit="hrs"/></View></View>
    <Link href="/train" asChild><Pressable accessibilityRole="button"><Card><Heading title="Today's session" detail="Sample plan"/><Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>Upper body strength</Text><Text style={{ color: colors.muted }}>Push · Pull · Core  •  50 min</Text><ProgressBar value={2} total={5}/><Text style={{ color: colors.accent, fontWeight: '700' }}>Preview session  →</Text></Card></Pressable></Link>
    <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View style={{ flex: 1, gap: 9 }}><Heading title="Weekly consistency"/><Text style={{ color: colors.muted }}>Sample activity · 3 of 5 sessions</Text><ProgressBar value={3} total={5}/></View><ProgressRing value={3} total={5}/></View></Card>
    <View><Heading title="Quick actions"/><View style={{ flexDirection: 'row', gap: 10 }}><View style={{ flex: 1 }}><Link href="/nutrition" asChild><Pressable accessibilityRole="button"><Card><Text style={{ color: colors.accent, fontSize: 20 }}>＋</Text><Text style={{ color: colors.text, fontWeight: '700' }}>Log a meal</Text></Card></Pressable></Link></View><View style={{ flex: 1 }}><Link href="/train" asChild><Pressable accessibilityRole="button"><Card><Text style={{ color: colors.accent, fontSize: 20 }}>▶</Text><Text style={{ color: colors.text, fontWeight: '700' }}>Start training</Text></Card></Pressable></Link></View></View></View>
  </ScrollView></Page>;
}
