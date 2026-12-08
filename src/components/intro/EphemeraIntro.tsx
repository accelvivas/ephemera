import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { PaperText } from '@/components/ticket/paper-text';
import {
  buildPerforationBandPath,
  buildSerratedEdgePath,
} from '@/components/ticket/ticket-paper-geometry';
import { AppText } from '@/components/ui/app-text';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { colors, fontFamilies, spacing } from '@/theme/tokens';

export interface EphemeraIntroProps {
  /** Whether app initialization (SQLite / migrations / recovery) has settled. */
  readonly appReady: boolean;
  /** Immediately dismisses the intro (for example, if storage initialization failed). */
  readonly forceSkip?: boolean;
  /** Fires once when the pure Studio Black canvas has laid out so native splash can hide cleanly. */
  readonly onCanvasReady?: () => void;
  /** Fires at most once when the intro has completely finished and can be unmounted. */
  readonly onFinish: () => void;
}

const INTRO_BG = colors.studioBlack; // #0D0D0F
const INTRO_PAPER = '#EFE7D7';
const INTRO_PAPER_DEEP = '#E4DBC7';
const INTRO_INK = '#292721';
const INTRO_MUTED_INK = '#756C5E';
const INTRO_RULE = 'rgba(41, 39, 33, 0.22)';
const INTRO_SUBTLE_RULE = 'rgba(41, 39, 33, 0.1)';
const INTRO_TEAR_DASH = 'rgba(41, 39, 33, 0.42)';

const SERRATION_HEIGHT = 6;
const PERFORATION_HEIGHT = 20;
const NOTCH_RADIUS = 7;

// Timeline milestones (ms) totaling 2,200 ms under normal ready conditions:
// Stage A (0–200): Pure Studio Black canvas
// Stage B (200–550): Ticket emergence (350 ms)
// Stage C (550–1,150): Progressive left-to-right perforation tear (600 ms)
// Stage D (1,150–1,500): Counterfoil detachment & gravity fall (350 ms)
// Stage E (1,500–1,850): Retained paper resolves into Ephemera wordmark (350 ms)
// Stage F (1,850–2,050): Wordmark hold (200 ms)
// Stage G (2,050–2,200): Fade overlay out to reveal initialized Archive (150 ms)
const STAGE_B_START = 200;
const STAGE_B_DURATION = 350;
const STAGE_C_START = 550;
const STAGE_C_DURATION = 600;
const STAGE_D_START = 1150;
const STAGE_D_DURATION = 350;
const STAGE_E_START = 1500;
const STAGE_E_DURATION = 350;
const STAGE_F_END = 2050;
const STAGE_G_DURATION = 150;

const REDUCED_FADE_IN_MS = 100;
const REDUCED_HOLD_END_MS = 200;
const REDUCED_EXIT_MS = 100;

const AbstractPhotoFrame = memo(function AbstractPhotoFrame({
  width,
}: {
  readonly width: number;
}) {
  const height = Math.round(width * 0.72);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.round(Math.min(width, height) * 0.22);

  return (
    <View style={styles.photoMat}>
      <Svg height={height} viewBox={`0 0 ${width} ${height}`} width={width}>
        <Rect fill={INTRO_PAPER_DEEP} height={height} width={width} x={0} y={0} />
        {/* Inner archival crop border */}
        <Rect
          fill="none"
          height={height - 14}
          stroke={INTRO_RULE}
          strokeWidth={0.75}
          width={width - 14}
          x={7}
          y={7}
        />
        {/* Subtle rangefinder corner brackets */}
        <Path
          d={`M 16 26 L 16 16 L 26 16 M ${width - 26} 16 L ${width - 16} 16 L ${width - 16} 26 M 16 ${height - 26} L 16 ${height - 16} L 26 ${height - 16} M ${width - 26} ${height - 16} L ${width - 16} ${height - 16} L ${width - 16} ${height - 26}`}
          fill="none"
          stroke={INTRO_INK}
          strokeOpacity={0.35}
          strokeWidth={1}
        />
        {/* Delicate lens/aperture linework */}
        <Circle
          cx={cx}
          cy={cy}
          fill="none"
          r={radius}
          stroke={INTRO_INK}
          strokeOpacity={0.22}
          strokeWidth={0.85}
        />
        <Circle
          cx={cx}
          cy={cy}
          fill="none"
          r={Math.max(4, Math.round(radius * 0.35))}
          stroke={INTRO_INK}
          strokeOpacity={0.28}
          strokeWidth={0.75}
        />
        <Line
          stroke={INTRO_INK}
          strokeOpacity={0.2}
          strokeWidth={0.75}
          x1={cx - radius - 10}
          x2={cx - radius + 4}
          y1={cy}
          y2={cy}
        />
        <Line
          stroke={INTRO_INK}
          strokeOpacity={0.2}
          strokeWidth={0.75}
          x1={cx + radius - 4}
          x2={cx + radius + 10}
          y1={cy}
          y2={cy}
        />
        <Line
          stroke={INTRO_INK}
          strokeOpacity={0.2}
          strokeWidth={0.75}
          x1={cx}
          x2={cx}
          y1={cy - radius - 8}
          y2={cy - radius + 4}
        />
        <Line
          stroke={INTRO_INK}
          strokeOpacity={0.2}
          strokeWidth={0.75}
          x1={cx}
          x2={cx}
          y1={cy + radius - 4}
          y2={cy + radius + 8}
        />
      </Svg>
    </View>
  );
});

export function EphemeraIntro({
  appReady,
  forceSkip = false,
  onCanvasReady,
  onFinish,
}: EphemeraIntroProps) {
  const responsive = useResponsiveLayout();
  const { insets } = responsive;
  const reducedMotion = useReducedMotion();

  const [canvasLaidOut, setCanvasLaidOut] = useState(false);
  const [timelineReadyForExit, setTimelineReadyForExit] = useState(false);

  const canvasReadyFiredRef = useRef(false);
  const startedRef = useRef(false);
  const exitingRef = useRef(false);
  const completedRef = useRef(false);
  const interruptedRef = useRef(false);
  const mountedRef = useRef(true);

  // Shared animation progress values (all run on the Reanimated UI thread)
  const overlayOpacity = useSharedValue(1);
  const ticketEntrance = useSharedValue(0); // Stage B: 0 -> 1
  const tearProgress = useSharedValue(0); // Stage C: 0 -> 1
  const detachFall = useSharedValue(0); // Stage D: 0 -> 1
  const detachOpacity = useSharedValue(1); // Stage D: 1 -> 0
  const bodyExit = useSharedValue(0); // Stage E: 0 -> 1
  const wordmarkReveal = useSharedValue(0); // Stage E: 0 -> 1
  const accentRuleScale = useSharedValue(0); // Stage E: 0 -> 1

  // Keep ticket proportional to both available width AND available height (leaving clearance for counterfoil fall)
  const widthCap = Math.round(responsive.availableWidth * 0.64);
  const heightCap = Math.round((responsive.availableHeight - 130) * 0.56);
  const ticketWidth = Math.min(Math.max(Math.min(widthCap, heightCap), 184), 268);
  const frameInnerWidth = ticketWidth - 36;
  const wordmarkFontSize = Math.min(48, Math.max(32, Math.round(responsive.availableWidth * 0.12)));

  const topEdgePath = useMemo(
    () => buildSerratedEdgePath(ticketWidth, SERRATION_HEIGHT, 'top', 9),
    [ticketWidth]
  );
  const bottomEdgePath = useMemo(
    () => buildSerratedEdgePath(ticketWidth, SERRATION_HEIGHT, 'bottom', 9),
    [ticketWidth]
  );
  const tornUpperPath = useMemo(
    () => buildSerratedEdgePath(ticketWidth, SERRATION_HEIGHT, 'bottom', 8),
    [ticketWidth]
  );
  const tornCounterfoilTopPath = useMemo(
    () => buildSerratedEdgePath(ticketWidth, 5, 'top', 8),
    [ticketWidth]
  );
  const perforationPath = useMemo(
    () => buildPerforationBandPath(ticketWidth, PERFORATION_HEIGHT, NOTCH_RADIUS),
    [ticketWidth]
  );
  const perforationDots = useMemo(() => {
    const startX = NOTCH_RADIUS + 9;
    const endX = ticketWidth - startX;
    const dots: number[] = [];
    for (let x = startX; x <= endX; x += 11) {
      dots.push(x);
    }
    return dots;
  }, [ticketWidth]);

  const stopAllAnimations = useCallback(() => {
    cancelAnimation(overlayOpacity);
    cancelAnimation(ticketEntrance);
    cancelAnimation(tearProgress);
    cancelAnimation(detachFall);
    cancelAnimation(detachOpacity);
    cancelAnimation(bodyExit);
    cancelAnimation(wordmarkReveal);
    cancelAnimation(accentRuleScale);
  }, [
    accentRuleScale,
    bodyExit,
    detachFall,
    detachOpacity,
    overlayOpacity,
    tearProgress,
    ticketEntrance,
    wordmarkReveal,
  ]);

  const completeOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    stopAllAnimations();
    onFinish();
  }, [onFinish, stopAllAnimations]);

  const markTimelineReady = useCallback(() => {
    if (mountedRef.current) {
      setTimelineReadyForExit(true);
    }
  }, []);

  // Track unmount cleanup
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAllAnimations();
    };
  }, [stopAllAnimations]);

  // Handle forceSkip (e.g., storage initialization failed — never trap the user)
  useEffect(() => {
    if (forceSkip) {
      completeOnce();
    }
  }, [completeOnce, forceSkip]);

  // Scenario A: If backgrounded mid-intro, do not restart; complete safely on return
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (completedRef.current) return;
      if (nextState !== 'active') {
        interruptedRef.current = true;
        stopAllAnimations();
      } else if (interruptedRef.current) {
        if (appReady) {
          completeOnce();
        } else {
          bodyExit.set(1);
          detachOpacity.set(0);
          wordmarkReveal.set(1);
          accentRuleScale.set(1);
          setTimelineReadyForExit(true);
        }
      }
    });
    return () => subscription.remove();
  }, [
    accentRuleScale,
    appReady,
    bodyExit,
    completeOnce,
    detachOpacity,
    stopAllAnimations,
    wordmarkReveal,
  ]);

  // Trigger timeline once the Studio Black canvas has painted & native splash can hide
  useEffect(() => {
    if (!canvasLaidOut || startedRef.current || completedRef.current || forceSkip) {
      return;
    }
    startedRef.current = true;

    if (reducedMotion) {
      wordmarkReveal.set(
        withTiming(1, {
          duration: REDUCED_FADE_IN_MS,
          easing: Easing.out(Easing.quad),
        })
      );
      accentRuleScale.set(
        withTiming(1, {
          duration: REDUCED_FADE_IN_MS,
          easing: Easing.out(Easing.quad),
        })
      );
      const timer = setTimeout(() => {
        markTimelineReady();
      }, REDUCED_HOLD_END_MS);
      return () => clearTimeout(timer);
    }

    // Stage B: Ticket emergence (200–550 ms)
    ticketEntrance.set(
      withDelay(
        STAGE_B_START,
        withTiming(1, {
          duration: STAGE_B_DURATION,
          easing: Easing.out(Easing.cubic),
        })
      )
    );

    // Stage C: Progressive left-to-right perforation tear (550–1,150 ms)
    tearProgress.set(
      withDelay(
        STAGE_C_START,
        withTiming(1, {
          duration: STAGE_C_DURATION,
          easing: Easing.inOut(Easing.cubic),
        })
      )
    );

    // Stage D: Counterfoil detachment & lightweight paper fall (1,150–1,500 ms)
    detachFall.set(
      withDelay(
        STAGE_D_START,
        withTiming(1, {
          duration: STAGE_D_DURATION,
          easing: Easing.in(Easing.quad),
        })
      )
    );
    detachOpacity.set(
      withDelay(
        STAGE_D_START + 70,
        withTiming(0, {
          duration: STAGE_D_DURATION - 70,
          easing: Easing.out(Easing.quad),
        })
      )
    );

    // Stage E: Retained ticket resolves into the Ephemera wordmark (1,500–1,850 ms)
    bodyExit.set(
      withDelay(
        STAGE_E_START,
        withTiming(1, {
          duration: 300,
          easing: Easing.inOut(Easing.cubic),
        })
      )
    );
    accentRuleScale.set(
      withDelay(
        STAGE_E_START + 60,
        withTiming(1, {
          duration: 280,
          easing: Easing.out(Easing.cubic),
        })
      )
    );
    wordmarkReveal.set(
      withDelay(
        STAGE_E_START + 60,
        withTiming(1, {
          duration: STAGE_E_DURATION - 60,
          easing: Easing.out(Easing.cubic),
        })
      )
    );

    // Stage F ends at 2,050 ms -> hand off to Stage G once appReady is true
    const holdTimer = setTimeout(() => {
      markTimelineReady();
    }, STAGE_F_END);

    return () => clearTimeout(holdTimer);
  }, [
    accentRuleScale,
    bodyExit,
    canvasLaidOut,
    detachFall,
    detachOpacity,
    forceSkip,
    markTimelineReady,
    reducedMotion,
    tearProgress,
    ticketEntrance,
    wordmarkReveal,
  ]);

  // Stage G: Fade out intro layer once both timeline and app initialization are ready
  useEffect(() => {
    if (!timelineReadyForExit || !appReady || exitingRef.current || completedRef.current) {
      return;
    }
    exitingRef.current = true;
    const duration = reducedMotion ? REDUCED_EXIT_MS : STAGE_G_DURATION;
    overlayOpacity.set(
      withTiming(
        0,
        { duration, easing: Easing.out(Easing.quad) },
        (finished) => {
          if (finished) {
            scheduleOnRN(completeOnce);
          }
        }
      )
    );
  }, [appReady, completeOnce, overlayOpacity, reducedMotion, timelineReadyForExit]);

  // Failsafe watchdog so a dropped animation callback can never trap startup
  useEffect(() => {
    if (!appReady || completedRef.current) return;
    const watchdog = setTimeout(() => {
      completeOnce();
    }, 3600);
    return () => clearTimeout(watchdog);
  }, [appReady, completeOnce]);

  const handleCanvasLayout = useCallback(() => {
    if (!canvasReadyFiredRef.current) {
      canvasReadyFiredRef.current = true;
      onCanvasReady?.();
      setCanvasLaidOut(true);
    }
  }, [onCanvasReady]);

  // Animated styles
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const ticketStageStyle = useAnimatedStyle(() => {
    const entranceTranslateY = (1 - ticketEntrance.value) * 20;
    const entranceScale = 0.96 + 0.04 * ticketEntrance.value;
    const exitTranslateY = -10 * bodyExit.value;
    const exitScale = 1 - 0.04 * bodyExit.value;
    return {
      opacity: ticketEntrance.value * (1 - bodyExit.value),
      transform: [
        { translateY: entranceTranslateY + exitTranslateY },
        { scale: entranceScale * exitScale },
      ],
    };
  });

  const tornMaskStyle = useAnimatedStyle(() => ({
    width: tearProgress.value * ticketWidth,
  }));

  const tearVertexStyle = useAnimatedStyle(() => {
    const visible = tearProgress.value > 0.02 && tearProgress.value < 0.98 ? 1 : 0;
    return {
      opacity: visible * 0.85,
      transform: [{ translateX: Math.max(0, tearProgress.value * ticketWidth - 1.5) }],
    };
  });

  const counterfoilStyle = useAnimatedStyle(() => {
    // During Stage C (tear), pivot around top-right hinge so left separates progressively
    // while right edge remains connected until 100% tear.
    // During Stage D (detach), continue smoothly into lightweight gravity fall + slight drift.
    const tearDropY = tearProgress.value * 5;
    const tearRotateDeg = -5.2 * tearProgress.value;
    const fallY = detachFall.value * 84;
    const fallRotateDeg = -8.3 * detachFall.value;
    const driftX = -14 * detachFall.value;

    return {
      opacity: detachOpacity.value,
      transform: [
        { translateX: driftX },
        { translateY: tearDropY + fallY },
        { rotate: `${tearRotateDeg + fallRotateDeg}deg` },
      ],
    };
  });

  const counterfoilTornTopStyle = useAnimatedStyle(() => ({
    width: tearProgress.value * ticketWidth,
  }));

  const wordmarkContainerStyle = useAnimatedStyle(() => ({
    opacity: wordmarkReveal.value,
  }));

  const wordmarkTextStyle = useAnimatedStyle(() => ({
    opacity: wordmarkReveal.value,
    transform: [
      { translateY: reducedMotion ? 0 : (1 - wordmarkReveal.value) * 22 },
      { scale: reducedMotion ? 1 : 0.985 + 0.015 * wordmarkReveal.value },
    ],
  }));

  const accentRuleStyle = useAnimatedStyle(() => ({
    opacity: accentRuleScale.value * 0.85,
    transform: [{ scaleX: accentRuleScale.value }],
  }));

  const waitingForSlowInit = timelineReadyForExit && !appReady;

  return (
    <Animated.View
      accessibilityLabel="ephemera opening"
      accessibilityViewIsModal
      onLayout={handleCanvasLayout}
      pointerEvents="auto"
      style={[
        styles.overlay,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
        overlayStyle,
      ]}
    >
      <View style={styles.centerStage}>
        {/* Decorative Introductory Ticket (skipped under Reduced Motion) */}
        {!reducedMotion ? (
          <Animated.View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.ticketWrap, { width: ticketWidth }, ticketStageStyle]}
          >
            {/* Top serrated cardstock edge */}
            <Svg
              height={SERRATION_HEIGHT}
              style={styles.edgeSvg}
              viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
              width={ticketWidth}
            >
              <Path d={topEdgePath} fill={INTRO_PAPER} />
            </Svg>

            {/* Main Retained Paper Body */}
            <View style={styles.paperBody}>
              <View style={styles.outerFrame}>
                <View style={styles.innerFrame}>
                  <View style={[styles.tick, styles.tickTL]} />
                  <View style={[styles.tick, styles.tickTR]} />
                  <View style={[styles.tick, styles.tickBL]} />
                  <View style={[styles.tick, styles.tickBR]} />

                  <View style={styles.masthead}>
                    <PaperText color={INTRO_INK} style={styles.ticketBrand}>
                      ephemera
                    </PaperText>
                    <View style={styles.admitOuter}>
                      <View style={styles.admitInner}>
                        <PaperText color={INTRO_INK} style={styles.admitLabel}>
                          ADMIT ONE
                        </PaperText>
                      </View>
                    </View>
                  </View>

                  <View style={styles.doubleRule}>
                    <View style={styles.rulePrimary} />
                    <View style={styles.ruleSubtle} />
                  </View>

                  <AbstractPhotoFrame width={frameInnerWidth} />

                  <PaperText color={INTRO_MUTED_INK} style={styles.supportingLine}>
                    A MOMENT WORTH KEEPING
                  </PaperText>
                </View>
              </View>
            </View>

            {/* Horizontal Perforation Seam with Progressive Left-to-Right Torn Reveal */}
            <View style={[styles.perforationBand, { width: ticketWidth }]}>
              {/* Intact cream perforation paper */}
              <Svg
                height={PERFORATION_HEIGHT}
                viewBox={`0 0 ${ticketWidth} ${PERFORATION_HEIGHT}`}
                width={ticketWidth}
              >
                <Path d={perforationPath} fill={INTRO_PAPER} />
                <Line
                  stroke={INTRO_TEAR_DASH}
                  strokeDasharray="4 3.5"
                  strokeWidth={1}
                  x1={NOTCH_RADIUS + 4}
                  x2={ticketWidth - NOTCH_RADIUS - 4}
                  y1={PERFORATION_HEIGHT / 2}
                  y2={PERFORATION_HEIGHT / 2}
                />
                {perforationDots.map((cx) => (
                  <Circle
                    key={cx}
                    cx={cx}
                    cy={PERFORATION_HEIGHT / 2}
                    fill="rgba(41, 39, 33, 0.18)"
                    r={1}
                  />
                ))}
              </Svg>

              {/* Progressively revealed Studio Black gap + serrated torn upper paper edge */}
              <Animated.View pointerEvents="none" style={[styles.tornMask, tornMaskStyle]}>
                <View style={[styles.tornVoid, { width: ticketWidth }]}>
                  <Svg
                    height={SERRATION_HEIGHT}
                    viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
                    width={ticketWidth}
                  >
                    <Path d={tornUpperPath} fill={INTRO_PAPER} />
                  </Svg>
                </View>
              </Animated.View>

              {/* Subtle vermilion-oxide hairline marker at active separation vertex */}
              <Animated.View pointerEvents="none" style={[styles.tearVertex, tearVertexStyle]} />
            </View>

            {/* Independently Animated Detachable Counterfoil */}
            <Animated.View style={[styles.counterfoilWrap, counterfoilStyle]}>
              {/* Matching serrated upper fiber edge revealed along the torn top of the counterfoil */}
              <Animated.View
                pointerEvents="none"
                style={[styles.counterfoilTornTopMask, counterfoilTornTopStyle]}
              >
                <Svg
                  height={5}
                  viewBox={`0 0 ${ticketWidth} 5`}
                  width={ticketWidth}
                >
                  <Path d={tornCounterfoilTopPath} fill={INTRO_PAPER} />
                </Svg>
              </Animated.View>

              <View style={styles.counterfoilBody}>
                <View style={styles.counterfoilInner}>
                  <PaperText color={INTRO_INK} style={styles.counterfoilLabel}>
                    KEEP THIS MOMENT
                  </PaperText>
                </View>
              </View>

              <Svg
                height={SERRATION_HEIGHT}
                style={styles.edgeSvg}
                viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
                width={ticketWidth}
              >
                <Path d={bottomEdgePath} fill={INTRO_PAPER} />
              </Svg>
            </Animated.View>
          </Animated.View>
        ) : null}

        {/* Centered Editorial Wordmark Reveal (Stages E & F) */}
        <Animated.View
          pointerEvents="none"
          style={[styles.wordmarkLayer, wordmarkContainerStyle]}
        >
          <View style={styles.wordmarkClip}>
            <Animated.View style={wordmarkTextStyle}>
              <AppText
                color={INTRO_PAPER}
                style={[
                  styles.wordmark,
                  {
                    fontSize: wordmarkFontSize,
                    lineHeight: Math.round(wordmarkFontSize * 1.32),
                  },
                ]}
              >
                ephemera
              </AppText>
            </Animated.View>
          </View>

          <Animated.View style={[styles.accentRule, accentRuleStyle]} />

          {waitingForSlowInit ? (
            <AppText color={colors.textSecondary} style={styles.slowInitText} variant="metadata">
              OPENING ARCHIVE…
            </AppText>
          ) : null}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
    backgroundColor: INTRO_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerStage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  ticketWrap: {
    alignItems: 'center',
  },
  edgeSvg: {
    display: 'flex',
  },
  paperBody: {
    width: '100%',
    backgroundColor: INTRO_PAPER,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  outerFrame: {
    borderWidth: 1,
    borderColor: INTRO_RULE,
    padding: 2.5,
  },
  innerFrame: {
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: INTRO_RULE,
    padding: spacing.xs + 2,
    gap: spacing.xs + 2,
  },
  tick: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderColor: INTRO_INK,
    opacity: 0.35,
  },
  tickTL: {
    top: -1,
    left: -1,
    borderTopWidth: 1,
    borderLeftWidth: 1,
  },
  tickTR: {
    top: -1,
    right: -1,
    borderTopWidth: 1,
    borderRightWidth: 1,
  },
  tickBL: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
  },
  tickBR: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 1,
    borderRightWidth: 1,
  },
  masthead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  ticketBrand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 2,
  },
  admitOuter: {
    borderWidth: 1,
    borderColor: INTRO_INK,
    padding: 1.5,
  },
  admitInner: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: INTRO_RULE,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  admitLabel: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 7.5,
    lineHeight: 10,
    letterSpacing: 1.2,
  },
  doubleRule: {
    gap: 2,
  },
  rulePrimary: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: INTRO_RULE,
  },
  ruleSubtle: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: INTRO_SUBTLE_RULE,
  },
  photoMat: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  supportingLine: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.45,
    textAlign: 'center',
    paddingTop: 2,
  },
  perforationBand: {
    position: 'relative',
    height: PERFORATION_HEIGHT,
    overflow: 'hidden',
  },
  tornMask: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  tornVoid: {
    height: PERFORATION_HEIGHT,
    backgroundColor: INTRO_BG,
    justifyContent: 'flex-start',
  },
  tearVertex: {
    position: 'absolute',
    left: 0,
    top: 4,
    width: 2,
    height: PERFORATION_HEIGHT - 8,
    backgroundColor: colors.accent,
  },
  counterfoilWrap: {
    width: '100%',
    transformOrigin: 'right top',
    marginTop: -1,
  },
  counterfoilTornTopMask: {
    position: 'absolute',
    left: 0,
    top: -4,
    height: 5,
    overflow: 'hidden',
    zIndex: 2,
  },
  counterfoilBody: {
    width: '100%',
    backgroundColor: INTRO_PAPER,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  counterfoilInner: {
    borderWidth: 1,
    borderColor: INTRO_RULE,
    backgroundColor: 'rgba(228, 219, 199, 0.42)',
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterfoilLabel: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 1.5,
  },
  wordmarkLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  wordmarkClip: {
    overflow: 'hidden',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  wordmark: {
    fontFamily: fontFamilies.display,
    letterSpacing: -1,
    textAlign: 'center',
  },
  accentRule: {
    width: 40,
    height: 1,
    backgroundColor: colors.accent,
    marginTop: spacing.sm,
  },
  slowInitText: {
    marginTop: spacing.md,
    letterSpacing: 1.5,
  },
});
