import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, typography } from '@/theme/tokens';

export type AppTextVariant = keyof typeof typography;

type AppTextProps = PropsWithChildren<
  TextProps & {
    color?: string;
    variant?: AppTextVariant;
  }
>;

export function AppText({
  children,
  color,
  style,
  variant = 'body',
  ...textProps
}: AppTextProps) {
  return (
    <Text
      {...textProps}
      style={[styles.base, typography[variant], color ? { color } : undefined, style]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    color: colors.textPrimary,
  },
});
