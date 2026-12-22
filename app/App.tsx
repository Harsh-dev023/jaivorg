import { Lora_600SemiBold, Lora_700Bold, useFonts } from '@expo-google-fonts/lora';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import './src/i18n';
import { NetworkError } from './src/api/client';
import { AuthProvider } from './src/auth/AuthContext';
import { startBackgroundSync } from './src/lib/sync';
import { RootNavigator } from './src/navigation/RootNavigator';
import { colors } from './src/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      // weak signal: retry network failures a few times, never retry 4xx answers
      retry: (count, err) => err instanceof NetworkError && count < 3,
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'offlineFirst' },
  },
});

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.leaf, background: colors.bg } };

export default function App() {
  const [fontsLoaded] = useFonts({ Lora_600SemiBold, Lora_700Bold });

  useEffect(() => {
    startBackgroundSync();
    // a tapped alert opens the app; the inbox shows it again
    const sub = Notifications.addNotificationResponseReceivedListener(() => queryClient.invalidateQueries({ queryKey: ['inbox'] }));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <NavigationContainer theme={theme}>
            <StatusBar style="light" />
            <RootNavigator />
          </NavigationContainer>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
