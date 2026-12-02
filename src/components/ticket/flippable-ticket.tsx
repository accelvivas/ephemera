import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

export type TicketSide = 'front' | 'back';

interface FlippableTicketProps {
  readonly side: TicketSide;
  readonly onFlip: () => void;
  readonly accessibilityLabel: string;
  readonly accessibilityHint: string;
  readonly layoutKey?: string | number;
  readonly front: ReactNode;
  readonly back: (measuredFrontHeight: number | undefined) => ReactNode;
}

const FLIP_DURATION_MS = 400;

async function triggerFlipHaptic() {
  try {
    if (Platform.OS === 'android') {
      await Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Haptics are optional feedback.
  }
}

export function FlippableTicket({
  side,
  onFlip,
  accessibilityLabel,
  accessibilityHint,
  layoutKey,
  front,
  back,
}: FlippableTicketProps) {
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(side === 'front' ? 0 : 180);
  const fade = useSharedValue(1);
  const [measuredFront, setMeasuredFront] = useState<{
    readonly key: string | number | undefined;
    readonly height: number;
  }>();
  const [measuredBack, setMeasuredBack] = useState<{
    readonly key: string | number | undefined;
    readonly height: number;
  }>();
  const [isFlipping, setIsFlipping] = useState(false);
  const isMountedRef = useRef(true);
  const lastSideRef = useRef<TicketSide>(side);

  const frontHeight =
    measuredFront && measuredFront.key === layoutKey ? measuredFront.height : undefined;
  const backHeight =
    measuredBack && measuredBack.key === layoutKey ? measuredBack.height : undefined;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cancelAnimation(rotation);
      cancelAnimation(fade);
    };
  }, [fade, rotation]);

  const handleAnimationEnd = useCallback((finished?: boolean) => {
    if (!isMountedRef.current) return;
    setIsFlipping(false);
    if (finished) {
      void triggerFlipHaptic();
    }
  }, []);

  useEffect(() => {
    if (lastSideRef.current === side) {
      return;
    }
    lastSideRef.current = side;
    setIsFlipping(true);

    if (reducedMotion) {
      rotation.set(side === 'front' ? 0 : 180);
      fade.set(0.35);
      fade.set(
        withTiming(1, { duration: 140 }, (finished) => {
          scheduleOnRN(handleAnimationEnd, finished);
        })
      );
      return;
    }

    const targetAngle = side === 'front' ? 0 : 180;
    rotation.set(
      withTiming(
        targetAngle,
        {
          duration: FLIP_DURATION_MS,
          easing: Easing.inOut(Easing.cubic),
        },
        (finished) => {
          scheduleOnRN(handleAnimationEnd, finished);
        }
      )
    );
  }, [fade, handleAnimationEnd, reducedMotion, rotation, side]);

  const frontAnimatedStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      const visible = rotation.value < 90;
      return {
        opacity: visible ? fade.value : 0,
        zIndex: visible ? 2 : 1,
      };
    }

    const visible = rotation.value < 90;
    return {
      opacity: visible ? 1 : 0,
      zIndex: visible ? 2 : 1,
      transform: [{ perspective: 1100 }, { rotateY: `${rotation.value}deg` }],
    };
  });

  const backAnimatedStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      const visible = rotation.value >= 90;
      return {
        opacity: visible ? fade.value : 0,
        zIndex: visible ? 2 : 1,
      };
    }

    const visible = rotation.value >= 90;
    return {
      opacity: visible ? 1 : 0,
      zIndex: visible ? 2 : 1,
      transform: [{ perspective: 1100 }, { rotateY: `${rotation.value + 180}deg` }],
    };
  });

  const handlePress = useCallback(() => {
    if (isFlipping) {
      return;
    }
    onFlip();
  }, [isFlipping, onFlip]);

  const containerMinHeight =
    frontHeight && backHeight
      ? Math.max(frontHeight, backHeight)
      : frontHeight ?? backHeight;

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      onPress={handlePress}
      style={[
        styles.stage,
        containerMinHeight ? { minHeight: containerMinHeight } : undefined,
      ]}
    >
      <Animated.View
        accessibilityElementsHidden={side !== 'front'}
        importantForAccessibility={side === 'front' ? 'auto' : 'no-hide-descendants'}
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.height);
          if (next > 0 && next !== frontHeight) {
            setMeasuredFront({ key: layoutKey, height: next });
          }
        }}
        pointerEvents={side === 'front' && !isFlipping ? 'auto' : 'none'}
        style={[styles.face, styles.frontFace, frontAnimatedStyle]}
      >
        {front}
      </Animated.View>

      <Animated.View
        accessibilityElementsHidden={side !== 'back'}
        importantForAccessibility={side === 'back' ? 'auto' : 'no-hide-descendants'}
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.height);
          if (next > 0 && next !== backHeight) {
            setMeasuredBack({ key: layoutKey, height: next });
          }
        }}
        pointerEvents={side === 'back' && !isFlipping ? 'auto' : 'none'}
        style={[styles.face, styles.backFace, backAnimatedStyle]}
      >
        {back(frontHeight)}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  face: {
    width: '100%',
    backfaceVisibility: 'hidden',
  },
  frontFace: {
    position: 'relative',
  },
  backFace: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
