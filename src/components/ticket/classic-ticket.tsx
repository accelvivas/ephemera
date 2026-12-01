import { memo, useCallback, useId, useMemo, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import {
  buildPerforationBandPath,
  buildSerratedEdgePath,
} from '@/components/ticket/ticket-paper-geometry';
import type { TicketRenderMode, TicketRenderModel } from '@/components/ticket/ticket-render-model';
import { colors, fontFamilies, spacing } from '@/theme/tokens';

interface ClassicTicketProps {
  readonly model: TicketRenderModel;
  readonly mode?: TicketRenderMode;
  readonly width?: number;
}

const SERRATION_HEIGHT = 7;
const PERFORATION_HEIGHT = 22;
const NOTCH_RADIUS = 9;
const RULE_INK = 'rgba(40, 37, 34, 0.22)';
const SUBTLE_INK = 'rgba(40, 37, 34, 0.08)';
const TEAR_LINE_INK = 'rgba(40, 37, 34, 0.42)';

const PaperGrainOverlay = memo(function PaperGrainOverlay({ patternId }: { patternId: string }) {
  return (
    <View pointerEvents="none" style={styles.grainOverlay}>
      <Svg height="100%" width="100%">
        <Defs>
          <Pattern height="24" id={patternId} patternUnits="userSpaceOnUse" width="24">
            <Circle cx="3" cy="5" fill="#282522" fillOpacity="0.035" r="0.7" />
            <Circle cx="15" cy="3" fill="#282522" fillOpacity="0.025" r="0.6" />
            <Circle cx="9" cy="14" fill="#282522" fillOpacity="0.03" r="0.8" />
            <Circle cx="21" cy="18" fill="#282522" fillOpacity="0.03" r="0.6" />
            <Circle cx="5" cy="21" fill="#282522" fillOpacity="0.02" r="0.55" />
            <Circle cx="18" cy="10" fill="#FFFFFF" fillOpacity="0.16" r="0.6" />
          </Pattern>
        </Defs>
        <Rect fill={`url(#${patternId})`} height="100%" width="100%" />
      </Svg>
    </View>
  );
});

export const ClassicTicket = memo(function ClassicTicket({
  model,
  mode = 'preview',
  width: explicitWidth,
}: ClassicTicketProps) {
  const rawId = useId();
  const patternId = useMemo(() => `paper-grain-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId]);
  const [measuredWidth, setMeasuredWidth] = useState<number>(explicitWidth ?? 320);

  const ticketWidth = explicitWidth ?? measuredWidth;
  const isCompact = mode === 'thumbnail';

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (explicitWidth !== undefined) {
        return;
      }
      const nextWidth = Math.round(event.nativeEvent.layout.width);
      if (nextWidth > 0 && nextWidth !== measuredWidth) {
        setMeasuredWidth(nextWidth);
      }
    },
    [explicitWidth, measuredWidth]
  );

  const topEdgePath = useMemo(
    () => buildSerratedEdgePath(ticketWidth, SERRATION_HEIGHT, 'top', isCompact ? 8 : 10),
    [isCompact, ticketWidth]
  );

  const bottomEdgePath = useMemo(
    () => buildSerratedEdgePath(ticketWidth, SERRATION_HEIGHT, 'bottom', isCompact ? 8 : 10),
    [isCompact, ticketWidth]
  );

  const perforationPath = useMemo(
    () =>
      buildPerforationBandPath(
        ticketWidth,
        PERFORATION_HEIGHT,
        isCompact ? 6 : NOTCH_RADIUS
      ),
    [isCompact, ticketWidth]
  );

  const perforationDots = useMemo(() => {
    const startX = (isCompact ? 6 : NOTCH_RADIUS) + 10;
    const endX = ticketWidth - startX;
    const spacingX = isCompact ? 10 : 12;
    const dots: number[] = [];
    for (let x = startX; x <= endX; x += spacingX) {
      dots.push(x);
    }
    return dots;
  }, [isCompact, ticketWidth]);

  const titleFontSize = isCompact ? 18 : ticketWidth < 330 ? 25 : 28;
  const titleLineHeight = Math.round(titleFontSize * 1.15);
  const bodyPadding = isCompact ? spacing.sm : spacing.lg;

  return (
    <View
      accessibilityLabel={`Classic ticket stub${model.title ? `: ${model.title}` : ''}`}
      onLayout={handleLayout}
      style={[
        styles.wrapper,
        explicitWidth !== undefined ? { width: explicitWidth } : styles.fluidWidth,
      ]}
    >
      {/* Top serrated cardstock edge */}
      <Svg
        height={SERRATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
        width={ticketWidth}
      >
        <Path d={topEdgePath} fill={colors.ticketPaper} />
      </Svg>

      {/* Main Ticket Body */}
      <View style={[styles.paperBody, { paddingHorizontal: bodyPadding, paddingTop: bodyPadding - 2 }]}>
        <PaperGrainOverlay patternId={`${patternId}-body`} />

        <View style={styles.innerFrame}>
          {/* Top Archival Masthead */}
          <View style={styles.masthead}>
            <View style={styles.mastheadBrand}>
              <AppText color={colors.ticketInk} style={styles.brandMark}>
                EPHEMERA
              </AppText>
              {!isCompact ? (
                <AppText color={colors.ticketMuted} style={styles.subMark}>
                  A MOMENT WORTH KEEPING
                </AppText>
              ) : null}
            </View>

            <View style={styles.admitBadge}>
              <AppText color={colors.ticketInk} style={styles.admitText}>
                ADMIT ONE
              </AppText>
            </View>
          </View>

          <View style={styles.hairlineRule} />

          {/* Photograph Window */}
          <View style={styles.photoWell}>
            {model.imageUri ? (
              <Image
                accessibilityLabel={
                  model.title ? `Photograph for ${model.title}` : 'Ticket photograph'
                }
                resizeMode="cover"
                source={{ uri: model.imageUri }}
                style={styles.photo}
              />
            ) : (
              <View style={styles.emptyPhotoWell}>
                <View style={styles.emptyCornerMark} />
                <AppText color={colors.ticketMuted} style={styles.emptyPhotoLabel}>
                  PHOTOGRAPH PENDING
                </AppText>
              </View>
            )}
          </View>

          {/* Title & Optional Caption */}
          <View style={styles.editorialBlock}>
            <AppText
              color={model.title ? colors.ticketInk : colors.ticketMuted}
              numberOfLines={isCompact ? 2 : 3}
              style={[
                styles.titleText,
                !model.title ? styles.placeholderTitle : undefined,
                { fontSize: titleFontSize, lineHeight: titleLineHeight },
              ]}
            >
              {model.title || 'Untitled Moment'}
            </AppText>

            {model.caption && !isCompact ? (
              <AppText color={colors.ticketMuted} style={styles.captionText}>
                {model.caption}
              </AppText>
            ) : null}
          </View>

          {/* Archival Metadata Strip */}
          <View style={styles.metadataSection}>
            <View style={styles.metadataRow}>
              <View style={styles.metadataCell}>
                <AppText color={colors.ticketMuted} style={styles.metaLabel}>
                  DATE
                </AppText>
                <AppText color={colors.ticketInk} style={styles.metaValue}>
                  {model.formattedDate}
                </AppText>
              </View>

              <View style={styles.metadataDivider} />

              <View style={styles.metadataCell}>
                <AppText color={colors.ticketMuted} style={styles.metaLabel}>
                  TIME
                </AppText>
                <AppText color={colors.ticketInk} style={styles.metaValue}>
                  {model.formattedTime}
                </AppText>
              </View>
            </View>

            {model.locationName ? (
              <View style={styles.locationRow}>
                <AppText color={colors.ticketMuted} style={styles.metaLabel}>
                  LOCATION
                </AppText>
                <AppText
                  color={colors.ticketInk}
                  numberOfLines={2}
                  style={styles.metaValue}
                >
                  {model.locationName.toUpperCase()}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* Perforation Seam (structurally separate for future Tear-to-Seal) */}
      <View style={styles.perforationBand}>
        <Svg
          height={PERFORATION_HEIGHT}
          viewBox={`0 0 ${ticketWidth} ${PERFORATION_HEIGHT}`}
          width={ticketWidth}
        >
          <Path d={perforationPath} fill={colors.ticketPaper} />
          <Line
            stroke={TEAR_LINE_INK}
            strokeDasharray="4 4"
            strokeWidth={1}
            x1={isCompact ? 10 : 14}
            x2={ticketWidth - (isCompact ? 10 : 14)}
            y1={PERFORATION_HEIGHT / 2}
            y2={PERFORATION_HEIGHT / 2}
          />
          {perforationDots.map((cx) => (
            <Circle
              key={cx}
              cx={cx}
              cy={PERFORATION_HEIGHT / 2}
              fill="rgba(40, 37, 34, 0.16)"
              r={1.1}
            />
          ))}
        </Svg>
      </View>

      {/* Bottom Tear-Off Counterfoil */}
      <View
        style={[
          styles.counterfoil,
          { paddingHorizontal: bodyPadding, paddingBottom: bodyPadding - 2 },
        ]}
      >
        <PaperGrainOverlay patternId={`${patternId}-stub`} />

        <View style={styles.counterfoilInner}>
          <View style={styles.counterfoilCopy}>
            <AppText color={colors.ticketInk} style={styles.keepLabel}>
              KEEP THIS MOMENT
            </AppText>
            <AppText
              color={model.isSealed ? colors.accentPressed : colors.ticketMuted}
              style={styles.serialText}
            >
              {model.serialLabel}
            </AppText>
          </View>

          <View style={styles.stampMark}>
            <AppText color={colors.accent} style={styles.stampCode}>
              {model.isSealed ? 'SEALED' : 'DRAFT'}
            </AppText>
          </View>
        </View>
      </View>

      {/* Bottom serrated cardstock edge */}
      <Svg
        height={SERRATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
        width={ticketWidth}
      >
        <Path d={bottomEdgePath} fill={colors.ticketPaper} />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.32,
    shadowRadius: 18,
    elevation: 8,
  },
  fluidWidth: {
    width: '100%',
    maxWidth: 368,
  },
  edgeSvg: {
    display: 'flex',
  },
  paperBody: {
    position: 'relative',
    backgroundColor: colors.ticketPaper,
    paddingBottom: spacing.sm,
    overflow: 'hidden',
  },
  grainOverlay: {
    ...StyleSheet.absoluteFill,
  },
  innerFrame: {
    borderWidth: 1,
    borderColor: RULE_INK,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  masthead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  mastheadBrand: {
    flex: 1,
    gap: 2,
  },
  brandMark: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.8,
  },
  subMark: {
    fontFamily: fontFamilies.mono,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 1.1,
  },
  admitBadge: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: colors.ticketInk,
  },
  admitText: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 1.3,
  },
  hairlineRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: RULE_INK,
  },
  photoWell: {
    width: '100%',
    aspectRatio: 4 / 3,
    overflow: 'hidden',
    backgroundColor: '#E2D8C4',
    borderWidth: 1,
    borderColor: SUBTLE_INK,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  emptyPhotoWell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: RULE_INK,
    margin: spacing.xs,
  },
  emptyCornerMark: {
    width: 14,
    height: 14,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: RULE_INK,
  },
  emptyPhotoLabel: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.3,
  },
  editorialBlock: {
    gap: spacing.xs,
    paddingTop: spacing.xxs,
  },
  titleText: {
    fontFamily: fontFamilies.display,
    letterSpacing: -0.3,
  },
  placeholderTitle: {
    fontFamily: fontFamilies.displayItalic,
  },
  captionText: {
    fontFamily: fontFamilies.sans,
    fontSize: 13,
    lineHeight: 18,
    color: '#4F4A43',
  },
  metadataSection: {
    marginTop: spacing.xxs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: RULE_INK,
    paddingTop: spacing.xs,
    gap: spacing.xs,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  metadataCell: {
    flex: 1,
    gap: 2,
  },
  metadataDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: RULE_INK,
  },
  locationRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: SUBTLE_INK,
    paddingTop: spacing.xs,
    gap: 2,
  },
  metaLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 1.2,
  },
  metaValue: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.7,
  },
  perforationBand: {
    height: PERFORATION_HEIGHT,
  },
  counterfoil: {
    position: 'relative',
    backgroundColor: colors.ticketPaper,
    paddingTop: spacing.xs,
    overflow: 'hidden',
  },
  counterfoilInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: RULE_INK,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  counterfoilCopy: {
    flex: 1,
    gap: 2,
  },
  keepLabel: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.3,
  },
  serialText: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.1,
  },
  stampMark: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(215, 106, 82, 0.55)',
  },
  stampCode: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 1.2,
  },
});
