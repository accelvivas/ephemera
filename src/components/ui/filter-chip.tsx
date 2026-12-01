import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { colors, layout, radii, spacing } from '@/theme/tokens';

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
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.selected : styles.unselected,
        pressed ? styles.pressed : undefined,
      ]}
    >
      <AppText color={selected ? colors.ticketPaper : colors.textSecondary} variant="support">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  selected: {
    backgroundColor: colors.elevatedBackground,
    borderColor: colors.accent,
  },
  unselected: {
    backgroundColor: colors.secondaryBackground,
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.78,
  },
});
