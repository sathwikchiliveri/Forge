import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import { initializeDatabase } from '@/src/database';
import { colors } from '@/src/theme';

export default function RootLayout() {
  return <SQLiteProvider databaseName="forge.db" onInit={initializeDatabase}>
    <StatusBar style="light" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
  </SQLiteProvider>;
}
