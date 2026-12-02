import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { TicketRenderModel } from '@/components/ticket/ticket-render-model';
import { PaperText as AppText } from '@/components/ticket/paper-text';
import { colors, fontFamilies, motion, spacing } from '@/theme/tokens';

// The seam and strip are adjacent in the renderer's own layout coordinate space.
export type RenderTearParts = (seam: ReactNode, counterfoil: ReactNode) => ReactNode;

export function TicketTearParts({
  sealed,
  seam,
  children,
  render,
}: {
  readonly sealed: boolean;
  readonly seam: ReactNode;
  readonly children: ReactNode;
  readonly render?: RenderTearParts;
}) {
  if (render) return render(seam, children);
  if (sealed) return null;
  return (
    <>
      {seam}
      {children}
    </>
  );
}

export function TicketSealStamp({
  model,
  animate,
  compact = false,
}: {
  readonly model: TicketRenderModel;
  readonly animate: boolean;
  readonly compact?: boolean;
}) {
  const opacity = useSharedValue(animate ? 0 : 1);
  const scale = useSharedValue(animate ? 1.1 : 1);

  useEffect(() => {
    if (!model.isSealed) return;
    if (!animate) {
      opacity.value = 1;
      scale.value = 1;
      return;
    }
    opacity.value = withTiming(1, {
      duration: motion.transition,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
    scale.value = withTiming(1, {
      duration: motion.transition,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [animate, model.isSealed, opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { rotate: compact ? '0deg' : '-1.8deg' },
      { scale: scale.value },
    ],
  }));

  if (!model.isSealed) return null;

  return (
    <Animated.View
      accessibilityLabel={`Sealed ${model.serialLabel}${model.validationLabel ? `, ${model.validationLabel}` : ''}`}
      style={[
        styles.outerStamp,
        compact ? styles.compactOuterStamp : undefined,
        animatedStyle,
      ]}
    >
      <View style={[styles.innerStamp, compact ? styles.compactInnerStamp : undefined]}>
        <AppText
          color={colors.sealStamp}
          style={compact ? styles.compactPrimary : styles.stampPrimary}
        >
          {compact ? model.serialLabel : `SEALED · ${model.serialLabel}`}
        </AppText>
        {!compact && model.validationLabel ? (
          <AppText color={colors.sealStamp} style={styles.stampDate}>
            {model.validationLabel}
          </AppText>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outerStamp: {
    alignSelf: 'flex-start',
    borderWidth: 1.25,
    borderColor: colors.sealStamp,
    padding: 2,
    marginTop: spacing.xxs,
    backgroundColor: 'rgba(148, 63, 44, 0.045)',
  },
  compactOuterStamp: {
    borderWidth: 1,
    padding: 1.5,
  },
  innerStamp: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 63, 44, 0.55)',
    paddingHorizontal: spacing.xs,
    paddingVertical: 4,
    gap: 1,
  },
  compactInnerStamp: {
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  stampPrimary: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 1.3,
  },
  compactPrimary: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8,
    lineHeight: 11,
    letterSpacing: 0.9,
  },
  stampDate: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 11,
    letterSpacing: 0.75,
    opacity: 0.88,
  },
});
