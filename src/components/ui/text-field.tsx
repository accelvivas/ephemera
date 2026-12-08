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
import { colors, fontFamilies, spacing, typography } from '@/theme/tokens';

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
        <AppText
          color={focused ? colors.accent : disabled ? colors.textDisabled : colors.textSecondary}
          style={styles.label}
          variant="fieldLabel"
        >
          {label.toUpperCase()}
        </AppText>
        {showCount ? (
          <AppText color={colors.textSecondary} variant="metadata">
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
    gap: spacing.xxs,
  },
  labelRow: {
    minHeight: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  label: {
    flexShrink: 1,
    letterSpacing: 1.0,
  },
  input: {
    minHeight: 46,
    paddingHorizontal: 0,
    paddingVertical: spacing.xs,
    color: colors.textPrimary,
    backgroundColor: 'transparent',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    fontFamily: fontFamilies.sans,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    includeFontPadding: true,
  },
  multiline: {
    minHeight: 84,
    paddingTop: spacing.xs,
    textAlignVertical: 'top',
  },
  focused: {
    borderBottomColor: colors.accent,
  },
  errored: {
    borderBottomColor: colors.error,
  },
  disabled: {
    color: colors.textDisabled,
    opacity: 0.65,
  },
});
