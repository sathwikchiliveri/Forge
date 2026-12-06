import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { colors } from '@/src/theme';

const items = [
  ['index', 'Home', 'house.fill', 'home'], ['train', 'Train', 'dumbbell.fill', 'fitness_center'], ['nutrition', 'Nutrition', 'fork.knife', 'restaurant'],
  ['progress', 'Progress', 'chart.line.uptrend.xyaxis', 'trending_up'], ['coach', 'Coach', 'sparkles', 'auto_awesome'], ['profile', 'Profile', 'person.fill', 'person'],
] as const;

export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 66, paddingTop: 8, paddingBottom: 8 }, tabBarLabelStyle: { fontSize: 10, fontWeight: '600' }, sceneStyle: { backgroundColor: colors.background } }}>
    {items.map(([name, title, ios, android]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <SymbolView name={{ ios, android, web: android }} tintColor={color} size={20} /> }} />)}
  </Tabs>;
}
