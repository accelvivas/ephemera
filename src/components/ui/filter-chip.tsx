import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { colors, layout, spacing } from '@/theme/tokens';

interface FilterChipProps {
  label: string;
  onPress: () => void;
  selected: boolean;
}

export function FilterChip({ label, onPress, selected }: FilterChipProps) {
  return (
    <Pressable
      accessibilityLabel={`${label} archive filter`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.touch, pressed ? styles.pressed : undefined]}
    >
      <View style={[styles.tab, selected ? styles.selected : undefined]}>
        <AppText
          color={selected ? colors.textPrimary : colors.textSecondary}
          style={selected ? styles.selectedText : undefined}
          variant="support"
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: {
    minHeight: layout.touchTarget,
    justifyContent: 'center',
    paddingRight: spacing.md,
  },
  tab: {
    paddingVertical: spacing.xs,
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
  },
  selected: {
    borderBottomColor: colors.accent,
  },
  selectedText: {
    letterSpacing: 0.1,
  },
  pressed: {
    opacity: 0.72,
  },
});
