import { memo, useCallback, useId, useMemo, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { PaperText as AppText } from '@/components/ticket/paper-text';
import { buildPerforationBandPath } from '@/components/ticket/ticket-paper-geometry';
import type {
  TicketRenderMode,
  TicketRenderModel,
} from '@/components/ticket/ticket-render-model';
import type { RenderTearParts } from '@/components/ticket/ticket-seal-parts';
import { fontFamilies, spacing } from '@/theme/tokens';

const POLAROID_PAPER = '#EEE9DE';
const POLAROID_WELL = '#DFD8C8';
const POLAROID_INK = '#3D3731';
const POLAROID_MUTED = '#81796E';
const POLAROID_STAMP = '#A55B49';
const POLAROID_RULE = 'rgba(61, 55, 49, 0.18)';

const PERFORATION_HEIGHT = 18;
const NOTCH_RADIUS = 6;

interface PolaroidStubProps {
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
          <Pattern height="22" id={patternId} patternUnits="userSpaceOnUse" width="22">
            <Circle cx="5" cy="6" fill={POLAROID_INK} fillOpacity="0.022" r="0.55" />
            <Circle cx="16" cy="11" fill={POLAROID_INK} fillOpacity="0.018" r="0.5" />
            <Circle cx="10" cy="18" fill={POLAROID_INK} fillOpacity="0.022" r="0.55" />
          </Pattern>
        </Defs>
        <Rect fill={`url(#${patternId})`} height="100%" width="100%" />
      </Svg>
    </View>
  );
});

export const PolaroidStub = memo(function PolaroidStub({
  model,
  mode = 'preview',
  width: explicitWidth,
  renderTearParts,
  onImageReady,
}: PolaroidStubProps) {
  const rawId = useId();
  const patternId = useMemo(
    () => `polaroid-grain-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [rawId]
  );
  const [measuredWidth, setMeasuredWidth] = useState<number>(explicitWidth ?? 332);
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

  const perforationPath = useMemo(
    () =>
      buildPerforationBandPath(
        ticketWidth,
        PERFORATION_HEIGHT,
        isCompact ? 5 : NOTCH_RADIUS
      ),
    [isCompact, ticketWidth]
  );

  const perforationDots = useMemo(() => {
    const startX = (isCompact ? 5 : NOTCH_RADIUS) + 9;
    const endX = ticketWidth - startX;
    const spacingX = isCompact ? 10 : 12;
    const dots: number[] = [];
    for (let x = startX; x <= endX; x += spacingX) {
      dots.push(x);
    }
    return dots;
  }, [isCompact, ticketWidth]);

  const sidePad = isCompact ? spacing.xs + 2 : spacing.md;
  const titleFontSize = isCompact ? 16 : ticketWidth < 320 ? 23 : 26;
  const titleLineHeight = Math.round(titleFontSize * 1.32);

  const metaLine = model.locationName
    ? `${model.formattedDate} · ${model.locationName}`
    : model.formattedDate;

  const perforationSeam = (
    <View style={styles.perforationBand}>
      <Svg
        height={PERFORATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${ticketWidth} ${PERFORATION_HEIGHT}`}
        width={ticketWidth}
      >
        <Path d={perforationPath} fill={POLAROID_PAPER} />
        <Line
          stroke={POLAROID_RULE}
          strokeDasharray="3 4"
          strokeWidth={1}
          x1={(isCompact ? 5 : NOTCH_RADIUS) + 5}
          x2={ticketWidth - (isCompact ? 5 : NOTCH_RADIUS) - 5}
          y1={PERFORATION_HEIGHT / 2}
          y2={PERFORATION_HEIGHT / 2}
        />
        {perforationDots.map((cx) => (
          <Circle
            key={cx}
            cx={cx}
            cy={PERFORATION_HEIGHT / 2}
            fill={POLAROID_INK}
            fillOpacity={0.22}
            r={0.75}
          />
        ))}
      </Svg>
    </View>
  );

  const counterfoil = (
    <View style={[styles.stripBody, { paddingHorizontal: sidePad }]}>
      <PaperGrain patternId={`${patternId}-strip`} />
      <View style={styles.stripRow}>
        <AppText color={POLAROID_MUTED} style={styles.stripLabel}>
          {isCompact ? model.serialLabel : `ARCHIVE PRINT · ${model.serialLabel}`}
        </AppText>
        <View
          style={[
            styles.stampBadge,
            model.isSealed ? styles.stampBadgeSealed : styles.stampBadgeDraft,
          ]}
        >
          <AppText
            color={model.isSealed ? POLAROID_STAMP : POLAROID_MUTED}
            style={styles.stampText}
          >
            {model.isSealed ? 'SEALED' : 'DRAFT'}
          </AppText>
        </View>
      </View>
    </View>
  );

  return (
    <View
      accessibilityLabel={`Polaroid memory stub${model.title ? `: ${model.title}` : ''}`}
      onLayout={handleLayout}
      style={[
        styles.wrapper,
        isExport ? styles.exportWrapper : undefined,
        explicitWidth !== undefined ? { width: explicitWidth } : styles.fluidWrapper,
      ]}
    >
      {/* Instant-Film Body */}
      <View
        style={[
          styles.paperBody,
          {
            paddingHorizontal: sidePad,
            paddingTop: isCompact ? spacing.xs : spacing.sm + 2,
            paddingBottom: isCompact ? spacing.sm : spacing.lg,
          },
        ]}
      >
        <PaperGrain patternId={patternId} />

        {/* Quiet Top Archival Line */}
        <View style={styles.topMetaRow}>
          <AppText color={POLAROID_MUTED} style={styles.topBrand}>
            ephemera
          </AppText>
          <AppText color={POLAROID_MUTED} style={styles.topSerial}>
            {model.serialLabel}
          </AppText>
        </View>

        {/* Dominant 1:1 Square Instant-Photograph Frame */}
        <View style={styles.photoWell}>
          {photoUri && photoUri !== failedPhoto ? (
            <Image
              accessibilityLabel={
                model.title ? `Photograph for ${model.title}` : 'Instant memory photograph'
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
              <Svg height={20} viewBox="0 0 20 20" width={20}>
                <Line stroke={POLAROID_RULE} strokeWidth={1} x1="10" x2="10" y1="2" y2="18" />
                <Line stroke={POLAROID_RULE} strokeWidth={1} x1="2" x2="18" y1="10" y2="10" />
              </Svg>
              <AppText color={POLAROID_MUTED} style={styles.emptyPhotoLabel}>
                {model.isSealed ? 'PHOTO UNAVAILABLE' : 'PHOTOGRAPH PENDING'}
              </AppText>
            </View>
          )}
        </View>

        {/* Generous Instant-Film Bottom Writing Margin */}
        <View style={[styles.marginBlock, isCompact ? styles.compactMarginBlock : undefined]}>
          <AppText
            color={model.title ? POLAROID_INK : POLAROID_MUTED}
            numberOfLines={isCompact ? 2 : 3}
            style={[
              styles.titleText,
              { fontSize: titleFontSize, lineHeight: titleLineHeight },
            ]}
          >
            {model.title || 'Untitled Moment'}
          </AppText>

          {model.caption && !isCompact ? (
            <AppText color={POLAROID_MUTED} style={styles.captionText}>
              {model.caption}
            </AppText>
          ) : null}

          <AppText color={POLAROID_MUTED} numberOfLines={1} style={styles.dateLocationText}>
            {metaLine}
          </AppText>
        </View>
      </View>

      {/* Perforation + Detachable Archival Strip */}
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
  paperBody: {
    position: 'relative',
    backgroundColor: POLAROID_PAPER,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    overflow: 'hidden',
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
    gap: spacing.xs,
  },
  topBrand: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 1.8,
  },
  topSerial: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 1.0,
  },
  photoWell: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: POLAROID_WELL,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: POLAROID_RULE,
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
  marginBlock: {
    paddingTop: spacing.md,
    gap: 5,
  },
  compactMarginBlock: {
    paddingTop: spacing.xs + 2,
    gap: 3,
  },
  titleText: {
    fontFamily: fontFamilies.displayItalic,
    paddingHorizontal: 2,
  },
  captionText: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    lineHeight: 18,
  },
  dateLocationText: {
    fontFamily: fontFamilies.mono,
    fontSize: 8.5,
    lineHeight: 13,
    letterSpacing: 0.9,
    marginTop: 2,
  },
  perforationBand: {
    height: PERFORATION_HEIGHT,
  },
  stripBody: {
    position: 'relative',
    backgroundColor: POLAROID_PAPER,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    overflow: 'hidden',
  },
  stripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  stripLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.1,
    flexShrink: 1,
  },
  stampBadge: {
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  stampBadgeSealed: {
    borderColor: 'rgba(165, 91, 73, 0.55)',
  },
  stampBadgeDraft: {
    borderColor: POLAROID_RULE,
  },
  stampText: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.2,
  },
});
