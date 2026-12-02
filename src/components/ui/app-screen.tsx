import type { PropsWithChildren, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { colors, spacing } from '@/theme/tokens';

type AppScreenProps = PropsWithChildren<{
  contentContainerStyle?: StyleProp<ViewStyle>;
  fixedAction?: ReactNode;
  fixedHeader?: ReactNode;
  keyboardAware?: boolean;
  padded?: boolean;
  safeAreaEdges?: Edge[];
  scrollable?: boolean;
}>;

export function AppScreen({
  children,
  contentContainerStyle,
  fixedAction,
  fixedHeader,
  keyboardAware = false,
  padded = true,
  safeAreaEdges = ['top', 'right', 'bottom', 'left'],
  scrollable = false,
}: AppScreenProps) {
  const { isShortHeight, maxContentWidth, screenPadding } = useResponsiveLayout();

  // On short usable viewports (e.g. split-screen, landscape, or compact short screens),
  // place actions inside the scroll flow so forms and previews stay fully reachable.
  const inlineFooterInScroll = Boolean(fixedAction && scrollable && isShortHeight);

  const contentStyles = [
    styles.content,
    { maxWidth: maxContentWidth },
    padded ? { paddingHorizontal: screenPadding } : undefined,
    scrollable ? styles.scrollContent : undefined,
    !scrollable ? styles.staticContent : undefined,
    contentContainerStyle,
  ];

  return (
    <SafeAreaView edges={safeAreaEdges} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={keyboardAware ? (Platform.OS === 'ios' ? 'padding' : 'height') : undefined}
        enabled={keyboardAware}
        style={styles.keyboardArea}
      >
        {fixedHeader ? (
          <View
            style={[
              styles.headerArea,
              padded ? { paddingHorizontal: screenPadding } : undefined,
            ]}
          >
            <View style={[styles.headerInner, { maxWidth: maxContentWidth }]}>
              {fixedHeader}
            </View>
          </View>
        ) : null}

        {scrollable ? (
          <ScrollView
            contentContainerStyle={contentStyles}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.scroller}
          >
            {children}
            {inlineFooterInScroll ? (
              <View style={styles.inlineActionArea}>{fixedAction}</View>
            ) : null}
          </ScrollView>
        ) : (
          <View style={contentStyles}>{children}</View>
        )}

        {fixedAction && !inlineFooterInScroll ? (
          <View style={[styles.actionArea, { paddingHorizontal: screenPadding }]}>
            <View style={[styles.actionInner, { maxWidth: maxContentWidth }]}>
              {fixedAction}
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.appBackground,
  },
  keyboardArea: {
    flex: 1,
  },
  headerArea: {
    backgroundColor: colors.appBackground,
    zIndex: 10,
  },
  headerInner: {
    width: '100%',
    alignSelf: 'center',
  },
  scroller: {
    flex: 1,
  },
  content: {
    width: '100%',
    alignSelf: 'center',
    boxSizing: 'border-box',
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.xxl,
  },
  staticContent: {
    flex: 1,
  },
  inlineActionArea: {
    marginTop: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  actionArea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.appBackground,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  actionInner: {
    width: '100%',
    alignSelf: 'center',
  },
});
