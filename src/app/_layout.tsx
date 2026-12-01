import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/theme/tokens';

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.canvas,
    card: colors.canvas,
    border: colors.rule,
    primary: colors.accent,
    text: colors.ink,
  },
};

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider value={navigationTheme}>
        <Stack
          screenOptions={{
            animation: 'fade',
            contentStyle: { backgroundColor: colors.canvas },
            headerShown: false,
          }}
        />
        <StatusBar style="light" />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
