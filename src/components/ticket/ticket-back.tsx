import { memo, useId, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { buildSerratedEdgePath } from '@/components/ticket/ticket-paper-geometry';
import { UNASSIGNED_SERIAL_LABEL } from '@/components/ticket/ticket-render-model';
import { PaperText as AppText } from '@/components/ticket/paper-text';
import { colors, fontFamilies, spacing } from '@/theme/tokens';
import { formatSerialNumber, type TicketTemplateType } from '@/types/ticket';
import { formatMomentDate, formatMomentTime } from '@/utils/moment-timestamp';

export interface TicketBackProps {
  readonly templateType: TicketTemplateType;
  readonly serialNumber: number | null;
  readonly validatedAt?: string | null;
  readonly backNote: string | null;
  readonly width: number;
  readonly minHeight?: number;
  readonly disableShadow?: boolean;
  readonly unboundedNote?: boolean;
  readonly onAddNote?: () => void;
  readonly onReadFullNote?: () => void;
}

const CLASSIC_SERRATION_HEIGHT = 7;
const THERMAL_SERRATION_HEIGHT = 5;
const THERMAL_PAPER = colors.thermalPaper;
const THERMAL_INK = colors.thermalInk;
const THERMAL_MUTED_INK = colors.thermalMuted;
const THERMAL_RULE_INK = colors.thermalRule;

const BackGrain = memo(function BackGrain({
  patternId,
  inkColor,
  opacity,
}: {
  patternId: string;
  inkColor: string;
  opacity: number;
}) {
  return (
    <View pointerEvents="none" style={styles.grainOverlay}>
      <Svg height="100%" width="100%">
        <Defs>
          <Pattern height="20" id={patternId} patternUnits="userSpaceOnUse" width="20">
            <Circle cx="4" cy="5" fill={inkColor} fillOpacity={opacity} r="0.65" />
            <Circle cx="15" cy="9" fill={inkColor} fillOpacity={opacity * 0.8} r="0.55" />
            <Circle cx="9" cy="16" fill={inkColor} fillOpacity={opacity} r="0.6" />
          </Pattern>
        </Defs>
        <Rect fill={`url(#${patternId})`} height="100%" width="100%" />
      </Svg>
    </View>
  );
});

function ThermalDivider({ double = false }: { readonly double?: boolean }) {
  return (
    <View style={double ? styles.thermalDoubleRule : undefined}>
      <Svg height={1} width="100%">
        <Line
          stroke={THERMAL_RULE_INK}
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
          <Line stroke={THERMAL_RULE_INK} strokeWidth="0.75" x1="0" x2="100%" y1="0.5" y2="0.5" />
        </Svg>
      ) : null}
    </View>
  );
}

export const TicketBack = memo(function TicketBack({
  templateType,
  serialNumber,
  validatedAt,
  backNote,
  width,
  minHeight,
  disableShadow = false,
  unboundedNote = false,
  onAddNote,
  onReadFullNote,
}: TicketBackProps) {
  const rawId = useId();
  const patternId = useMemo(() => `ticket-back-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId]);
  const [noteTruncated, setNoteTruncated] = useState(false);

  const isThermal = templateType === 'thermal_receipt';
  const isSealed = serialNumber !== null;
  const serialLabel =
    serialNumber !== null ? `NO. ${formatSerialNumber(serialNumber)}` : UNASSIGNED_SERIAL_LABEL;
  const validationStamp =
    isSealed && validatedAt
      ? `${formatMomentDate(validatedAt)} · ${formatMomentTime(validatedAt)}`
      : null;
  const hasNote = Boolean(backNote && backNote.trim().length > 0);
  const likelyLongNote = Boolean(
    backNote && (backNote.length > 210 || backNote.split('\n').length > 7)
  );
  const showReadFullNote = Boolean(hasNote && onReadFullNote && (noteTruncated || likelyLongNote));

  const topEdgePath = useMemo(
    () => buildSerratedEdgePath(width, CLASSIC_SERRATION_HEIGHT, 'top', 10),
    [width]
  );
  const bottomEdgePath = useMemo(
    () => buildSerratedEdgePath(width, CLASSIC_SERRATION_HEIGHT, 'bottom', 10),
    [width]
  );
  const thermalTopPath = useMemo(
    () => buildSerratedEdgePath(width, THERMAL_SERRATION_HEIGHT, 'top', 8),
    [width]
  );
  const thermalBottomPath = useMemo(
    () => buildSerratedEdgePath(width, THERMAL_SERRATION_HEIGHT, 'bottom', 8),
    [width]
  );

  if (isThermal) {
    const bodyMinHeight = minHeight
      ? Math.max(240, minHeight - THERMAL_SERRATION_HEIGHT * 2)
      : 340;
    return (
      <View
        accessibilityLabel={`Thermal receipt reverse, ${serialLabel}`}
        style={[
          styles.wrapper,
          disableShadow ? styles.exportWrapper : undefined,
          { width },
        ]}
      >
        <Svg
          height={THERMAL_SERRATION_HEIGHT}
          style={styles.edgeSvg}
          viewBox={`0 0 ${width} ${THERMAL_SERRATION_HEIGHT}`}
          width={width}
        >
          <Path d={thermalTopPath} fill={THERMAL_PAPER} />
        </Svg>

        <View style={[styles.thermalBody, { minHeight: bodyMinHeight }]}>
          <BackGrain inkColor={THERMAL_INK} opacity={0.022} patternId={patternId} />

          <View style={styles.thermalHeader}>
            <AppText color={THERMAL_INK} style={styles.thermalBrand}>
              e p h e m e r a
            </AppText>
            <AppText color={THERMAL_MUTED_INK} style={styles.thermalSub}>
              REVERSE RECORD · PRIVATE
            </AppText>
          </View>

          <ThermalDivider double />

          <View style={styles.noteSection}>
            <AppText color={THERMAL_MUTED_INK} style={styles.thermalHeading}>
              --- PERSONAL NOTE ---
            </AppText>

            {hasNote ? (
              <AppText
                color={THERMAL_INK}
                numberOfLines={unboundedNote ? undefined : 10}
                onTextLayout={(event) => {
                  if (!unboundedNote && event.nativeEvent.lines.length >= 10) {
                    setNoteTruncated(true);
                  }
                }}
                style={styles.thermalNoteBody}
              >
                {backNote}
              </AppText>
            ) : (
              <View style={styles.emptyNoteWrap}>
                <AppText color={THERMAL_MUTED_INK} style={styles.thermalEmptyText}>
                  A little space for what the photograph couldn’t say.
                </AppText>
                {onAddNote ? (
                  <Pressable
                    accessibilityLabel="Add a note"
                    accessibilityRole="button"
                    onPress={onAddNote}
                    style={({ pressed }) => [
                      styles.thermalActionPill,
                      pressed ? styles.pressed : undefined,
                    ]}
                  >
                    <AppText color={THERMAL_INK} style={styles.thermalActionLabel}>
                      ADD A NOTE
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            )}

            {showReadFullNote ? (
              <Pressable
                accessibilityLabel="Read full note"
                accessibilityRole="button"
                onPress={onReadFullNote}
                style={({ pressed }) => [
                  styles.thermalActionPill,
                  pressed ? styles.pressed : undefined,
                ]}
              >
                <AppText color={THERMAL_INK} style={styles.thermalActionLabel}>
                  READ FULL NOTE
                </AppText>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.thermalFooter}>
            <ThermalDivider />
            <View style={styles.thermalFooterRows}>
              <View style={styles.thermalMetaRow}>
                <AppText color={THERMAL_MUTED_INK} style={styles.thermalMetaLabel}>
                  SERIAL
                </AppText>
                <AppText color={THERMAL_INK} style={styles.thermalMetaValue}>
                  {serialLabel}
                </AppText>
              </View>
              <View style={styles.thermalMetaRow}>
                <AppText color={THERMAL_MUTED_INK} style={styles.thermalMetaLabel}>
                  {isSealed ? 'SEALED' : 'STATUS'}
                </AppText>
                <AppText color={THERMAL_INK} style={styles.thermalMetaValue}>
                  {validationStamp ?? 'UNSEALED DRAFT'}
                </AppText>
              </View>
            </View>
            <ThermalDivider double />
            <AppText color={THERMAL_MUTED_INK} style={styles.thermalEndColophon}>
              END OF RECORD
            </AppText>
          </View>
        </View>

        <Svg
          height={THERMAL_SERRATION_HEIGHT}
          style={styles.edgeSvg}
          viewBox={`0 0 ${width} ${THERMAL_SERRATION_HEIGHT}`}
          width={width}
        >
          <Path d={thermalBottomPath} fill={THERMAL_PAPER} />
        </Svg>
      </View>
    );
  }

  if (templateType === 'boarding_pass') {
    const boardingBodyMinHeight = minHeight
      ? Math.max(260, minHeight - CLASSIC_SERRATION_HEIGHT * 2)
      : 380;

    return (
      <View
        accessibilityLabel={`Boarding pass reverse, ${serialLabel}`}
        style={[
          styles.wrapper,
          disableShadow ? styles.exportWrapper : undefined,
          { width },
        ]}
      >
        <Svg
          height={CLASSIC_SERRATION_HEIGHT}
          style={styles.edgeSvg}
          viewBox={`0 0 ${width} ${CLASSIC_SERRATION_HEIGHT}`}
          width={width}
        >
          <Path d={topEdgePath} fill="#263B46" />
        </Svg>

        <View style={styles.boardingBackBand}>
          <AppText color="#F0EBDD" style={styles.boardingBackBrand}>
            ephemera
          </AppText>
          <AppText color="rgba(240, 235, 221, 0.78)" style={styles.boardingBackSub}>
            PASSENGER NOTES · PRIVATE
          </AppText>
        </View>

        <View style={[styles.boardingBackBody, { minHeight: boardingBodyMinHeight - 34 }]}>
          <BackGrain inkColor="#263B46" opacity={0.028} patternId={patternId} />

          <View style={styles.boardingBackHeader}>
            <AppText color="#676D68" style={styles.boardingBackEyebrow}>
              REVERSE JOURNEY LOG
            </AppText>
            <AppText color="#263B46" style={styles.boardingBackSerial}>
              {serialLabel}
            </AppText>
          </View>

          <View style={styles.boardingRule} />

          <View style={styles.noteSection}>
            <AppText color="#263B46" style={styles.boardingNoteHeading}>
              Field notes.
            </AppText>

            {hasNote ? (
              <AppText
                color="#263B46"
                numberOfLines={unboundedNote ? undefined : 9}
                onTextLayout={(event) => {
                  if (!unboundedNote && event.nativeEvent.lines.length >= 9) {
                    setNoteTruncated(true);
                  }
                }}
                style={styles.boardingNoteBody}
              >
                {backNote}
              </AppText>
            ) : (
              <View style={styles.emptyNoteWrap}>
                <AppText color="#676D68" style={styles.classicEmptyText}>
                  A quiet space for the story behind this journey.
                </AppText>
                {onAddNote ? (
                  <Pressable
                    accessibilityLabel="Add a note"
                    accessibilityRole="button"
                    onPress={onAddNote}
                    style={({ pressed }) => [
                      styles.boardingActionPill,
                      pressed ? styles.pressed : undefined,
                    ]}
                  >
                    <AppText color="#263B46" style={styles.classicActionLabel}>
                      ADD A NOTE
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            )}

            {showReadFullNote ? (
              <Pressable
                accessibilityLabel="Read full note"
                accessibilityRole="button"
                onPress={onReadFullNote}
                style={({ pressed }) => [
                  styles.boardingActionPill,
                  pressed ? styles.pressed : undefined,
                ]}
              >
                <AppText color="#263B46" style={styles.classicActionLabel}>
                  READ FULL NOTE
                </AppText>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.classicFooter}>
            <View style={styles.boardingRule} />
            <View style={styles.classicFooterRow}>
              <AppText color="#676D68" style={styles.classicFooterLabel}>
                {validationStamp ? `SEALED ${validationStamp}` : 'DRAFT · NOT YET SEALED'}
              </AppText>
              <AppText color="#943F2C" style={styles.classicFooterCode}>
                {isSealed ? 'BOARDING COPY' : 'DRAFT'}
              </AppText>
            </View>
          </View>
        </View>

        <Svg
          height={CLASSIC_SERRATION_HEIGHT}
          style={styles.edgeSvg}
          viewBox={`0 0 ${width} ${CLASSIC_SERRATION_HEIGHT}`}
          width={width}
        >
          <Path d={bottomEdgePath} fill="#F0EBDD" />
        </Svg>
      </View>
    );
  }

  if (templateType === 'polaroid_stub') {
    const polaroidBodyMinHeight = minHeight ? Math.max(280, minHeight) : 390;

    return (
      <View
        accessibilityLabel={`Polaroid stub reverse, ${serialLabel}`}
        style={[
          styles.wrapper,
          disableShadow ? styles.exportWrapper : undefined,
          { width },
        ]}
      >
        <View style={[styles.polaroidBackBody, { minHeight: polaroidBodyMinHeight }]}>
          <BackGrain inkColor="#3D3731" opacity={0.022} patternId={patternId} />

          <View style={styles.polaroidBackHeader}>
            <AppText color="#81796E" style={styles.polaroidBackBrand}>
              ephemera
            </AppText>
            <AppText color="#81796E" style={styles.polaroidBackSerial}>
              {serialLabel}
            </AppText>
          </View>

          <View style={styles.polaroidRule} />

          <View style={styles.noteSection}>
            <AppText color="#3D3731" style={styles.polaroidNoteHeading}>
              Written on the back.
            </AppText>

            {hasNote ? (
              <AppText
                color="#3D3731"
                numberOfLines={unboundedNote ? undefined : 10}
                onTextLayout={(event) => {
                  if (!unboundedNote && event.nativeEvent.lines.length >= 10) {
                    setNoteTruncated(true);
                  }
                }}
                style={styles.polaroidNoteBody}
              >
                {backNote}
              </AppText>
            ) : (
              <View style={styles.emptyNoteWrap}>
                <AppText color="#81796E" style={styles.classicEmptyText}>
                  Keep a private thought on the reverse of this print.
                </AppText>
                {onAddNote ? (
                  <Pressable
                    accessibilityLabel="Add a note"
                    accessibilityRole="button"
                    onPress={onAddNote}
                    style={({ pressed }) => [
                      styles.polaroidActionPill,
                      pressed ? styles.pressed : undefined,
                    ]}
                  >
                    <AppText color="#A55B49" style={styles.classicActionLabel}>
                      ADD A NOTE
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            )}

            {showReadFullNote ? (
              <Pressable
                accessibilityLabel="Read full note"
                accessibilityRole="button"
                onPress={onReadFullNote}
                style={({ pressed }) => [
                  styles.polaroidActionPill,
                  pressed ? styles.pressed : undefined,
                ]}
              >
                <AppText color="#A55B49" style={styles.classicActionLabel}>
                  READ FULL NOTE
                </AppText>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.classicFooter}>
            <View style={styles.polaroidRule} />
            <View style={styles.classicFooterRow}>
              <AppText color="#81796E" style={styles.classicFooterLabel}>
                {validationStamp ? `SEALED ${validationStamp}` : 'DRAFT · UNSEALED'}
              </AppText>
              <AppText color="#A55B49" style={styles.classicFooterCode}>
                {isSealed ? 'ARCHIVE PRINT' : 'DRAFT'}
              </AppText>
            </View>
          </View>
        </View>
      </View>
    );
  }

  const classicBodyMinHeight = minHeight
    ? Math.max(260, minHeight - CLASSIC_SERRATION_HEIGHT * 2)
    : 380;

  return (
    <View
      accessibilityLabel={`Classic stub reverse, ${serialLabel}`}
      style={[
        styles.wrapper,
        disableShadow ? styles.exportWrapper : undefined,
        { width },
      ]}
    >
      <Svg
        height={CLASSIC_SERRATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${width} ${CLASSIC_SERRATION_HEIGHT}`}
        width={width}
      >
        <Path d={topEdgePath} fill={colors.ticketPaper} />
      </Svg>

      <View style={[styles.classicBody, { minHeight: classicBodyMinHeight }]}>
        <BackGrain inkColor={colors.ticketInk} opacity={0.03} patternId={patternId} />

        <View style={styles.classicOuterFrame}>
          <View style={styles.classicInnerFrame}>
            <View style={styles.classicHeader}>
              <View style={styles.classicHeaderLeft}>
                <AppText color={colors.ticketInk} style={styles.classicBrand}>
                  ephemera
                </AppText>
                <AppText color={colors.ticketMuted} style={styles.classicSubBrand}>
                  CORRESPONDENCE CARD
                </AppText>
              </View>
              <AppText color={colors.ticketMuted} style={styles.classicSerial}>
                {serialLabel}
              </AppText>
            </View>

            <View style={styles.classicDoubleRule}>
              <View style={styles.classicRule} />
              <View style={styles.classicSubtleRule} />
            </View>

            <View style={styles.noteSection}>
              <AppText color={colors.ticketInk} style={styles.classicNoteHeading}>
                A note to myself.
              </AppText>

              {hasNote ? (
                <AppText
                  color={colors.ticketInk}
                  numberOfLines={unboundedNote ? undefined : 9}
                  onTextLayout={(event) => {
                    if (!unboundedNote && event.nativeEvent.lines.length >= 9) {
                      setNoteTruncated(true);
                    }
                  }}
                  style={styles.classicNoteBody}
                >
                  {backNote}
                </AppText>
              ) : (
                <View style={styles.emptyNoteWrap}>
                  <AppText color={colors.ticketMuted} style={styles.classicEmptyText}>
                    A little space for what the photograph couldn’t say.
                  </AppText>
                  <View style={styles.stationeryLines}>
                    <View style={styles.stationeryRule} />
                    <View style={styles.stationeryRule} />
                    <View style={styles.stationeryRule} />
                  </View>
                  {onAddNote ? (
                    <Pressable
                      accessibilityLabel="Add a note"
                      accessibilityRole="button"
                      onPress={onAddNote}
                      style={({ pressed }) => [
                        styles.classicActionPill,
                        pressed ? styles.pressed : undefined,
                      ]}
                    >
                      <AppText color={colors.sealStamp} style={styles.classicActionLabel}>
                        ADD A NOTE
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              )}

              {showReadFullNote ? (
                <Pressable
                  accessibilityLabel="Read full note"
                  accessibilityRole="button"
                  onPress={onReadFullNote}
                  style={({ pressed }) => [
                    styles.classicActionPill,
                    pressed ? styles.pressed : undefined,
                  ]}
                >
                  <AppText color={colors.sealStamp} style={styles.classicActionLabel}>
                    READ FULL NOTE
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.classicFooter}>
              <View style={styles.classicRule} />
              <View style={styles.classicFooterRow}>
                <AppText color={colors.ticketMuted} style={styles.classicFooterLabel}>
                  {validationStamp ? `SEALED ${validationStamp}` : 'DRAFT · NOT YET SEALED'}
                </AppText>
                <AppText color={colors.sealStamp} style={styles.classicFooterCode}>
                  {isSealed ? 'PRIVATE COPY' : 'DRAFT'}
                </AppText>
              </View>
            </View>
          </View>
        </View>
      </View>

      <Svg
        height={CLASSIC_SERRATION_HEIGHT}
        style={styles.edgeSvg}
        viewBox={`0 0 ${width} ${CLASSIC_SERRATION_HEIGHT}`}
        width={width}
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
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.36,
    shadowRadius: 20,
    elevation: 9,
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
  classicBody: {
    position: 'relative',
    backgroundColor: colors.ticketPaper,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    overflow: 'hidden',
  },
  classicOuterFrame: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.ticketRule,
    padding: 3,
  },
  classicInnerFrame: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.ticketRule,
    padding: spacing.md,
    gap: spacing.sm,
  },
  classicHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  classicHeaderLeft: {
    gap: 2,
  },
  classicBrand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 2.1,
  },
  classicSubBrand: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.3,
  },
  classicSerial: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 9.5,
    lineHeight: 14,
    letterSpacing: 1.1,
  },
  classicDoubleRule: {
    gap: 2,
  },
  classicRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.ticketRule,
  },
  classicSubtleRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.ticketSubtleRule,
  },
  noteSection: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  classicNoteHeading: {
    fontFamily: fontFamilies.displayItalic,
    fontSize: 26,
    lineHeight: 34,
    paddingHorizontal: 2,
  },
  classicNoteBody: {
    fontFamily: fontFamilies.sans,
    fontSize: 14,
    lineHeight: 22.5,
    color: '#302C27',
  },
  emptyNoteWrap: {
    gap: spacing.md,
  },
  classicEmptyText: {
    fontFamily: fontFamilies.displayItalic,
    fontSize: 18,
    lineHeight: 24,
  },
  stationeryLines: {
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  stationeryRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.ticketSubtleRule,
  },
  classicActionPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(148, 63, 44, 0.45)',
  },
  classicActionLabel: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 1.2,
  },
  classicFooter: {
    gap: spacing.xs,
  },
  classicFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  classicFooterLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 0.75,
    flexShrink: 1,
  },
  classicFooterCode: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 1.1,
  },
  thermalBody: {
    position: 'relative',
    backgroundColor: THERMAL_PAPER,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  thermalDoubleRule: {
    gap: 2,
  },
  thermalHeader: {
    alignItems: 'center',
    gap: 2,
  },
  thermalBrand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 2.2,
  },
  thermalSub: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 1.4,
  },
  thermalHeading: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 9,
    lineHeight: 13,
    letterSpacing: 1.1,
    textAlign: 'center',
  },
  thermalNoteBody: {
    fontFamily: fontFamilies.mono,
    fontSize: 11,
    lineHeight: 18,
    color: THERMAL_INK,
  },
  thermalEmptyText: {
    fontFamily: fontFamilies.mono,
    fontSize: 10.5,
    lineHeight: 16.5,
    textAlign: 'center',
  },
  thermalActionPill: {
    alignSelf: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: THERMAL_RULE_INK,
  },
  thermalActionLabel: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 1.1,
  },
  thermalFooter: {
    gap: spacing.xs,
  },
  thermalFooterRows: {
    gap: 3,
  },
  thermalMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  thermalMetaLabel: {
    fontFamily: fontFamilies.mono,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 0.9,
  },
  thermalMetaValue: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 8.5,
    lineHeight: 12,
    letterSpacing: 0.45,
    textAlign: 'right',
    flexShrink: 1,
  },
  thermalEndColophon: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.6,
    textAlign: 'center',
    marginTop: 2,
  },
  boardingBackBand: {
    backgroundColor: '#263B46',
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  boardingBackBrand: {
    fontFamily: fontFamilies.monoSemibold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 2.0,
  },
  boardingBackSub: {
    fontFamily: fontFamilies.mono,
    fontSize: 7.5,
    lineHeight: 11,
    letterSpacing: 1.3,
  },
  boardingBackBody: {
    position: 'relative',
    backgroundColor: '#F0EBDD',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  boardingBackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  boardingBackEyebrow: {
    fontFamily: fontFamilies.mono,
    fontSize: 8,
    lineHeight: 12,
    letterSpacing: 1.2,
  },
  boardingBackSerial: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 1.0,
  },
  boardingRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(38, 59, 70, 0.22)',
  },
  boardingNoteHeading: {
    fontFamily: fontFamilies.display,
    fontSize: 26,
    lineHeight: 34,
  },
  boardingNoteBody: {
    fontFamily: fontFamilies.sans,
    fontSize: 14,
    lineHeight: 22.5,
    color: '#263B46',
  },
  boardingActionPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(38, 59, 70, 0.40)',
  },
  polaroidBackBody: {
    position: 'relative',
    backgroundColor: '#EEE9DE',
    borderRadius: 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  polaroidBackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  polaroidBackBrand: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 9,
    lineHeight: 13,
    letterSpacing: 1.8,
  },
  polaroidBackSerial: {
    fontFamily: fontFamilies.mono,
    fontSize: 8.5,
    lineHeight: 13,
    letterSpacing: 1.0,
  },
  polaroidRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(61, 55, 49, 0.18)',
  },
  polaroidNoteHeading: {
    fontFamily: fontFamilies.displayItalic,
    fontSize: 25,
    lineHeight: 34,
    paddingHorizontal: 2,
  },
  polaroidNoteBody: {
    fontFamily: fontFamilies.sans,
    fontSize: 14,
    lineHeight: 22.5,
    color: '#3D3731',
  },
  polaroidActionPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(165, 91, 73, 0.45)',
  },
  pressed: {
    opacity: 0.72,
  },
});
