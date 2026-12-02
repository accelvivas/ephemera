import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono/600SemiBold';
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { EphemeraIntro } from '@/components/intro/EphemeraIntro';
import { AppLockGate } from '@/components/security/AppLockGate';
import { DatabaseProvider, type DatabaseInitStatus } from '@/database/provider';
import { AppSecurityProvider, useAppSecurity } from '@/features/security/app-security-context';
import { TicketDraftProvider } from '@/features/ticket-draft/ticket-draft-context';
import { colors } from '@/theme/tokens';

// Keep native Studio Black splash visible until React Native's matching canvas is laid out.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Process-lifetime cold-launch flags: play once per fresh app process without replaying on
// warm resume, navigation, camera/gallery return, or sharing return, and reset on cold launch.
let coldLaunchIntroCompleted = false;
let nativeSplashHidden = false;

function hideNativeSplashOnce(): void {
  if (nativeSplashHidden) return;
  nativeSplashHidden = true;
  void SplashScreen.hideAsync().catch(() => undefined);
}

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.appBackground,
    card: colors.appBackground,
    border: colors.border,
    primary: colors.accent,
    text: colors.textPrimary,
  },
};

function RootContent({
  dbStatus,
  fontsReady,
  onDbStatusChange,
  onIntroFinish,
  showIntro,
}: {
  readonly dbStatus: DatabaseInitStatus;
  readonly fontsReady: boolean;
  readonly onDbStatusChange: (status: DatabaseInitStatus) => void;
  readonly onIntroFinish: () => void;
  readonly showIntro: boolean;
}) {
  const { isAppInactive, lockStatus } = useAppSecurity();
  const introOverlayVisible = !fontsReady || showIntro;
  const securityOverlayVisible =
    lockStatus === 'initializing' ||
    lockStatus === 'locked' ||
    lockStatus === 'authenticating' ||
    isAppInactive;
  const blockingOverlayVisible = introOverlayVisible || securityOverlayVisible;

  return (
    <>
      <View
        accessibilityElementsHidden={blockingOverlayVisible}
        importantForAccessibility={blockingOverlayVisible ? 'no-hide-descendants' : 'auto'}
        pointerEvents={blockingOverlayVisible ? 'none' : 'auto'}
        style={styles.appLayer}
      >
        <DatabaseProvider onStatusChange={onDbStatusChange}>
          <TicketDraftProvider>
            <Stack
              screenOptions={{
                animation: 'slide_from_right',
                contentStyle: { backgroundColor: colors.appBackground },
                headerShown: false,
              }}
            >
              <Stack.Screen name="index" options={{ animation: 'fade' }} />
              <Stack.Screen name="create" />
              <Stack.Screen name="camera" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="seal" options={{ gestureEnabled: false }} />
              <Stack.Screen name="stub/[id]" />
              <Stack.Screen name="stub/edit/[id]" />
              <Stack.Screen name="settings" />
            </Stack>
          </TicketDraftProvider>
        </DatabaseProvider>
      </View>

      <AppLockGate introVisible={introOverlayVisible} />

      {!fontsReady ? (
        <View accessibilityElementsHidden style={styles.bootCanvas} />
      ) : showIntro ? (
        <EphemeraIntro
          appReady={dbStatus !== 'loading'}
          forceSkip={dbStatus === 'error'}
          onCanvasReady={hideNativeSplashOnce}
          onFinish={onIntroFinish}
        />
      ) : null}
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  const [dbStatus, setDbStatus] = useState<DatabaseInitStatus>('loading');
  const [showIntro, setShowIntro] = useState<boolean>(() => !coldLaunchIntroCompleted);

  const fontsReady = fontsLoaded || Boolean(fontError);

  const handleIntroFinish = useCallback(() => {
    coldLaunchIntroCompleted = true;
    hideNativeSplashOnce();
    setShowIntro(false);
  }, []);

  // Ensure native splash hides immediately if intro already completed or storage init failed.
  useEffect(() => {
    if (fontsReady && (!showIntro || dbStatus === 'error')) {
      hideNativeSplashOnce();
    }
  }, [dbStatus, fontsReady, showIntro]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider value={navigationTheme}>
          <AppSecurityProvider>
            <RootContent
              dbStatus={dbStatus}
              fontsReady={fontsReady}
              onDbStatusChange={setDbStatus}
              onIntroFinish={handleIntroFinish}
              showIntro={showIntro}
            />
          </AppSecurityProvider>
          <StatusBar style="light" />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.studioBlack,
  },
  appLayer: {
    flex: 1,
  },
  bootCanvas: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
    backgroundColor: colors.studioBlack,
  },
});
