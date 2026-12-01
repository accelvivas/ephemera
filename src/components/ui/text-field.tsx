import { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { colors, fontFamilies, radii, spacing, typography } from '@/theme/tokens';

interface TextFieldProps
  extends Omit<TextInputProps, 'editable' | 'onChangeText' | 'style' | 'value'> {
  containerStyle?: StyleProp<ViewStyle>;
  disabled?: boolean;
  error?: string;
  label: string;
  onChangeText: (value: string) => void;
  showCharacterCount?: boolean;
  value: string;
}

export function TextField({
  containerStyle,
  disabled = false,
  error,
  label,
  maxLength,
  multiline = false,
  onBlur,
  onChangeText,
  onFocus,
  showCharacterCount = false,
  value,
  ...inputProps
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const showCount = showCharacterCount && typeof maxLength === 'number';

  return (
    <View style={[styles.container, containerStyle]}>
      <View style={styles.labelRow}>
        <AppText color={disabled ? colors.textDisabled : colors.textSecondary} variant="fieldLabel">
          {label}
        </AppText>
        {showCount ? (
          <AppText color={colors.textDisabled} variant="metadata">
            {value.length}/{maxLength}
          </AppText>
        ) : null}
      </View>

      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        editable={!disabled}
        maxLength={maxLength}
        multiline={multiline}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onChangeText={onChangeText}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        placeholderTextColor={colors.textDisabled}
        selectionColor={colors.accent}
        style={[
          styles.input,
          multiline ? styles.multiline : undefined,
          focused ? styles.focused : undefined,
          error ? styles.errored : undefined,
          disabled ? styles.disabled : undefined,
        ]}
        value={value}
      />

      {error ? (
        <AppText accessibilityLiveRegion="polite" color={colors.error} variant="support">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  labelRow: {
    minHeight: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  input: {
    minHeight: 50,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    fontFamily: fontFamilies.sans,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  multiline: {
    minHeight: 112,
    textAlignVertical: 'top',
  },
  focused: {
    borderColor: colors.accent,
    backgroundColor: colors.elevatedBackground,
  },
  errored: {
    borderColor: colors.error,
  },
  disabled: {
    color: colors.textDisabled,
    opacity: 0.72,
  },
});
