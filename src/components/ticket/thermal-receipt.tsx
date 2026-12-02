import { memo, useCallback, useId, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Pattern, Rect } from 'react-native-svg';
import { FilterImage } from 'react-native-svg/filter-image';

import {
  buildPerforationBandPath,
  buildSerratedEdgePath,
} from '@/components/ticket/ticket-paper-geometry';
import type {
  TicketRenderMode,
  TicketRenderModel,
} from '@/components/ticket/ticket-render-model';
import {
  TicketSealStamp,
  TicketTearParts,
  type RenderTearParts,
} from '@/components/ticket/ticket-seal-parts';
import { PaperText as AppText } from '@/components/ticket/paper-text';
import { colors, fontFamilies, spacing } from '@/theme/tokens';

interface ThermalReceiptProps {
  readonly model: TicketRenderModel;
  readonly mode?: TicketRenderMode;
  readonly width?: number;
  readonly renderTearParts?: RenderTearParts;
  readonly onImageReady?: () => void;
}

const THERMAL_FILTERS = [
  { name: 'feColorMatrix' as const, type: 'saturate' as const, values: 0 },
  {
    name: 'feColorMatrix' as const,
    type: 'matrix' as const,
    values: [
      1.22, 0, 0, 0, -0.1,
      0, 1.22, 0, 0, -0.1,
      0, 0, 1.22, 0, -0.1,
      0, 0, 0, 1, 0,
    ],
  },
];

const SERRATION_HEIGHT = 5;
const PERFORATION_HEIGHT = 20;
const RECEIPT_INK = colors.thermalInk;
const RECEIPT_MUTED_INK = colors.thermalMuted;
const RECEIPT_PAPER = colors.thermalPaper;
const RECEIPT_SECONDARY_PAPER = colors.thermalSecondaryPaper;
const RULE_INK = colors.thermalRule;

function buildReceiptBarcode(seedText: string, barCount: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < barCount; i += 1) {
    hash ^= (i + 7) * 2654435761;
    hash = Math.imul(hash, 16777619);
    bars.push((Math.abs(hash) % 3) + 1);
  }
  return bars;
}

const ReceiptGrain = memo(function ReceiptGrain({ patternId }: { patternId: string }) {
  return (
    <View pointerEvents="none" style={styles.grainOverlay}>
      <Svg height="100%" width="100%">
        <Pattern height="18" id={patternId} patternUnits="userSpaceOnUse" width="18">
          <Circle cx="3" cy="4" fill={RECEIPT_INK} fillOpacity="0.024" r="0.45" />
          <Circle cx="13" cy="7" fill={RECEIPT_INK} fillOpacity="0.018" r="0.55" />
          <Circle cx="7" cy="15" fill={RECEIPT_INK} fillOpacity="0.02" r="0.4" />
        </Pattern>
        <Rect fill={`url(#${patternId})`} height="100%" width="100%" />
      </Svg>
    </View>
  );
});

function ReceiptDivider({ double = false }: { readonly double?: boolean }) {
  return (
    <View style={double ? styles.doubleDivider : undefined}>
      <Svg height={1} width="100%">
        <Line
          stroke={RULE_INK}
          strokeDasharray={double ? undefined : '4 3'}
          strokeWidth="1"
          x1="0"
          x2="100%"
          y1="0.5"
          y2="0.5"
        />
      </Svg>
      {double ? (
        <Svg height={1} width="100%">
          <Line stroke={RULE_INK} strokeWidth="0.75" x1="0" x2="100%" y1="0.5" y2="0.5" />
        </Svg>
      ) : null}
    </View>
  );
}

function LedgerRow({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  return (
    <View style={styles.metadataRow}>
      <AppText color={RECEIPT_MUTED_INK} style={styles.metaLabel}>
        {label}
      </AppText>
      <View style={styles.dotLeader}>
        <Svg height={1} width="100%">
          <Line
            stroke="rgba(34, 33, 29, 0.24)"
            strokeDasharray="1.5 2.5"
            strokeWidth="1"
            x1="0"
            x2="100%"
            y1="0.5"
            y2="0.5"
          />
        </Svg>
      </View>
      <AppText color={RECEIPT_INK} numberOfLines={2} style={styles.metaValue}>
        {value}
      </AppText>
    </View>
  );
}

function buildBarcodeLayout(seedText: string, barCount: number): {
  readonly bars: readonly { readonly x: number; readonly width: number }[];
  readonly totalWidth: number;
} {
  const weights = buildReceiptBarcode(seedText, barCount);
  const bars: { readonly x: number; readonly width: number }[] = [];
  let cursor = 0;
  for (const weight of weights) {
    const width = weight === 3 ? 2.4 : weight === 2 ? 1.5 : 0.85;
    bars.push({ x: cursor, width });
    cursor += width + 1.45;
  }
  const last = bars[bars.length - 1];
  return {
    bars,
    totalWidth: last ? last.x + last.width : 120,
  };
}

const ArchivalBarcode = memo(function ArchivalBarcode({ seed }: { readonly seed: string }) {
  const { bars, totalWidth } = useMemo(() => buildBarcodeLayout(seed, 34), [seed]);

  return (
    <Svg height={20} viewBox={`0 0 ${totalWidth} 20`} width={Math.min(totalWidth, 168)}>
      {bars.map((bar, index) => (
        <Rect
          key={index}
          fill={RECEIPT_INK}
          fillOpacity={0.82}
          height={20}
          width={bar.width}
          x={bar.x}
          y={0}
        />
      ))}
    </Svg>
  );
});

export const ThermalReceipt = memo(function ThermalReceipt({
  model,
  mode = 'preview',
  width,
  renderTearParts,
  onImageReady,
}: ThermalReceiptProps) {
  const rawId = useId();
  const patternId = useMemo(
    () => `thermal-grain-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [rawId]
  );
  const isCompact = mode === 'thumbnail';
  const [loadedPhoto, setLoadedPhoto] = useState<string | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(width ?? 280);
  const receiptWidth = width ?? measuredWidth;
  const photoUri = model.imageUri;

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (width !== undefined) return;
      const nextWidth = Math.round(event.nativeEvent.layout.width);
      if (nextWidth > 0 && nextWidth !== measuredWidth) {
        setMeasuredWidth(nextWidth);
      }
    },
    [measuredWidth, width]
  );

  const topCutPath = useMemo(
    () => buildSerratedEdgePath(receiptWidth, SERRATION_HEIGHT, 'top', isCompact ? 7 : 8),
    [isCompact, receiptWidth]
  );

  const bottomCutPath = useMemo(
    () => buildSerratedEdgePath(receiptWidth, SERRATION_HEIGHT, 'bottom', isCompact ? 7 : 8),
    [isCompact, receiptWidth]
  );

  const perforationPath = useMemo(
    () => buildPerforationBandPath(receiptWidth, PERFORATION_HEIGHT, isCompact ? 4 : 5),
    [isCompact, receiptWidth]
  );

  const barcodeSeed = `${model.serialLabel}|${model.formattedDate}|${model.formattedTime}`;

  return (
    <View
      accessibilityLabel={`Thermal receipt${model.title ? `: ${model.title}` : ''}`}
      onLayout={handleLayout}
      style={[
        styles.wrapper,
        mode === 'export' ? styles.exportWrapper : undefined,
        width !== undefined ? { width } : styles.fluidWidth,
      ]}
    >
      {/* Top serrated thermal cut edge */}
      <Svg
        height={SERRATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${receiptWidth} ${SERRATION_HEIGHT}`}
        width={receiptWidth}
      >
        <Path d={topCutPath} fill={RECEIPT_PAPER} />
      </Svg>

      <View style={[styles.paperBody, isCompact ? styles.compactPaperBody : undefined]}>
        {!isCompact ? <ReceiptGrain patternId={`${patternId}-body`} /> : null}

        <View style={styles.header}>
          <AppText
            color={RECEIPT_INK}
            style={isCompact ? styles.compactBrand : styles.brand}
          >
            {isCompact ? 'ephemera' : 'e p h e m e r a'}
          </AppText>
          <AppText color={RECEIPT_INK} style={styles.recordLabel}>
            MEMORY SLIP
          </AppText>
          {!isCompact ? (
            <AppText color={RECEIPT_MUTED_INK} style={styles.archiveLabel}>
              OFFLINE ARCHIVE · PRIVATE
            </AppText>
          ) : null}
        </View>

        <ReceiptDivider double={!isCompact} />

        {!isCompact ? (
          <View style={styles.metadataBlock}>
            <LedgerRow label="DATE" value={model.formattedDate} />
            <LedgerRow label="TIME" value={model.formattedTime} />
            {model.locationName ? (
              <LedgerRow label="PLACE" value={model.locationName.toUpperCase()} />
            ) : null}
            <LedgerRow label="RECORD" value={model.serialLabel} />
          </View>
        ) : null}

        {!isCompact ? <ReceiptDivider /> : null}

        <View style={styles.photoSection}>
          <View
            accessibilityLabel={
              model.isSealed && !photoUri
                ? model.imageLoading
                  ? 'Preparing photo'
                  : 'Photo unavailable'
                : model.title
                  ? `Photograph for ${model.title}`
                  : 'Receipt photograph'
            }
            accessible
            style={[styles.photoWell, isCompact ? styles.compactPhotoWell : undefined]}
          >
            {model.isSealed && !(photoUri && loadedPhoto === photoUri) ? (
              <View style={styles.photoFallback}>
                <AppText color={RECEIPT_MUTED_INK} style={styles.emptyPhotoLabel}>
                  {model.imageLoading ? 'PREPARING PHOTO' : 'PHOTO UNAVAILABLE'}
                </AppText>
              </View>
            ) : null}
            {photoUri ? (
              <>
                <FilterImage
                  filters={THERMAL_FILTERS}
                  onError={() => onImageReady?.()}
                  onLoad={() => {
                    setLoadedPhoto(photoUri);
                    onImageReady?.();
                  }}
                  resizeMode="cover"
                  source={{ uri: photoUri }}
                  style={styles.photo}
                />
                {!isCompact ? (
                  <View pointerEvents="none" style={styles.printLines}>
                    <Svg height="100%" width="100%">
                      <Pattern
                        height="3.5"
                        id={`${patternId}-lines`}
                        patternUnits="userSpaceOnUse"
                        width="4"
                      >
                        <Line
                          stroke={RECEIPT_INK}
                          strokeOpacity="0.06"
                          strokeWidth="0.65"
                          x1="0"
                          x2="4"
                          y1="1"
                          y2="1"
                        />
                      </Pattern>
                      <Rect fill={`url(#${patternId}-lines)`} height="100%" width="100%" />
                    </Svg>
                  </View>
                ) : null}
              </>
            ) : !model.isSealed ? (
              <View style={styles.emptyPhoto}>
                <AppText color={RECEIPT_MUTED_INK} style={styles.emptyPhotoLabel}>
                  [ PHOTOGRAPH PENDING ]
                </AppText>
              </View>
            ) : null}
          </View>
          {!isCompact ? (
            <View style={styles.photoSpecRow}>
              <AppText color={RECEIPT_MUTED_INK} style={styles.photoSpecText}>
                THERMAL MONO
              </AppText>
              <AppText color={RECEIPT_MUTED_INK} style={styles.photoSpecText}>
                4:3 FRAME
              </AppText>
            </View>
          ) : null}
        </View>

        <ReceiptDivider />

        <View style={styles.editorialBlock}>
          <AppText
            color={model.title ? RECEIPT_INK : RECEIPT_MUTED_INK}
            numberOfLines={isCompact ? 2 : undefined}
            style={[styles.title, isCompact ? styles.compactTitle : undefined]}
          >
            {(model.title || 'Untitled Moment').toUpperCase()}
          </AppText>
          {isCompact ? (
            <AppText color={RECEIPT_MUTED_INK} style={styles.compactDate}>
              {model.formattedDate}
            </AppText>
          ) : null}
          {model.caption && !isCompact ? (
            <AppText color={RECEIPT_MUTED_INK} style={styles.caption}>
              {model.caption}
            </AppText>
          ) : null}
        </View>

        {!isCompact ? (
          <>
            <ReceiptDivider />
            <View style={styles.footerCopy}>
              <ArchivalBarcode seed={barcodeSeed} />
              <AppText color={RECEIPT_INK} style={styles.footerPrimary}>
                ONE MOMENT / ONE RECORD
              </AppText>
              <AppText color={RECEIPT_MUTED_INK} style={styles.footerSecondary}>
                THANK YOU FOR BEING HERE
              </AppText>
            </View>
          </>
        ) : null}

        <TicketSealStamp
          animate={Boolean(renderTearParts)}
          compact={isCompact && (width ?? 0) < 220}
          model={model}
        />
      </View>

      <TicketTearParts
        render={renderTearParts}
        sealed={model.isSealed}
        seam={
          <View style={styles.perforation}>
            <Svg
              height={PERFORATION_HEIGHT}
              viewBox={`0 0 ${receiptWidth} ${PERFORATION_HEIGHT}`}
              width={receiptWidth}
            >
              <Path d={perforationPath} fill={RECEIPT_SECONDARY_PAPER} />
              <Line
                stroke={RULE_INK}
                strokeDasharray="4 3.5"
                strokeWidth="1"
                x1={isCompact ? 8 : 10}
                x2={receiptWidth - (isCompact ? 8 : 10)}
                y1={PERFORATION_HEIGHT / 2}
                y2={PERFORATION_HEIGHT / 2}
              />
            </Svg>
          </View>
        }
      >
        <View style={[styles.detachableStrip, isCompact ? styles.compactStrip : undefined]}>
          {!isCompact ? <ReceiptGrain patternId={`${patternId}-strip`} /> : null}
          <View style={styles.stripCopy}>
            <AppText color={RECEIPT_INK} style={styles.stripLabel}>
              {model.serialLabel}
            </AppText>
            {!isCompact ? (
              <AppText color={RECEIPT_MUTED_INK} style={styles.stripMeta}>
                DETACH / MEMORY COPY
              </AppText>
            ) : null}
          </View>
          <AppText
            color={model.isSealed ? colors.sealStamp : RECEIPT_MUTED_INK}
            style={styles.draftMark}
          >
            {model.isSealed ? 'SEALED' : 'DRAFT'}
          </AppText>
        </View>

        <Svg
          height={SERRATION_HEIGHT}
          style={styles.edgeSvg}
          viewBox={`0 0 ${receiptWidth} ${SERRATION_HEIGHT}`}
          width={receiptWidth}
        >
          <Path d={bottomCutPath} fill={RECEIPT_SECONDARY_PAPER} />
        </Svg>
      </TicketTearParts>

      {model.isSealed && !renderTearParts ? (
        <Svg
          height={SERRATION_HEIGHT}
          style={styles.edgeSvg}
          viewBox={`0 0 ${receiptWidth} ${SERRATION_HEIGHT}`}
          width={receiptWidth}
        >
          <Path d={bottomCutPath} fill={RECEIPT_PAPER} />
        </Svg>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 11 },
    shadowOpacity: 0.34,
    shadowRadius: 18,
    elevation: 8,
  },
  exportWrapper: {
    shadowOpacity: 0,
    elevation: 0,
  },
  edgeSvg: {
    display: 'flex',
  },
  fluidWidth: {
    width: '84%',
    maxWidth: 292,
    minWidth: 236,
  },
  paperBody: {
    position: 'relative',
    overflow: 'hidden',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: RECEIPT_PAPER,
  },
  compactPaperBody: {
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  grainOverlay: {
    ...StyleSheet.absoluteFill,
  },
  doubleDivider: {
    gap: 2,
  },
  header: {
    alignItems: 'center',
    gap: 1.5,
  },
  brand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 15.5,
    lineHeight: 20,
    letterSpacing: 2.2,
  },
  compactBrand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1.8,
  },
  recordLabel: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 1.8,
  },
  archiveLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 7,
    lineHeight: 10,
    letterSpacing: 1.3,
  },
  metadataBlock: {
    gap: 4,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 0.9,
  },
  dotLeader: {
    flex: 1,
    minWidth: 12,
    justifyContent: 'center',
  },
  metaValue: {
    maxWidth: '68%',
    fontFamily: fontFamilies.monoMedium,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 0.45,
    textAlign: 'right',
  },
  photoSection: {
    gap: 4,
  },
  photoWell: {
    width: '100%',
    aspectRatio: 4 / 3,
    overflow: 'hidden',
    backgroundColor: RECEIPT_SECONDARY_PAPER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: RULE_INK,
  },
  compactPhotoWell: {
    aspectRatio: 1,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  printLines: {
    ...StyleSheet.absoluteFill,
  },
  photoFallback: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPhoto: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    margin: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderColor: RULE_INK,
  },
  emptyPhotoLabel: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 0.9,
  },
  photoSpecRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  photoSpecText: {
    fontFamily: fontFamilies.mono,
    fontSize: 7,
    lineHeight: 10,
    letterSpacing: 1.1,
  },
  editorialBlock: {
    gap: spacing.xs,
  },
  title: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 16.5,
    lineHeight: 22,
    letterSpacing: 0.45,
  },
  compactTitle: {
    fontSize: 10.5,
    lineHeight: 13.5,
  },
  compactDate: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 0.6,
  },
  caption: {
    fontFamily: fontFamilies.mono,
    fontSize: 9.5,
    lineHeight: 15,
    letterSpacing: 0.15,
  },
  footerCopy: {
    alignItems: 'center',
    gap: 4,
  },
  footerPrimary: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 1.15,
    marginTop: 2,
  },
  footerSecondary: {
    fontFamily: fontFamilies.mono,
    fontSize: 7,
    lineHeight: 10,
    letterSpacing: 0.85,
  },
  perforation: {
    height: PERFORATION_HEIGHT,
  },
  detachableStrip: {
    position: 'relative',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    overflow: 'hidden',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    backgroundColor: RECEIPT_SECONDARY_PAPER,
  },
  compactStrip: {
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  stripCopy: {
    flex: 1,
    gap: 2,
  },
  stripLabel: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 1,
  },
  stripMeta: {
    fontFamily: fontFamilies.mono,
    fontSize: 7,
    lineHeight: 10,
    letterSpacing: 0.8,
  },
  draftMark: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8,
    lineHeight: 11,
    letterSpacing: 1.2,
  },
});
