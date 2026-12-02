import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/ui/app-text';
import { colors, fontFamilies } from '@/theme/tokens';

// Distance from the starting touch, divided by the measured paper width.
export const TEAR_COMPLETION = 0.88;
const TEAR_TARGET_HEIGHT = 52;
const HAPTIC_STEP = 0.15;
let hapticInFlight = false;

function pulse(stage: 'start' | 'tick') {
  if (hapticInFlight) return;
  hapticInFlight = true;
  void sealHaptic(stage).finally(() => {
    hapticInFlight = false;
  });
}

function gestureTime() {
  'worklet';
  return Date.now();
}

export async function sealHaptic(stage: 'start' | 'tick' | 'saved') {
  try {
    if (Platform.OS === 'android') {
      const effect =
        stage === 'saved'
          ? Haptics.AndroidHaptics.Confirm
          : stage === 'start'
            ? Haptics.AndroidHaptics.Gesture_Start
            : Haptics.AndroidHaptics.Segment_Tick;
      await Haptics.performAndroidHapticsAsync(effect);
    } else if (stage === 'saved') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Haptics are optional feedback.
  }
}

export function SealTear({
  seam,
  counterfoil,
  enabled,
  saved,
  onBegin,
  onReset,
  onIdle,
  onComplete,
  onDetached,
}: {
  readonly seam: ReactNode;
  readonly counterfoil: ReactNode;
  readonly enabled: boolean;
  readonly saved: boolean;
  readonly onBegin: () => void;
  readonly onReset: () => void;
  readonly onIdle: () => void;
  readonly onComplete: () => void;
  readonly onDetached: () => void;
}) {
  const [width, setWidth] = useState(0);
  const [seamHeight, setSeamHeight] = useState(0);
  const prevWidthRef = useRef(0);
  const progress = useSharedValue(0);
  const cueDrift = useSharedValue(0);
  const invalid = useSharedValue(false);
  const completed = useSharedValue(false);
  const milestone = useSharedValue(0);
  const lastPulse = useSharedValue(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (saved) progress.set(1);
  }, [progress, saved]);

  // Safely reset an in-progress tear if the window/ticket width changes mid-gesture (e.g. foldable/split-screen).
  useEffect(() => {
    if (width > 0 && prevWidthRef.current > 0 && prevWidthRef.current !== width && !saved) {
      invalid.set(true);
      progress.set(0);
      milestone.set(0);
      onIdle();
    }
    if (width > 0) {
      prevWidthRef.current = width;
    }
  }, [invalid, milestone, onIdle, progress, saved, width]);

  useEffect(() => {
    if (saved || reducedMotion || !enabled) {
      cueDrift.value = 0;
      return;
    }
    cueDrift.value = withRepeat(
      withSequence(
        withTiming(5, {
          duration: 950,
          easing: Easing.inOut(Easing.quad),
          reduceMotion: ReduceMotion.System,
        }),
        withTiming(0, {
          duration: 950,
          easing: Easing.inOut(Easing.quad),
          reduceMotion: ReduceMotion.System,
        })
      ),
      -1,
      false
    );
  }, [cueDrift, enabled, reducedMotion, saved]);

  const gesture = Gesture.Pan()
    .enabled(enabled && width > 0)
    .maxPointers(1)
    .activeOffsetX(8)
    .failOffsetX(-8)
    .failOffsetY([-12, 12])
    .onBegin(() => {
      invalid.set(false);
      completed.set(false);
      milestone.set(0);
    })
    .onTouchesDown((event, manager) => {
      if (event.numberOfTouches !== 1 || (event.changedTouches[0]?.x ?? width) > width * 0.12) {
        invalid.set(true);
        manager.fail();
      }
    })
    .onStart(() => {
      lastPulse.set(gestureTime());
      scheduleOnRN(onBegin);
      scheduleOnRN(pulse, 'start');
    })
    .onUpdate(({ translationX, translationY }) => {
      if (Math.abs(translationY) > 28) invalid.set(true);
      if (invalid.value) return;
      progress.set(Math.min(1, Math.max(0, translationX / width)));
      const step = Math.floor(progress.value / HAPTIC_STEP);
      if (step > milestone.value) {
        milestone.set(step);
        const now = gestureTime();
        if (now - lastPulse.value >= 55) {
          lastPulse.set(now);
          scheduleOnRN(pulse, 'tick');
        }
      }
    })
    .onEnd((event, success) => {
      if (
        success &&
        !invalid.value &&
        Math.abs(event.translationY) <= 28 &&
        event.translationX / width >= TEAR_COMPLETION
      ) {
        completed.set(true);
        progress.set(withTiming(1, { duration: 100 }));
        scheduleOnRN(onComplete);
      }
    })
    .onFinalize((_event, _success) => {
      if (completed.value) return;
      if (progress.value > 0) {
        scheduleOnRN(onReset);
        progress.set(
          withTiming(0, { duration: 150 }, (finished) => {
            if (finished) scheduleOnRN(onIdle);
          })
        );
      } else {
        scheduleOnRN(onIdle);
      }
    });

  const paper = useAnimatedStyle(() => ({
    transform: [
      { translateY: reducedMotion ? 0 : 4 * progress.value },
      { rotate: `${reducedMotion ? 0 : -2.8 * progress.value}deg` },
    ],
  }));

  const split = useAnimatedStyle(() => ({
    width: width * progress.value,
  }));

  const tearTip = useAnimatedStyle(() => ({
    opacity: !saved && progress.value > 0.02 && progress.value < 0.99 ? 1 : 0,
    transform: [{ translateX: Math.max(0, width * progress.value - 2) }],
  }));

  const startCue = useAnimatedStyle(() => ({
    opacity: saved ? 0 : Math.max(0, 1 - progress.value * 5),
    transform: [{ translateX: reducedMotion ? 0 : cueDrift.value }],
  }));

  const touchPadding = seamHeight ? Math.max(0, (TEAR_TARGET_HEIGHT - seamHeight) / 2) : 0;

  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ marginTop: -touchPadding, paddingTop: touchPadding, zIndex: 1 }}
    >
      <View
        style={[
          styles.seam,
          { paddingVertical: touchPadding, marginVertical: -touchPadding },
        ]}
      >
        <View onLayout={({ nativeEvent }) => setSeamHeight(nativeEvent.layout.height)}>
          {seam}
        </View>
        <Animated.View pointerEvents="none" style={[styles.split, split]} />
        <Animated.View pointerEvents="none" style={[styles.tearTip, tearTip]} />
        {!saved ? (
          <Animated.View pointerEvents="none" style={[styles.startCue, startCue]}>
            <View style={styles.startNotchTab} />
            <View style={styles.swipeBadge}>
              <AppText allowFontScaling={false} color={colors.accent} style={styles.swipeCueText}>
                TEAR ›
              </AppText>
            </View>
          </Animated.View>
        ) : null}
        {!saved ? (
          <GestureDetector gesture={gesture}>
            <View collapsable={false} style={styles.target} />
          </GestureDetector>
        ) : null}
      </View>
      <FallingStrip onDetached={onDetached} saved={saved}>
        <Animated.View style={[styles.strip, paper]}>{counterfoil}</Animated.View>
      </FallingStrip>
    </View>
  );
}

function FallingStrip({
  saved,
  children,
  onDetached,
}: {
  readonly saved: boolean;
  readonly children: ReactNode;
  readonly onDetached: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const motion = useAnimatedStyle(() => ({
    opacity: withTiming(
      saved ? 0 : 1,
      { duration: 420, reduceMotion: ReduceMotion.System },
      (finished) => {
        if (finished && saved) scheduleOnRN(onDetached);
      }
    ),
    transform: [
      { translateY: withTiming(saved && !reducedMotion ? 42 : 0, { duration: 420 }) },
      { rotate: withTiming(saved && !reducedMotion ? '-5.5deg' : '0deg', { duration: 420 }) },
    ],
  }));
  return <Animated.View style={motion}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  seam: {
    zIndex: 1,
  },
  target: {
    ...StyleSheet.absoluteFill,
    touchAction: 'pan-y',
  },
  split: {
    position: 'absolute',
    top: '50%',
    marginTop: -1.25,
    height: 2.5,
    left: 0,
    backgroundColor: colors.appBackground,
  },
  tearTip: {
    position: 'absolute',
    left: 0,
    top: '50%',
    marginTop: -5,
    width: 3,
    height: 10,
    backgroundColor: colors.accent,
  },
  startCue: {
    position: 'absolute',
    left: 2,
    top: '50%',
    marginTop: -9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  startNotchTab: {
    width: 4,
    height: 14,
    backgroundColor: colors.accent,
  },
  swipeBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    backgroundColor: 'rgba(10, 10, 12, 0.86)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(215, 106, 82, 0.6)',
  },
  swipeCueText: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8.5,
    lineHeight: 11,
    letterSpacing: 1.2,
  },
  strip: {
    transformOrigin: 'right top',
  },
});
