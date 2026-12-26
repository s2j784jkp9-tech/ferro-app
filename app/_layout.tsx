import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque';
import { HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_600SemiBold } from '@expo-google-fonts/hanken-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { setUp } from '../lib/db';
import { StoreProvider } from '../lib/store';
import { C } from '../lib/theme';
import { Toaster } from '../lib/toast';

// The logo stays up until your data has loaded, or for ten seconds if something goes wrong.
SplashScreen.preventAutoHideAsync().catch(() => {});
setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 10000);

export default function Layout() {
  const [ready, error] = useFonts({ BricolageGrotesque_600SemiBold, HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_600SemiBold });
  if (!ready && !error) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <SQLiteProvider databaseName="fitness.db" onInit={setUp}>
        <StoreProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
          <Toaster />
        </StoreProvider>
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
