import { Stack } from 'expo-router';
import { useForgeTheme } from '@/src/theme/ThemeProvider';

export default function CalisthenicsLayout() {
  const { palette } = useForgeTheme();
  return <Stack screenOptions={{ headerShown: true, headerStyle: { backgroundColor: palette.background }, headerTintColor: palette.text, headerTitleStyle: { color: palette.text, fontWeight: '700', fontFamily: 'Manrope_700Bold' }, contentStyle: { backgroundColor: palette.background }, animation: 'slide_from_right' }} />;
}
