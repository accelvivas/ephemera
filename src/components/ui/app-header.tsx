import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { colors, spacing } from '@/theme/tokens';

interface AppHeaderProps {
  backAccessibilityLabel?: string;
  eyebrow?: string;
  onBack?: () => void;
  rightAction?: ReactNode;
  title?: string;
  variant?: 'compact' | 'minimal';
}

export function AppHeader({
  backAccessibilityLabel = 'Go back',
  eyebrow,
  onBack,
  rightAction,
  title,
  variant = 'compact',
}: AppHeaderProps) {
  const isMinimal = variant === 'minimal';

  return (
    <View style={[styles.header, isMinimal ? styles.minimalHeader : styles.compactHeader]}>
      <View style={styles.sideSlot}>
        {onBack ? (
          <IconButton accessibilityLabel={backAccessibilityLabel} onPress={onBack}>
            <AppText color={colors.textPrimary} style={styles.backIcon}>
              ←
            </AppText>
          </IconButton>
        ) : null}
      </View>

      <View style={styles.center}>
        {title ? (
          <AppText
            accessibilityRole="header"
            numberOfLines={1}
            style={styles.title}
            variant="metadata"
          >
            {title}
          </AppText>
        ) : null}
        {eyebrow ? (
          <AppText color={colors.textSecondary} numberOfLines={1} style={styles.eyebrow} variant="metadata">
            {eyebrow}
          </AppText>
        ) : null}
      </View>

      <View style={[styles.sideSlot, styles.sideSlotRight]}>
        {rightAction ?? null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.appBackground,
  },
  compactHeader: {
    minHeight: 52,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  minimalHeader: {
    minHeight: 48,
    paddingVertical: 2,
  },
  sideSlot: {
    minWidth: 48,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sideSlotRight: {
    alignItems: 'flex-end',
  },
  center: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    gap: 2,
  },
  backIcon: {
    fontSize: 22,
    lineHeight: 26,
  },
  title: {
    color: colors.textPrimary,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  eyebrow: {
    fontSize: 9,
    letterSpacing: 1.1,
  },
});
