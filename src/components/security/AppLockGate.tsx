import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useAppSecurity } from '@/features/security/app-security-context';
import { colors, fontFamilies, spacing } from '@/theme/tokens';

interface AppLockGateProps {
  /** True while the cold-launch intro animation is still covering the screen. */
  readonly introVisible: boolean;
}

/**
 * Centralized root security overlay:
 * 1. Displays a plain matte charcoal (#111114) privacy mask when the app is inactive/backgrounded.
 * 2. Enforces system biometric/device-credential authentication when App Lock is enabled,
 *    preventing any route or deep link from revealing private memories until unlocked.
 */
export function AppLockGate({ introVisible }: AppLockGateProps) {
  const insets = useSafeAreaInsets();
  const { authError, isAppInactive, lockStatus, unlock } = useAppSecurity();
  const autoPromptedRef = useRef(false);

  const isLocked = lockStatus === 'locked' || lockStatus === 'authenticating';
  const isInitializing = lockStatus === 'initializing';

  // Auto-trigger the system auth prompt once when locked & visible after the intro completes
  useEffect(() => {
    if (lockStatus === 'unlocked') {
      autoPromptedRef.current = false;
      return;
    }

    if (lockStatus === 'locked' && !introVisible && !isAppInactive && !autoPromptedRef.current) {
      autoPromptedRef.current = true;
      void unlock();
    }
  }, [introVisible, isAppInactive, lockStatus, unlock]);

  if (!isInitializing && !isLocked && !isAppInactive) {
    return null;
  }

  // Plain matte charcoal privacy curtain while inactive/backgrounded or initializing
  if (isInitializing || (isAppInactive && !isLocked)) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="auto"
        style={styles.curtain}
      />
    );
  }

  return (
    <View
      accessibilityLabel="Archive locked"
      accessibilityViewIsModal
      pointerEvents="auto"
      style={[
        styles.lockOverlay,
        {
          paddingTop: insets.top + spacing.xl,
          paddingBottom: Math.max(spacing.xl, insets.bottom + spacing.lg),
        },
      ]}
    >
      <View style={styles.centerBlock}>
        <AppText color={colors.ticketPaper} style={styles.wordmark}>
          ephemera
        </AppText>
        <View style={styles.rule} />
        <AppText color={colors.textPrimary} style={styles.heading} variant="sectionHeading">
          Archive Locked
        </AppText>
        <AppText color={colors.textSecondary} style={styles.copy} variant="support">
          Authenticate with your device biometrics or screen lock to view your private memories.
        </AppText>

        {authError ? (
          <AppText
            accessibilityLiveRegion="polite"
            color={colors.error}
            style={styles.errorText}
            variant="support"
          >
            {authError}
          </AppText>
        ) : null}
      </View>

      <View style={styles.footerBlock}>
        <PrimaryButton
          label={lockStatus === 'authenticating' ? 'Authenticating…' : 'Unlock Archive'}
          loading={lockStatus === 'authenticating'}
          onPress={() => void unlock()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  curtain: {
    ...StyleSheet.absoluteFill,
    zIndex: 998,
    backgroundColor: colors.studioMat, // #111114
  },
  lockOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 998,
    backgroundColor: colors.studioMat, // #111114
    paddingHorizontal: spacing.xl,
    justifyContent: 'space-between',
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  wordmark: {
    fontFamily: fontFamilies.display,
    fontSize: 42,
    lineHeight: 56,
    letterSpacing: -0.8,
    paddingHorizontal: 4,
  },
  rule: {
    width: 36,
    height: 1,
    backgroundColor: colors.accent,
    marginVertical: spacing.xs,
  },
  heading: {
    textAlign: 'center',
  },
  copy: {
    textAlign: 'center',
    maxWidth: 300,
  },
  errorText: {
    textAlign: 'center',
    maxWidth: 300,
    marginTop: spacing.xs,
  },
  footerBlock: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
  },
});
