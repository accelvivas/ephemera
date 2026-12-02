import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { colors, spacing } from '@/theme/tokens';

interface EmptyStateProps {
  actionLabel: string;
  artwork?: ReactNode;
  description: string;
  onAction: () => void;
  title: string;
}

export function EmptyState({
  actionLabel,
  artwork,
  description,
  onAction,
  title,
}: EmptyStateProps) {
  return (
    <View style={styles.container}>
      {artwork ? <View style={styles.artwork}>{artwork}</View> : null}
      <View style={styles.copy}>
        <AppText accessibilityRole="header" style={styles.title} variant="display">
          {title}
        </AppText>
        <AppText color={colors.textSecondary} style={styles.description} variant="body">
          {description}
        </AppText>
      </View>
      <View style={styles.action}>
        <PrimaryButton label={actionLabel} onPress={onAction} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  artwork: {
    width: '100%',
    alignItems: 'center',
  },
  copy: {
    alignItems: 'center',
    marginTop: spacing.xl,
    maxWidth: 310,
  },
  title: {
    textAlign: 'center',
  },
  description: {
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  action: {
    width: '100%',
    maxWidth: 280,
    marginTop: spacing.xl,
  },
});
