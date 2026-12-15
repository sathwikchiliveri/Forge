import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useFonts, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import { initializeDatabase } from '@/src/database';
import { colors } from '@/src/theme';
import { ThemeProvider, useForgeTheme } from '@/src/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  useEffect(() => { if (fontsLoaded || fontError) void SplashScreen.hideAsync(); }, [fontError, fontsLoaded]);
  if (!fontsLoaded && !fontError) return null;
  return <SQLiteProvider databaseName="forge.db" onInit={initializeDatabase}>
    <ThemeProvider><RootNavigator /></ThemeProvider>
  </SQLiteProvider>;
}

function RootNavigator() {
  const { palette } = useForgeTheme();
  return <><StatusBar style={palette.background === colors.background ? 'light' : 'dark'} /><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.background } }} /></>;
}
