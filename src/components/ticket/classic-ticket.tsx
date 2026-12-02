import { memo, useCallback, useId, useMemo, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import {
  buildPerforationBandPath,
  buildSerratedEdgePath,
} from '@/components/ticket/ticket-paper-geometry';
import type { TicketRenderMode, TicketRenderModel } from '@/components/ticket/ticket-render-model';
import {
  TicketSealStamp,
  TicketTearParts,
  type RenderTearParts,
} from '@/components/ticket/ticket-seal-parts';
import { PaperText as AppText } from '@/components/ticket/paper-text';
import { colors, fontFamilies, spacing } from '@/theme/tokens';

interface ClassicTicketProps {
  readonly model: TicketRenderModel;
  readonly mode?: TicketRenderMode;
  readonly width?: number;
  readonly renderTearParts?: RenderTearParts;
  readonly onImageReady?: () => void;
}

const SERRATION_HEIGHT = 7;
const PERFORATION_HEIGHT = 22;
const NOTCH_RADIUS = 9;
const TEAR_LINE_INK = 'rgba(38, 35, 31, 0.42)';

function buildMicroBars(seedText: string, barCount: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < barCount; i += 1) {
    hash ^= i * 2654435761;
    hash = Math.imul(hash, 16777619);
    const weight = (Math.abs(hash) % 3) + 1;
    bars.push(weight);
  }
  return bars;
}

const PaperGrainOverlay = memo(function PaperGrainOverlay({ patternId }: { patternId: string }) {
  return (
    <View pointerEvents="none" style={styles.grainOverlay}>
      <Svg height="100%" width="100%">
        <Defs>
          <Pattern height="24" id={patternId} patternUnits="userSpaceOnUse" width="24">
            <Circle cx="3" cy="5" fill={colors.ticketInk} fillOpacity="0.032" r="0.65" />
            <Circle cx="15" cy="3" fill={colors.ticketInk} fillOpacity="0.022" r="0.55" />
            <Circle cx="9" cy="14" fill={colors.ticketInk} fillOpacity="0.028" r="0.75" />
            <Circle cx="21" cy="18" fill={colors.ticketInk} fillOpacity="0.026" r="0.55" />
            <Circle cx="5" cy="21" fill={colors.ticketInk} fillOpacity="0.02" r="0.5" />
            <Circle cx="18" cy="10" fill="#FFFFFF" fillOpacity="0.16" r="0.55" />
          </Pattern>
        </Defs>
        <Rect fill={`url(#${patternId})`} height="100%" width="100%" />
      </Svg>
    </View>
  );
});

function buildMicroBarcodeLayout(seedText: string, barCount: number): {
  readonly bars: readonly { readonly x: number; readonly width: number }[];
  readonly totalWidth: number;
} {
  const weights = buildMicroBars(seedText, barCount);
  const bars: { readonly x: number; readonly width: number }[] = [];
  let cursor = 0;
  for (const weight of weights) {
    const width = weight === 3 ? 2.1 : weight === 2 ? 1.35 : 0.8;
    bars.push({ x: cursor, width });
    cursor += width + 1.5;
  }
  const last = bars[bars.length - 1];
  return {
    bars,
    totalWidth: last ? last.x + last.width : 36,
  };
}

const MicroBarcode = memo(function MicroBarcode({ seed }: { readonly seed: string }) {
  const { bars, totalWidth } = useMemo(() => buildMicroBarcodeLayout(seed, 14), [seed]);

  return (
    <Svg height={20} viewBox={`0 0 ${totalWidth} 20`} width={totalWidth}>
      {bars.map((bar, index) => (
        <Rect
          key={index}
          fill={colors.ticketInk}
          fillOpacity={0.72}
          height={20}
          width={bar.width}
          x={bar.x}
          y={0}
        />
      ))}
    </Svg>
  );
});

export const ClassicTicket = memo(function ClassicTicket({
  model,
  mode = 'preview',
  width: explicitWidth,
  renderTearParts,
  onImageReady,
}: ClassicTicketProps) {
  const rawId = useId();
  const patternId = useMemo(() => `paper-grain-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId]);
  const [measuredWidth, setMeasuredWidth] = useState<number>(explicitWidth ?? 320);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photoUri = model.imageUri;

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

  const titleFontSize = isCompact ? 17 : ticketWidth < 330 ? 25 : 29;
  const titleLineHeight = Math.round(titleFontSize * 1.13);
  const bodyPadding = isCompact ? spacing.xs + 2 : spacing.md;
  const barcodeSeed = `${model.serialLabel}|${model.formattedDate}|${model.title}`;

  return (
    <View
      accessibilityLabel={`Classic ticket stub${model.title ? `: ${model.title}` : ''}`}
      onLayout={handleLayout}
      style={[
        styles.wrapper,
        mode === 'export' ? styles.exportWrapper : undefined,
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
      <View
        style={[
          styles.paperBody,
          { paddingHorizontal: bodyPadding, paddingTop: isCompact ? spacing.xs : spacing.sm },
        ]}
      >
        {!isCompact ? <PaperGrainOverlay patternId={`${patternId}-body`} /> : null}

        <View style={isCompact ? styles.compactOuterFrame : styles.outerFrame}>
          <View style={isCompact ? styles.compactInnerFrame : styles.innerFrame}>
            {!isCompact ? (
              <>
                <View style={[styles.frameTick, styles.tickTL]} />
                <View style={[styles.frameTick, styles.tickTR]} />
                <View style={[styles.frameTick, styles.tickBL]} />
                <View style={[styles.frameTick, styles.tickBR]} />
              </>
            ) : null}

            {/* Top Archival Masthead */}
            <View style={styles.masthead}>
              <View style={styles.mastheadBrand}>
                <AppText
                  color={colors.ticketInk}
                  style={isCompact ? styles.compactBrandMark : styles.brandMark}
                >
                  ephemera
                </AppText>
                {!isCompact ? (
                  <AppText color={colors.ticketMuted} style={styles.subMark}>
                    PRIVATE EDITION · ARCHIVE
                  </AppText>
                ) : null}
              </View>

              {!isCompact ? (
                <View style={styles.admitOuter}>
                  <View style={styles.admitInner}>
                    <AppText color={colors.ticketInk} style={styles.admitText}>
                      ADMIT ONE
                    </AppText>
                  </View>
                </View>
              ) : null}
            </View>

            <View style={styles.doubleRule}>
              <View style={styles.hairlineRule} />
              {!isCompact ? <View style={styles.subtleRule} /> : null}
            </View>

            {/* Mounted Photograph Window */}
            <View style={[styles.photoMat, isCompact ? styles.compactPhotoMat : undefined]}>
              <View style={styles.photoWell}>
                {photoUri && photoUri !== failedPhoto ? (
                  <Image
                    accessibilityLabel={
                      model.title ? `Photograph for ${model.title}` : 'Ticket photograph'
                    }
                    onError={() => {
                      setFailedPhoto(photoUri);
                      onImageReady?.();
                    }}
                    onLoad={() => onImageReady?.()}
                    resizeMethod={isCompact ? 'resize' : undefined}
                    resizeMode="cover"
                    source={{ uri: photoUri }}
                    style={styles.photo}
                  />
                ) : (
                  <View style={styles.emptyPhotoWell}>
                    <Svg height={20} style={styles.crosshair} viewBox="0 0 20 20" width={20}>
                      <Line stroke={colors.ticketRule} strokeWidth={1} x1="10" x2="10" y1="2" y2="18" />
                      <Line stroke={colors.ticketRule} strokeWidth={1} x1="2" x2="18" y1="10" y2="10" />
                    </Svg>
                    <AppText color={colors.ticketMuted} style={styles.emptyPhotoLabel}>
                      {model.isSealed ? 'PHOTO UNAVAILABLE' : 'PHOTOGRAPH PENDING'}
                    </AppText>
                  </View>
                )}
              </View>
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

            {/* Archival Metadata Ledger */}
            <View style={styles.metadataSection}>
              <View style={styles.metadataRow}>
                <View style={styles.metadataCell}>
                  <AppText color={colors.ticketMuted} style={styles.metaLabel}>
                    DATE
                  </AppText>
                  <AppText
                    color={colors.ticketInk}
                    style={isCompact ? styles.compactMetaValue : styles.metaValue}
                  >
                    {model.formattedDate}
                  </AppText>
                </View>

                {!isCompact ? <View style={styles.metadataDivider} /> : null}

                {!isCompact ? (
                  <View style={styles.metadataCell}>
                    <AppText color={colors.ticketMuted} style={styles.metaLabel}>
                      TIME
                    </AppText>
                    <AppText color={colors.ticketInk} style={styles.metaValue}>
                      {model.formattedTime}
                    </AppText>
                  </View>
                ) : null}
              </View>

              {model.locationName && !isCompact ? (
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

            {model.isSealed ? (
              <View style={styles.sealedFooterRow}>
                <TicketSealStamp
                  animate={Boolean(renderTearParts)}
                  compact={isCompact && ticketWidth < 220}
                  model={model}
                />
                {!isCompact ? (
                  <View style={styles.sealedColophon}>
                    <MicroBarcode seed={barcodeSeed} />
                    <AppText color={colors.ticketMuted} style={styles.colophonLabel}>
                      PRIVATE RECORD
                    </AppText>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <TicketTearParts
        render={renderTearParts}
        sealed={model.isSealed}
        seam={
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
                  fill="rgba(38, 35, 31, 0.16)"
                  r={1.1}
                />
              ))}
            </Svg>
          </View>
        }
      >
        {/* Bottom Tear-Off Counterfoil */}
        <View
          style={[
            styles.counterfoil,
            { paddingHorizontal: bodyPadding, paddingBottom: isCompact ? spacing.xs : spacing.sm },
          ]}
        >
          {!isCompact ? <PaperGrainOverlay patternId={`${patternId}-stub`} /> : null}

          <View style={styles.counterfoilInner}>
            <View style={styles.counterfoilCopy}>
              <AppText color={colors.ticketInk} style={styles.keepLabel}>
                KEEP THIS STUB
              </AppText>
              <AppText
                color={model.isSealed ? colors.sealStamp : colors.ticketMuted}
                style={styles.serialText}
              >
                {model.serialLabel}
              </AppText>
            </View>

            {!isCompact ? <MicroBarcode seed={barcodeSeed} /> : null}

            <View style={styles.stampMark}>
              <AppText color={colors.sealStamp} style={styles.stampCode}>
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
      </TicketTearParts>

      {model.isSealed && !renderTearParts ? (
        <Svg
          height={SERRATION_HEIGHT}
          style={styles.edgeSvg}
          viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
          width={ticketWidth}
        >
          <Path d={bottomEdgePath} fill={colors.ticketPaper} />
        </Svg>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.36,
    shadowRadius: 20,
    elevation: 9,
  },
  exportWrapper: {
    shadowOpacity: 0,
    elevation: 0,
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
  outerFrame: {
    borderWidth: 1,
    borderColor: colors.ticketRule,
    padding: 3,
  },
  compactOuterFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.ticketRule,
  },
  innerFrame: {
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.ticketRule,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  compactInnerFrame: {
    padding: spacing.xs,
    gap: spacing.xs,
  },
  frameTick: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderColor: colors.ticketInk,
    opacity: 0.4,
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
    letterSpacing: 2.2,
  },
  compactBrandMark: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8.5,
    lineHeight: 11,
    letterSpacing: 1.5,
  },
  subMark: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.3,
  },
  admitOuter: {
    borderWidth: 1,
    borderColor: colors.ticketInk,
    padding: 1.5,
  },
  admitInner: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.ticketRule,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  admitText: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8.5,
    lineHeight: 11,
    letterSpacing: 1.4,
  },
  doubleRule: {
    gap: 2,
  },
  hairlineRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.ticketRule,
  },
  subtleRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.ticketSubtleRule,
  },
  photoMat: {
    padding: 4,
    backgroundColor: colors.ticketPaperDeep,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.ticketSubtleRule,
  },
  compactPhotoMat: {
    padding: 2.5,
  },
  photoWell: {
    width: '100%',
    aspectRatio: 4 / 3,
    overflow: 'hidden',
    backgroundColor: colors.ticketPaperDeep,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  emptyPhotoWell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderColor: colors.ticketRule,
    margin: spacing.xxs,
  },
  crosshair: {
    opacity: 0.75,
  },
  emptyPhotoLabel: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 1.4,
  },
  editorialBlock: {
    gap: spacing.xs,
    paddingTop: 2,
  },
  titleText: {
    fontFamily: fontFamilies.display,
    letterSpacing: -0.4,
  },
  placeholderTitle: {
    fontFamily: fontFamilies.displayItalic,
  },
  captionText: {
    fontFamily: fontFamilies.sans,
    fontSize: 13,
    lineHeight: 18.5,
    color: '#49443D',
  },
  metadataSection: {
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.ticketRule,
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
    backgroundColor: colors.ticketRule,
  },
  locationRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.ticketSubtleRule,
    paddingTop: spacing.xs,
    gap: 2,
  },
  metaLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 11,
    letterSpacing: 1.3,
  },
  metaValue: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 10.5,
    lineHeight: 15,
    letterSpacing: 0.65,
  },
  compactMetaValue: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 0.5,
  },
  sealedFooterRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.xxs,
  },
  sealedColophon: {
    alignItems: 'flex-end',
    gap: 3,
  },
  colophonLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 7,
    lineHeight: 10,
    letterSpacing: 1.2,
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
    borderColor: colors.ticketRule,
    backgroundColor: 'rgba(228, 217, 196, 0.35)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  counterfoilCopy: {
    flex: 1,
    gap: 2,
  },
  keepLabel: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 1.4,
  },
  serialText: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1.1,
  },
  stampMark: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(148, 63, 44, 0.5)',
  },
  stampCode: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8.5,
    lineHeight: 11,
    letterSpacing: 1.3,
  },
});
