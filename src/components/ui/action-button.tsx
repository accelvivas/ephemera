import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { colors, layout, radii, spacing } from '@/theme/tokens';

export type ActionButtonVariant = 'primary' | 'secondary' | 'quiet' | 'destructive';

export interface ActionButtonProps {
  readonly accessibilityLabel?: string;
  readonly disabled?: boolean;
  readonly icon?: ReactNode;
  readonly label: string;
  readonly loading?: boolean;
  readonly onPress: () => void;
  readonly variant?: ActionButtonVariant;
}

export function ActionButton({
  accessibilityLabel,
  disabled = false,
  icon,
  label,
  loading = false,
  onPress,
  variant = 'primary',
}: ActionButtonProps) {
  const isDisabled = disabled || loading;

  const textColor = isDisabled
    ? colors.textDisabled
    : variant === 'primary'
      ? colors.ticketPaper
      : variant === 'destructive'
        ? colors.error
        : variant === 'quiet'
          ? colors.textSecondary
          : colors.textPrimary;

  const spinnerColor =
    variant === 'primary'
      ? colors.ticketPaper
      : variant === 'destructive'
        ? colors.error
        : colors.accent;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'quiet' && styles.quiet,
        variant === 'destructive' && styles.destructive,
        pressed && !isDisabled && styles.pressed,
        pressed && !isDisabled && variant === 'primary' && styles.primaryPressed,
        isDisabled && variant !== 'quiet' && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={spinnerColor} size="small" />
      ) : (
        <View style={styles.content}>
          {icon}
          <AppText color={textColor} style={styles.label} variant="button">
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.small,
  },
  primary: {
    backgroundColor: colors.accent,
  },
  primaryPressed: {
    backgroundColor: colors.accentPressed,
  },
  secondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
  },
  quiet: {
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.sm,
  },
  destructive: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(226, 123, 106, 0.45)',
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    backgroundColor: colors.studioMat,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
});
