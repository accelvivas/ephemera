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
}

export function AppHeader({
  backAccessibilityLabel = 'Go back',
  eyebrow,
  onBack,
  rightAction,
  title,
}: AppHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.leading}>
        {onBack ? (
          <IconButton accessibilityLabel={backAccessibilityLabel} onPress={onBack}>
            <AppText color={colors.textPrimary} style={styles.backIcon}>
              ←
            </AppText>
          </IconButton>
        ) : null}

        <View style={[styles.copy, onBack ? undefined : styles.copyWithoutBack]}>
          {eyebrow ? (
            <AppText color={colors.textSecondary} variant="metadata">
              {eyebrow}
            </AppText>
          ) : null}
          {title ? (
            <AppText accessibilityRole="header" style={styles.title} variant="sectionHeading">
              {title}
            </AppText>
          ) : null}
        </View>
      </View>

      {rightAction ? <View style={styles.right}>{rightAction}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  leading: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  copy: {
    flex: 1,
    gap: spacing.xxs,
    marginLeft: spacing.xs,
  },
  copyWithoutBack: {
    marginLeft: 0,
  },
  backIcon: {
    fontSize: 24,
    lineHeight: 28,
  },
  title: {
    textTransform: 'uppercase',
  },
  right: {
    marginLeft: spacing.sm,
  },
});
