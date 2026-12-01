import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { colors, layout, radii, spacing } from '@/theme/tokens';
import {
  formatMomentDate,
  formatMomentTime,
  getLocalMomentParts,
  getMonthLabel,
  updateLocalMomentParts,
} from '@/utils/moment-timestamp';

interface MomentDateTimeFieldProps {
  readonly momentAt: string;
  readonly onChangeMomentAt: (isoString: string) => void;
}

interface StepperControlProps {
  readonly label: string;
  readonly value: string;
  readonly onDecrement: () => void;
  readonly onIncrement: () => void;
}

function StepperControl({ label, value, onDecrement, onIncrement }: StepperControlProps) {
  return (
    <View style={styles.stepperCard}>
      <AppText color={colors.textSecondary} variant="metadata">
        {label}
      </AppText>
      <View style={styles.stepperRow}>
        <Pressable
          accessibilityLabel={`Decrease ${label.toLowerCase()}`}
          accessibilityRole="button"
          onPress={onDecrement}
          style={({ pressed }) => [styles.stepButton, pressed ? styles.stepPressed : undefined]}
        >
          <AppText color={colors.textPrimary} variant="button">
            −
          </AppText>
        </Pressable>
        <AppText style={styles.stepperValue} variant="body">
          {value}
        </AppText>
        <Pressable
          accessibilityLabel={`Increase ${label.toLowerCase()}`}
          accessibilityRole="button"
          onPress={onIncrement}
          style={({ pressed }) => [styles.stepButton, pressed ? styles.stepPressed : undefined]}
        >
          <AppText color={colors.textPrimary} variant="button">
            +
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

export function MomentDateTimeField({ momentAt, onChangeMomentAt }: MomentDateTimeFieldProps) {
  const [expanded, setExpanded] = useState(false);

  const parts = getLocalMomentParts(momentAt);
  const hours12 = parts.hours24 % 12 === 0 ? 12 : parts.hours24 % 12;
  const period = parts.hours24 >= 12 ? 'PM' : 'AM';

  const handleSetNow = useCallback(() => {
    onChangeMomentAt(new Date().toISOString());
  }, [onChangeMomentAt]);

  const handleTogglePeriod = useCallback(() => {
    const nextHours = parts.hours24 >= 12 ? parts.hours24 - 12 : parts.hours24 + 12;
    onChangeMomentAt(updateLocalMomentParts(momentAt, { hours24: nextHours }));
  }, [momentAt, onChangeMomentAt, parts.hours24]);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <AppText color={colors.textSecondary} variant="fieldLabel">
          Date and Time
        </AppText>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel="Set date and time to current local time"
            accessibilityRole="button"
            onPress={handleSetNow}
            style={({ pressed }) => [styles.inlineButton, pressed ? styles.pressed : undefined]}
          >
            <AppText color={colors.accent} variant="metadata">
              ↺ NOW
            </AppText>
          </Pressable>
          <Pressable
            accessibilityLabel={expanded ? 'Hide date and time controls' : 'Edit date and time'}
            accessibilityRole="button"
            onPress={() => setExpanded((current) => !current)}
            style={({ pressed }) => [styles.inlineButton, pressed ? styles.pressed : undefined]}
          >
            <AppText color={colors.textPrimary} variant="metadata">
              {expanded ? 'DONE' : 'ADJUST'}
            </AppText>
          </Pressable>
        </View>
      </View>

      <Pressable
        accessibilityLabel={`Moment date ${formatMomentDate(momentAt)}, time ${formatMomentTime(momentAt)}. Tap to adjust`}
        accessibilityRole="button"
        onPress={() => setExpanded((current) => !current)}
        style={({ pressed }) => [
          styles.summaryRow,
          expanded ? styles.summaryRowExpanded : undefined,
          pressed ? styles.pressed : undefined,
        ]}
      >
        <View style={styles.summaryCell}>
          <AppText color={colors.textDisabled} variant="metadata">
            DATE
          </AppText>
          <AppText variant="body">{formatMomentDate(momentAt)}</AppText>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryCell}>
          <AppText color={colors.textDisabled} variant="metadata">
            TIME
          </AppText>
          <AppText variant="body">{formatMomentTime(momentAt)}</AppText>
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.adjusterPanel}>
          <View style={styles.stepperGrid}>
            <StepperControl
              label="DAY"
              onDecrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { day: parts.day - 1 }))
              }
              onIncrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { day: parts.day + 1 }))
              }
              value={String(parts.day).padStart(2, '0')}
            />
            <StepperControl
              label="MONTH"
              onDecrement={() =>
                onChangeMomentAt(
                  updateLocalMomentParts(momentAt, { monthIndex: parts.monthIndex - 1 })
                )
              }
              onIncrement={() =>
                onChangeMomentAt(
                  updateLocalMomentParts(momentAt, { monthIndex: parts.monthIndex + 1 })
                )
              }
              value={getMonthLabel(parts.monthIndex)}
            />
            <StepperControl
              label="YEAR"
              onDecrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { year: parts.year - 1 }))
              }
              onIncrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { year: parts.year + 1 }))
              }
              value={String(parts.year)}
            />
          </View>

          <View style={styles.stepperGrid}>
            <StepperControl
              label="HOUR"
              onDecrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { hours24: parts.hours24 - 1 }))
              }
              onIncrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { hours24: parts.hours24 + 1 }))
              }
              value={String(hours12).padStart(2, '0')}
            />
            <StepperControl
              label="MINUTE"
              onDecrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { minutes: parts.minutes - 1 }))
              }
              onIncrement={() =>
                onChangeMomentAt(updateLocalMomentParts(momentAt, { minutes: parts.minutes + 1 }))
              }
              value={String(parts.minutes).padStart(2, '0')}
            />
            <View style={styles.stepperCard}>
              <AppText color={colors.textSecondary} variant="metadata">
                PERIOD
              </AppText>
              <Pressable
                accessibilityLabel={`Switch between AM and PM, currently ${period}`}
                accessibilityRole="button"
                onPress={handleTogglePeriod}
                style={({ pressed }) => [
                  styles.periodButton,
                  pressed ? styles.stepPressed : undefined,
                ]}
              >
                <AppText variant="button">{period}</AppText>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  headerRow: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inlineButton: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  pressed: {
    opacity: 0.78,
  },
  summaryRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    gap: spacing.md,
  },
  summaryRowExpanded: {
    borderColor: colors.accent,
    backgroundColor: colors.elevatedBackground,
  },
  summaryCell: {
    flex: 1,
    gap: 2,
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: colors.border,
  },
  adjusterPanel: {
    padding: spacing.sm,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    gap: spacing.sm,
  },
  stepperGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  stepperCard: {
    flex: 1,
    minWidth: 96,
    gap: spacing.xxs,
  },
  stepperRow: {
    minHeight: layout.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.elevatedBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radii.small,
    paddingHorizontal: spacing.xxs,
  },
  stepButton: {
    width: 34,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPressed: {
    opacity: 0.65,
  },
  stepperValue: {
    textAlign: 'center',
  },
  periodButton: {
    minHeight: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.elevatedBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
});
