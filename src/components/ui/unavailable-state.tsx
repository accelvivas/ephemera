import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { colors, spacing } from '@/theme/tokens';

interface UnavailableStateProps {
  detail?: string;
  eyebrow: string;
  message: string;
  onBack: () => void;
  onReturnHome: () => void;
  title: string;
}

export function UnavailableState({
  detail,
  eyebrow,
  message,
  onBack,
  onReturnHome,
  title,
}: UnavailableStateProps) {
  return (
    <AppScreen>
      <AppHeader eyebrow={eyebrow} onBack={onBack} />
      <View style={styles.content}>
        <View style={styles.rule} />
        <AppText accessibilityRole="header" variant="pageHeading">
          {title}
        </AppText>
        <AppText color={colors.textSecondary} style={styles.message} variant="body">
          {message}
        </AppText>
        {detail ? (
          <View style={styles.detail}>
            <AppText color={colors.textDisabled} variant="metadata">
              {detail}
            </AppText>
          </View>
        ) : null}
      </View>
      <PrimaryButton label="Return to Archive" onPress={onReturnHome} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: spacing.xxxl,
  },
  rule: {
    width: 32,
    height: 1,
    backgroundColor: colors.accent,
    marginBottom: spacing.md,
  },
  message: {
    maxWidth: 420,
    marginTop: spacing.sm,
  },
  detail: {
    alignSelf: 'flex-start',
    marginTop: spacing.xl,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
