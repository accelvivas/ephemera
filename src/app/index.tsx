import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fontFamilies, spacing } from '@/theme/tokens';

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'right', 'bottom', 'left']}>
      <View style={styles.header}>
        <View style={styles.accentRule} />
        <Text style={styles.eyebrow}>PRIVATE MEMORY ARCHIVE</Text>
      </View>

      <View style={styles.hero}>
        <Text accessibilityRole="header" style={styles.wordmark}>
          Ephemera
        </Text>
        <Text style={styles.tagline}>Photographs, kept with weight.</Text>
      </View>

      <View style={styles.footer}>
        <Text style={styles.foundation}>FOUNDATION / 01</Text>
        <Text style={styles.offline}>OFFLINE BY DESIGN</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.page,
    paddingVertical: spacing.gutter,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  accentRule: {
    width: 24,
    height: 2,
    backgroundColor: colors.accent,
  },
  eyebrow: {
    color: colors.muted,
    fontFamily: fontFamilies.mono,
    fontSize: 10,
    letterSpacing: 1.8,
  },
  hero: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: spacing.heroOffset,
  },
  wordmark: {
    color: colors.ink,
    fontFamily: fontFamilies.serif,
    fontSize: 58,
    letterSpacing: -2.2,
    lineHeight: 64,
  },
  tagline: {
    marginTop: spacing.small,
    color: colors.paper,
    fontFamily: fontFamilies.sans,
    fontSize: 15,
    letterSpacing: 0.2,
  },
  footer: {
    paddingTop: spacing.medium,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.rule,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  foundation: {
    color: colors.accent,
    fontFamily: fontFamilies.mono,
    fontSize: 10,
    letterSpacing: 1.2,
  },
  offline: {
    color: colors.subtle,
    fontFamily: fontFamilies.mono,
    fontSize: 10,
    letterSpacing: 1.2,
  },
});
