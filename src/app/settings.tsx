import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Switch, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ActionButton } from '@/components/ui/action-button';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { CollapsibleStickyBar } from '@/components/ui/collapsible-sticky-bar';
import { IconButton } from '@/components/ui/icon-button';
import { useAppSecurity } from '@/features/security/app-security-context';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';
import { colors, spacing } from '@/theme/tokens';

export default function SecuritySettingsScreen() {
  const { goBack } = useArchiveNavigation();
  const responsive = useResponsiveLayout();
  const {
    appLockEnabled,
    deviceAuthAvailable,
    lockNow,
    screenCaptureProtected,
    setAppLockEnabled,
    setScreenCaptureProtected,
  } = useAppSecurity();

  const [busyKey, setBusyKey] = useState<'lock' | 'capture' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [stickyInteractive, setStickyInteractive] = useState(false);

  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const editorialHeightSV = useSharedValue(112);
  const canCollapseSV = useSharedValue(0);
  const collapseProgress = useSharedValue(0);
  const wasInteractiveSV = useSharedValue(0);

  const syncScrollability = useCallback(() => {
    const canScroll = contentHeightRef.current > viewportHeightRef.current + 28;
    canCollapseSV.set(canScroll ? 1 : 0);
    if (!canScroll) {
      collapseProgress.set(0);
      if (wasInteractiveSV.value === 1) {
        wasInteractiveSV.set(0);
        setStickyInteractive(false);
      }
    }
  }, [canCollapseSV, collapseProgress, wasInteractiveSV]);

  const handleViewportLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeightRef.current = Math.round(event.nativeEvent.layout.height);
      syncScrollability();
    },
    [syncScrollability]
  );

  const handleContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeightRef.current = Math.round(height);
      syncScrollability();
    },
    [syncScrollability]
  );

  const handleEditorialLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.round(event.nativeEvent.layout.height);
      if (nextHeight > 0) {
        editorialHeightSV.set(nextHeight);
      }
    },
    [editorialHeightSV]
  );

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      if (canCollapseSV.value === 0) {
        collapseProgress.set(0);
        if (wasInteractiveSV.value === 1) {
          wasInteractiveSV.set(0);
          scheduleOnRN(setStickyInteractive, false);
        }
        return;
      }

      const y = Math.max(0, event.contentOffset.y);
      const start = 20;
      const range = Math.max(52, editorialHeightSV.value - 24);
      const next = Math.min(1, Math.max(0, (y - start) / range));
      collapseProgress.set(next);

      const nextInteractive = next > 0.5 ? 1 : 0;
      if (nextInteractive !== wasInteractiveSV.value) {
        wasInteractiveSV.set(nextInteractive);
        scheduleOnRN(setStickyInteractive, nextInteractive === 1);
      }
    },
  });

  const editorialFadeStyle = useAnimatedStyle(() => {
    if (canCollapseSV.value === 0) {
      return { opacity: 1 };
    }
    return {
      opacity: interpolate(collapseProgress.value, [0, 0.85], [1, 0.14], Extrapolation.CLAMP),
    };
  });

  const handleToggleAppLock = useCallback(
    async (next: boolean) => {
      if (busyKey) return;
      setBusyKey('lock');
      setFeedback(null);
      try {
        const result = await setAppLockEnabled(next);
        if (!result.ok && result.message) {
          setFeedback(result.message);
        }
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, setAppLockEnabled]
  );

  const handleToggleScreenCapture = useCallback(
    async (next: boolean) => {
      if (busyKey) return;
      setBusyKey('capture');
      setFeedback(null);
      try {
        const result = await setScreenCaptureProtected(next);
        if (!result.ok && result.message) {
          setFeedback(result.message);
        }
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, setScreenCaptureProtected]
  );

  const headingFontSize = responsive.isCompact ? 30 : responsive.isTablet ? 40 : 34;

  return (
    <AppScreen padded={false}>
      <View style={styles.root}>
        <CollapsibleStickyBar
          center={
            <AppText
              accessibilityRole="header"
              numberOfLines={1}
              style={styles.stickyTitle}
              variant="metadata"
            >
              SECURITY &amp; PRIVACY
            </AppText>
          }
          horizontalPadding={responsive.screenPadding}
          interactive={stickyInteractive}
          left={
            <IconButton accessibilityLabel="Back to Archive" onPress={goBack}>
              <AppText color={colors.textPrimary} style={styles.backIcon}>
                ←
              </AppText>
            </IconButton>
          }
          maxContentWidth={responsive.maxContentWidth}
          progress={collapseProgress}
          right={<View style={styles.stickySpacer} />}
        />

        <Animated.ScrollView
          contentContainerStyle={[
            styles.content,
            {
              maxWidth: responsive.maxContentWidth,
              paddingHorizontal: responsive.screenPadding,
            },
          ]}
          onContentSizeChange={handleContentSizeChange}
          onLayout={handleViewportLayout}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          {/* Editorial Collapsible Header */}
          <Animated.View
            onLayout={handleEditorialLayout}
            style={[styles.editorialHeader, editorialFadeStyle]}
          >
            <View style={styles.editorialTopRow}>
              <IconButton accessibilityLabel="Back to Archive" onPress={goBack}>
                <AppText color={colors.textPrimary} style={styles.backIcon}>
                  ←
                </AppText>
              </IconButton>
              <AppText color={colors.textSecondary} style={styles.eyebrow} variant="metadata">
                LOCAL PRIVACY
              </AppText>
              <View style={styles.stickySpacer} />
            </View>

            <View style={styles.editorialCopy}>
              <AppText
                accessibilityRole="header"
                style={{
                  fontSize: headingFontSize,
                  lineHeight: Math.round(headingFontSize * 1.3),
                }}
                variant="display"
              >
                Security &amp; Privacy
              </AppText>
              <AppText color={colors.textSecondary} variant="support">
                On-device access lock, screen-capture protection, and local archival disclosures.
              </AppText>
            </View>
          </Animated.View>

          {feedback ? (
            <AppText
              accessibilityLiveRegion="polite"
              color={colors.error}
              style={styles.feedback}
              variant="support"
            >
              {feedback}
            </AppText>
          ) : null}

          {/* Access Protection */}
          <View style={styles.section}>
            <AppText color={colors.textSecondary} style={styles.sectionLabel} variant="metadata">
              ACCESS PROTECTION
            </AppText>

            <View style={styles.row}>
              <View style={styles.rowCopy}>
                <AppText variant="body">Application Lock</AppText>
                <AppText color={colors.textSecondary} variant="support">
                  Require device biometrics or screen lock on cold launch and after returning from
                  the background.
                </AppText>
                {!deviceAuthAvailable && !appLockEnabled ? (
                  <AppText color={colors.textDisabled} variant="support">
                    Enroll a screen lock or biometric in your device Settings to enable this option.
                  </AppText>
                ) : null}
              </View>
              <Switch
                accessibilityLabel="Application Lock"
                disabled={busyKey !== null}
                onValueChange={(value) => void handleToggleAppLock(value)}
                thumbColor={appLockEnabled ? colors.ticketPaper : colors.textSecondary}
                trackColor={{ false: colors.border, true: colors.accent }}
                value={appLockEnabled}
              />
            </View>

            {appLockEnabled ? (
              <View style={styles.lockNowWrap}>
                <ActionButton
                  accessibilityLabel="Lock archive now"
                  disabled={busyKey !== null}
                  label="Lock Now"
                  onPress={lockNow}
                  variant="secondary"
                />
              </View>
            ) : null}
          </View>

          {/* Screen & App-Switcher Privacy */}
          <View style={styles.section}>
            <AppText color={colors.textSecondary} style={styles.sectionLabel} variant="metadata">
              SCREEN PRIVACY
            </AppText>

            <View style={styles.row}>
              <View style={styles.rowCopy}>
                <AppText variant="body">Screen-Capture Protection</AppText>
                <AppText color={colors.textSecondary} variant="support">
                  Blocks OS screenshots and screen recordings where supported and blanks Android
                  recent-app previews. Ephemera&apos;s own Export PNG action remains available.
                </AppText>
              </View>
              <Switch
                accessibilityLabel="Screen-Capture Protection"
                disabled={busyKey !== null}
                onValueChange={(value) => void handleToggleScreenCapture(value)}
                thumbColor={screenCaptureProtected ? colors.ticketPaper : colors.textSecondary}
                trackColor={{ false: colors.border, true: colors.accent }}
                value={screenCaptureProtected}
              />
            </View>
          </View>

          {/* Local Storage & Backup Disclosures */}
          <View style={styles.section}>
            <AppText color={colors.textSecondary} style={styles.sectionLabel} variant="metadata">
              LOCAL STORAGE &amp; DATA
            </AppText>

            <View style={styles.infoBlock}>
              <AppText color={colors.textPrimary} variant="support">
                Offline &amp; On-Device
              </AppText>
              <AppText color={colors.textSecondary} variant="support">
                All tickets, photographs, and private notes are stored locally on this device. No
                ephemera account or cloud synchronization is used.
              </AppText>
            </View>

            <View style={styles.infoBlock}>
              <AppText color={colors.textPrimary} variant="support">
                Android Automatic Backups Disabled
              </AppText>
              <AppText color={colors.textSecondary} variant="support">
                To keep private memories off external cloud backups, automatic Android backup and
                device transfer are excluded in standalone builds. Uninstalling the app, clearing
                app data, or losing this device will permanently erase memories you have not
                exported.
              </AppText>
            </View>

            <View style={styles.infoBlock}>
              <AppText color={colors.textPrimary} variant="support">
                Exports, Sharing &amp; Location
              </AppText>
              <AppText color={colors.textSecondary} variant="support">
                PNG files saved to your gallery or shared with other apps are independent copies and
                are not deleted if you later delete a memory in ephemera. Optional automatic
                place-name stamping uses your device&apos;s location services when online; raw
                coordinates are never stored.
              </AppText>
            </View>
          </View>
        </Animated.ScrollView>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  content: {
    width: '100%',
    alignSelf: 'center',
    paddingBottom: spacing.xxxl,
  },
  editorialHeader: {
    paddingTop: spacing.xxs,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  editorialTopRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editorialCopy: {
    gap: spacing.xxs,
    paddingTop: spacing.xxs,
  },
  backIcon: {
    fontSize: 22,
    lineHeight: 26,
  },
  eyebrow: {
    letterSpacing: 1.4,
  },
  stickyTitle: {
    color: colors.textPrimary,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  stickySpacer: {
    width: 48,
  },
  feedback: {
    marginTop: spacing.sm,
  },
  section: {
    marginTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  sectionLabel: {
    letterSpacing: 1.4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xxs,
  },
  lockNowWrap: {
    alignSelf: 'flex-start',
  },
  infoBlock: {
    gap: spacing.xxs,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
});
