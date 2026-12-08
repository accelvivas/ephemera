import { memo, useCallback, useId, useMemo, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { PaperText as AppText } from '@/components/ticket/paper-text';
import {
  buildPerforationBandPath,
  buildSerratedEdgePath,
} from '@/components/ticket/ticket-paper-geometry';
import type {
  TicketRenderMode,
  TicketRenderModel,
} from '@/components/ticket/ticket-render-model';
import type { RenderTearParts } from '@/components/ticket/ticket-seal-parts';
import { fontFamilies, spacing } from '@/theme/tokens';

const BOARDING_PAPER = '#F0EBDD';
const BOARDING_PAPER_DEEP = '#E5DEC9';
const BOARDING_NAVY = '#263B46';
const BOARDING_MUTED = '#676D68';
const BOARDING_RULE = 'rgba(38, 59, 70, 0.22)';
const BOARDING_SUBTLE_RULE = 'rgba(38, 59, 70, 0.10)';
const BOARDING_STAMP = '#943F2C';

const SERRATION_HEIGHT = 6;
const PERFORATION_HEIGHT = 20;
const NOTCH_RADIUS = 7;

interface BoardingPassProps {
  readonly model: TicketRenderModel;
  readonly mode?: TicketRenderMode;
  readonly width?: number;
  readonly renderTearParts?: RenderTearParts;
  readonly onImageReady?: () => void;
}

const PaperGrain = memo(function PaperGrain({ patternId }: { readonly patternId: string }) {
  return (
    <View pointerEvents="none" style={styles.grainOverlay}>
      <Svg height="100%" width="100%">
        <Defs>
          <Pattern height="20" id={patternId} patternUnits="userSpaceOnUse" width="20">
            <Circle cx="4" cy="5" fill={BOARDING_NAVY} fillOpacity="0.028" r="0.6" />
            <Circle cx="15" cy="9" fill={BOARDING_NAVY} fillOpacity="0.022" r="0.55" />
            <Circle cx="9" cy="16" fill={BOARDING_NAVY} fillOpacity="0.028" r="0.6" />
          </Pattern>
        </Defs>
        <Rect fill={`url(#${patternId})`} height="100%" width="100%" />
      </Svg>
    </View>
  );
});

const ArchivalBarcode = memo(function ArchivalBarcode({
  seed,
  compact,
}: {
  readonly seed: string;
  readonly compact: boolean;
}) {
  const bars = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const widths: number[] = [];
    const count = compact ? 22 : 34;
    for (let i = 0; i < count; i += 1) {
      hash = Math.imul(hash ^ (i + 17), 16777619) >>> 0;
      widths.push((hash % 3) + 1);
    }
    return widths;
  }, [compact, seed]);

  const height = compact ? 18 : 24;
  let cursor = 0;
  const rects: { x: number; w: number }[] = [];
  for (let i = 0; i < bars.length; i += 1) {
    const w = bars[i] ?? 1;
    if (i % 2 === 0) {
      rects.push({ x: cursor, w });
    }
    cursor += w + 1.4;
  }
  const totalWidth = Math.max(40, Math.ceil(cursor));

  return (
    <Svg height={height} viewBox={`0 0 ${totalWidth} ${height}`} width={compact ? 84 : 132}>
      {rects.map((bar, index) => (
        <Rect
          key={index}
          fill={BOARDING_NAVY}
          fillOpacity={0.82}
          height={height}
          width={bar.w}
          x={bar.x}
          y={0}
        />
      ))}
    </Svg>
  );
});

export const BoardingPass = memo(function BoardingPass({
  model,
  mode = 'preview',
  width: explicitWidth,
  renderTearParts,
  onImageReady,
}: BoardingPassProps) {
  const rawId = useId();
  const patternId = useMemo(
    () => `boarding-grain-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [rawId]
  );
  const [measuredWidth, setMeasuredWidth] = useState<number>(explicitWidth ?? 336);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photoUri = model.imageUri;

  const ticketWidth = explicitWidth ?? measuredWidth;
  const isCompact = mode === 'thumbnail';
  const isExport = mode === 'export';

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (explicitWidth !== undefined) return;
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

  const titleFontSize = isCompact ? 16 : ticketWidth < 330 ? 24 : 28;
  const titleLineHeight = Math.round(titleFontSize * 1.3);
  const bodyPadding = isCompact ? spacing.xs + 2 : spacing.md;
  const barcodeSeed = `BP|${model.serialLabel}|${model.formattedDate}|${model.title}`;

  const perforationSeam = (
    <View style={styles.perforationBand}>
      <Svg
        height={PERFORATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${ticketWidth} ${PERFORATION_HEIGHT}`}
        width={ticketWidth}
      >
        <Path d={perforationPath} fill={BOARDING_PAPER} />
        <Line
          stroke={BOARDING_RULE}
          strokeDasharray="3 4"
          strokeWidth={1}
          x1={(isCompact ? 6 : NOTCH_RADIUS) + 6}
          x2={ticketWidth - (isCompact ? 6 : NOTCH_RADIUS) - 6}
          y1={PERFORATION_HEIGHT / 2}
          y2={PERFORATION_HEIGHT / 2}
        />
        {perforationDots.map((cx) => (
          <Circle
            key={cx}
            cx={cx}
            cy={PERFORATION_HEIGHT / 2}
            fill={BOARDING_NAVY}
            fillOpacity={0.28}
            r={0.8}
          />
        ))}
      </Svg>
    </View>
  );

  const counterfoil = (
    <View style={styles.counterfoilBlock}>
      <View style={[styles.counterfoilBody, { paddingHorizontal: bodyPadding }]}>
        <PaperGrain patternId={`${patternId}-cf`} />

        <View style={styles.counterfoilRow}>
          <View style={styles.counterfoilLeft}>
            <AppText color={BOARDING_MUTED} style={styles.counterfoilEyebrow}>
              BOARDING STUB
            </AppText>
            <AppText color={BOARDING_NAVY} style={styles.counterfoilSerial}>
              {model.serialLabel}
            </AppText>
          </View>

          {!isCompact ? (
            <View style={styles.barcodeWrap}>
              <ArchivalBarcode compact={false} seed={barcodeSeed} />
            </View>
          ) : null}

          <View
            style={[
              styles.statusStamp,
              model.isSealed ? styles.statusStampSealed : styles.statusStampDraft,
            ]}
          >
            <AppText
              color={model.isSealed ? BOARDING_STAMP : BOARDING_MUTED}
              style={styles.statusStampText}
            >
              {model.isSealed ? 'SEALED' : 'DRAFT'}
            </AppText>
          </View>
        </View>
      </View>

      <Svg
        height={SERRATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
        width={ticketWidth}
      >
        <Path d={bottomEdgePath} fill={BOARDING_PAPER} />
      </Svg>
    </View>
  );

  return (
    <View
      accessibilityLabel={`Boarding pass stub${model.title ? `: ${model.title}` : ''}`}
      onLayout={handleLayout}
      style={[
        styles.wrapper,
        isExport ? styles.exportWrapper : undefined,
        explicitWidth !== undefined ? { width: explicitWidth } : styles.fluidWrapper,
      ]}
    >
      {/* Top Serrated Ivory Edge */}
      <Svg
        height={SERRATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${ticketWidth} ${SERRATION_HEIGHT}`}
        width={ticketWidth}
      >
        <Path d={topEdgePath} fill={BOARDING_NAVY} />
      </Svg>

      {/* Aviation Navy Masthead Band */}
      <View
        style={[
          styles.navyBand,
          { paddingHorizontal: bodyPadding, paddingVertical: isCompact ? 6 : 9 },
        ]}
      >
        <AppText color={BOARDING_PAPER} style={isCompact ? styles.compactBrand : styles.brand}>
          ephemera
        </AppText>
        <AppText color="rgba(240, 235, 221, 0.78)" style={styles.bandLabel}>
          {isCompact ? 'PASS' : 'BOARDING PASS'}
        </AppText>
      </View>

      {/* Main Ivory Cardstock Body */}
      <View
        style={[
          styles.body,
          {
            paddingHorizontal: bodyPadding,
            paddingTop: isCompact ? spacing.xs : spacing.sm + 2,
            paddingBottom: isCompact ? spacing.xs : spacing.sm,
          },
        ]}
      >
        <PaperGrain patternId={patternId} />

        {/* Destination-Style Heading */}
        <View style={styles.destinationBlock}>
          {!isCompact ? (
            <View style={styles.destinationTopRow}>
              <AppText color={BOARDING_MUTED} style={styles.fieldEyebrow}>
                JOURNEY · ARCHIVE RECORD
              </AppText>
              <AppText color={BOARDING_NAVY} style={styles.serialTiny}>
                {model.serialLabel}
              </AppText>
            </View>
          ) : null}

          <AppText
            color={model.title ? BOARDING_NAVY : BOARDING_MUTED}
            numberOfLines={isCompact ? 2 : 3}
            style={[
              styles.destinationTitle,
              { fontSize: titleFontSize, lineHeight: titleLineHeight },
            ]}
          >
            {model.title || 'Untitled Journey'}
          </AppText>
        </View>

        {/* Photograph Window */}
        <View style={styles.photoFrame}>
          <View style={styles.photoWell}>
            {photoUri && photoUri !== failedPhoto ? (
              <Image
                accessibilityLabel={
                  model.title ? `Photograph for ${model.title}` : 'Boarding pass photograph'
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
                <Svg height={18} viewBox="0 0 18 18" width={18}>
                  <Line stroke={BOARDING_RULE} strokeWidth={1} x1="9" x2="9" y1="2" y2="16" />
                  <Line stroke={BOARDING_RULE} strokeWidth={1} x1="2" x2="16" y1="9" y2="9" />
                </Svg>
                <AppText color={BOARDING_MUTED} style={styles.emptyPhotoLabel}>
                  {model.isSealed ? 'PHOTO UNAVAILABLE' : 'PHOTOGRAPH PENDING'}
                </AppText>
              </View>
            )}
          </View>
        </View>

        {/* Optional Caption */}
        {model.caption && !isCompact ? (
          <AppText color={BOARDING_MUTED} style={styles.captionText}>
            {model.caption}
          </AppText>
        ) : null}

        {/* Structured Aviation Metadata Ledger */}
        <View style={styles.ledgerBox}>
          <View style={styles.ledgerCell}>
            <AppText color={BOARDING_MUTED} style={styles.fieldEyebrow}>
              DATE
            </AppText>
            <AppText color={BOARDING_NAVY} numberOfLines={1} style={styles.ledgerValue}>
              {model.formattedDate}
            </AppText>
          </View>

          {!isCompact ? (
            <>
              <View style={styles.ledgerDivider} />
              <View style={styles.ledgerCell}>
                <AppText color={BOARDING_MUTED} style={styles.fieldEyebrow}>
                  TIME
                </AppText>
                <AppText color={BOARDING_NAVY} numberOfLines={1} style={styles.ledgerValue}>
                  {model.formattedTime}
                </AppText>
              </View>
            </>
          ) : null}

          {model.locationName && !isCompact ? (
            <>
              <View style={styles.ledgerDivider} />
              <View style={[styles.ledgerCell, styles.ledgerCellWide]}>
                <AppText color={BOARDING_MUTED} style={styles.fieldEyebrow}>
                  PLACE
                </AppText>
                <AppText color={BOARDING_NAVY} numberOfLines={1} style={styles.ledgerValue}>
                  {model.locationName}
                </AppText>
              </View>
            </>
          ) : null}
        </View>
      </View>

      {/* Perforation + Detachable Counterfoil */}
      {renderTearParts ? (
        renderTearParts(perforationSeam, counterfoil)
      ) : (
        <>
          {perforationSeam}
          {counterfoil}
        </>
      )}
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
  fluidWrapper: {
    width: '100%',
  },
  exportWrapper: {
    shadowOpacity: 0,
    elevation: 0,
  },
  edgeSvg: {
    display: 'flex',
  },
  grainOverlay: {
    ...StyleSheet.absoluteFill,
  },
  navyBand: {
    backgroundColor: BOARDING_NAVY,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  brand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 2.0,
  },
  compactBrand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 1.5,
  },
  bandLabel: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 1.5,
  },
  body: {
    position: 'relative',
    backgroundColor: BOARDING_PAPER,
    gap: spacing.xs + 2,
    overflow: 'hidden',
  },
  destinationBlock: {
    gap: 2,
  },
  destinationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  fieldEyebrow: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.2,
  },
  serialTiny: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 8,
    lineHeight: 11,
    letterSpacing: 0.9,
  },
  destinationTitle: {
    fontFamily: fontFamilies.display,
    letterSpacing: -0.3,
  },
  photoFrame: {
    borderWidth: 1,
    borderColor: BOARDING_RULE,
    padding: 3,
    backgroundColor: BOARDING_PAPER_DEEP,
  },
  photoWell: {
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: BOARDING_PAPER_DEEP,
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  emptyPhotoWell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyPhotoLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 1.2,
  },
  captionText: {
    fontFamily: fontFamilies.sans,
    fontSize: 11.5,
    lineHeight: 17,
  },
  ledgerBox: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: BOARDING_RULE,
    paddingVertical: 6,
    gap: spacing.xs,
  },
  ledgerCell: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  ledgerCellWide: {
    flex: 1.35,
  },
  ledgerDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: BOARDING_SUBTLE_RULE,
  },
  ledgerValue: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 0.4,
  },
  perforationBand: {
    height: PERFORATION_HEIGHT,
  },
  counterfoilBlock: {
    width: '100%',
  },
  counterfoilBody: {
    position: 'relative',
    backgroundColor: BOARDING_PAPER,
    paddingVertical: spacing.xs + 2,
    overflow: 'hidden',
  },
  counterfoilRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  counterfoilLeft: {
    gap: 2,
    flexShrink: 1,
  },
  counterfoilEyebrow: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 10,
    letterSpacing: 1.2,
  },
  counterfoilSerial: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 0.9,
  },
  barcodeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusStamp: {
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  statusStampSealed: {
    borderColor: 'rgba(148, 63, 44, 0.55)',
  },
  statusStampDraft: {
    borderColor: BOARDING_RULE,
  },
  statusStampText: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8,
    lineHeight: 11,
    letterSpacing: 1.2,
  },
});
