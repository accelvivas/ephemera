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

import { colors, layout, spacing } from '@/theme/tokens';

type AppScreenProps = PropsWithChildren<{
  contentContainerStyle?: StyleProp<ViewStyle>;
  fixedAction?: ReactNode;
  keyboardAware?: boolean;
  padded?: boolean;
  safeAreaEdges?: Edge[];
  scrollable?: boolean;
}>;

export function AppScreen({
  children,
  contentContainerStyle,
  fixedAction,
  keyboardAware = false,
  padded = true,
  safeAreaEdges = ['top', 'right', 'bottom', 'left'],
  scrollable = false,
}: AppScreenProps) {
  const contentStyles = [
    styles.content,
    padded ? styles.padded : undefined,
    scrollable ? styles.scrollContent : undefined,
    !scrollable ? styles.staticContent : undefined,
    contentContainerStyle,
  ];

  return (
    <SafeAreaView edges={safeAreaEdges} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={keyboardAware && Platform.OS === 'ios' ? 'padding' : undefined}
        enabled={keyboardAware}
        style={styles.keyboardArea}
      >
        {scrollable ? (
          <ScrollView
            contentContainerStyle={contentStyles}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.scroller}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={contentStyles}>{children}</View>
        )}

        {fixedAction ? (
          <View style={styles.actionArea}>
            <View style={styles.actionInner}>{fixedAction}</View>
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
  scroller: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    boxSizing: 'border-box',
  },
  padded: {
    paddingHorizontal: layout.screenPadding,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: spacing.xxl,
  },
  staticContent: {
    flex: 1,
  },
  actionArea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.appBackground,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  actionInner: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
  },
});
