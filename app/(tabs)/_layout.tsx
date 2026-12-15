import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useForgeTheme } from '@/src/theme/ThemeProvider';

const items = [
  ['index', 'Home', 'house.fill', 'home'], ['train', 'Train', 'dumbbell.fill', 'fitness_center'], ['nutrition', 'Nutrition', 'fork.knife', 'restaurant'],
  ['progress', 'Progress', 'chart.line.uptrend.xyaxis', 'trending_up'], ['coach', 'Coach', 'sparkles', 'auto_awesome'], ['profile', 'Profile', 'person.fill', 'person'],
] as const;

export default function TabLayout() {
  const { palette } = useForgeTheme();
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: palette.accent, tabBarInactiveTintColor: palette.muted, tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.border, height: 66, paddingTop: 8, paddingBottom: 8 }, tabBarLabelStyle: { fontSize: 10, fontWeight: '600', fontFamily: 'Manrope_600SemiBold' }, sceneStyle: { backgroundColor: palette.background } }}>
    {items.map(([name, title, ios, android]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <SymbolView name={{ ios, android, web: android }} tintColor={color} size={20} /> }} />)}
  </Tabs>;
}
