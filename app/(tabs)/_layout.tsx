import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors } from '@/src/theme';

const items = [
  ['index', 'Home', '⌂'], ['train', 'Train', '◆'], ['nutrition', 'Nutrition', '◉'],
  ['progress', 'Progress', '↗'], ['coach', 'Coach', '✦'], ['profile', 'Profile', '●'],
] as const;

export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 66, paddingTop: 8, paddingBottom: 8 }, tabBarLabelStyle: { fontSize: 10, fontWeight: '600' }, sceneStyle: { backgroundColor: colors.background } }}>
    {items.map(([name, title, icon]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>{icon}</Text> }} />)}
  </Tabs>;
}
