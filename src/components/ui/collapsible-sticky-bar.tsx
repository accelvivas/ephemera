import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

interface CollapsibleStickyBarProps {
  readonly progress: SharedValue<number>;
  readonly interactive: boolean;
  readonly horizontalPadding: number;
  readonly maxContentWidth: number;
  readonly left?: ReactNode;
  readonly center?: ReactNode;
  readonly right?: ReactNode;
}

/**
 * Compact sticky navigation header overlaid cleanly at the top of browsing screens.
 * Driven purely on the UI thread via `progress` (0 = hidden, 1 = visible) while
 * toggling touch/accessibility interactivity only when crossing the visibility threshold.
 */
export function CollapsibleStickyBar({
  progress,
  interactive,
  horizontalPadding,
  maxContentWidth,
  left,
  center,
  right,
}: CollapsibleStickyBarProps) {
  const reducedMotion = useReducedMotion();

  const animatedStyle = useAnimatedStyle(() => {
    const opacity = interpolate(progress.value, [0, 1], [0, 1], Extrapolation.CLAMP);
    if (reducedMotion) {
      return { opacity };
    }
    const translateY = interpolate(progress.value, [0, 1], [-8, 0], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }],
    };
  });

  return (
    <Animated.View
      accessibilityElementsHidden={!interactive}
      importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}
      pointerEvents={interactive ? 'auto' : 'none'}
      style={[styles.overlay, { paddingHorizontal: horizontalPadding }, animatedStyle]}
    >
      <View style={[styles.inner, { maxWidth: maxContentWidth }]}>
        {left ? <View style={styles.left}>{left}</View> : null}
        {center ? <View style={styles.center}>{center}</View> : null}
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: colors.appBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  inner: {
    width: '100%',
    alignSelf: 'center',
    minHeight: 52,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
