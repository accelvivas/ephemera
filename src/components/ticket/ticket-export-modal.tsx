import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';

import {
  TicketExportSurface,
  type TicketExportSurfaceHandle,
} from '@/components/ticket/ticket-export-surface';
import { ActionButton } from '@/components/ui/action-button';
import { AppHeader } from '@/components/ui/app-header';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import { useAppSecurity } from '@/features/security/app-security-context';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { imageExists, resolveImageUri } from '@/services/imageStorage';
import {
  isExportUriProtectedForSharing,
  saveExportedTicketToGallery,
  shareExportedTicket,
} from '@/services/ticketExportActions';
import {
  buildExportFilename,
  deleteExportCacheFile,
  finalizeExportedPng,
} from '@/services/ticketExportStorage';
import { colors, layout, spacing } from '@/theme/tokens';
import {
  EXPORT_OPAQUE_BACKGROUND,
  type ExportBackground,
  type ExportLifecycleState,
  type ExportQuality,
  type ExportSide,
  type TicketExportResult,
} from '@/types/export';
import { formatSerialNumber, type TicketRecord } from '@/types/ticket';

interface TicketExportModalProps {
  readonly ticket: TicketRecord;
  readonly visible: boolean;
  readonly onClose: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function TransparencyCheckerboard() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg height="100%" width="100%">
        <Defs>
          <Pattern height="16" id="export-checker" patternUnits="userSpaceOnUse" width="16">
            <Rect fill="#17171B" height="16" width="16" x="0" y="0" />
            <Rect fill="#202026" height="8" width="8" x="0" y="0" />
            <Rect fill="#202026" height="8" width="8" x="8" y="8" />
          </Pattern>
        </Defs>
        <Rect fill="url(#export-checker)" height="100%" width="100%" />
      </Svg>
    </View>
  );
}

interface SpecSegmentProps<T extends string> {
  readonly label: string;
  readonly value: T;
  readonly disabled: boolean;
  readonly stacked?: boolean;
  readonly options: readonly {
    readonly id: T;
    readonly text: string;
    readonly accessibilityLabel: string;
  }[];
  readonly onSelect: (value: T) => void;
}

function SpecRow<T extends string>({
  label,
  value,
  disabled,
  stacked = false,
  options,
  onSelect,
}: SpecSegmentProps<T>) {
  return (
    <View style={[styles.specRow, stacked ? styles.specRowStacked : undefined]}>
      <AppText color={colors.textSecondary} variant="metadata">
        {label}
      </AppText>
      <View
        accessibilityRole="radiogroup"
        style={[styles.specOptions, stacked ? styles.specOptionsStacked : undefined]}
      >
        {options.map((option) => {
          const selected = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityLabel={option.accessibilityLabel}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              disabled={disabled}
              onPress={() => onSelect(option.id)}
              style={({ pressed }) => [
                styles.specOption,
                selected ? styles.specOptionActive : undefined,
                pressed ? styles.pressed : undefined,
              ]}
            >
              <AppText
                color={selected ? colors.textPrimary : colors.textSecondary}
                variant="support"
              >
                {option.text}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function TicketExportModal({ ticket, visible, onClose }: TicketExportModalProps) {
  const responsive = useResponsiveLayout();
  const { runWithExternalActivityProtection } = useAppSecurity();
  const surfaceRef = useRef<TicketExportSurfaceHandle | null>(null);
  const operationCounterRef = useRef(0);
  const currentResultRef = useRef<TicketExportResult | null>(null);

  const [side, setSide] = useState<ExportSide>('front');
  const [quality, setQuality] = useState<ExportQuality>('standard');
  const [background, setBackground] = useState<ExportBackground>('transparent');
  const [allowMissingPlaceholder, setAllowMissingPlaceholder] = useState(false);

  const [lifecycle, setLifecycle] = useState<ExportLifecycleState>('idle');
  const [surfaceReady, setSurfaceReady] = useState(false);
  const [exportResult, setExportResult] = useState<TicketExportResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const hasOriginalPhoto = imageExists(ticket.imageUri);
  const resolvedPhotoUri = hasOriginalPhoto ? resolveImageUri(ticket.imageUri) : null;

  const retireCurrentResult = useCallback(() => {
    const previous = currentResultRef.current;
    currentResultRef.current = null;
    setExportResult(null);
    if (previous && !isExportUriProtectedForSharing(previous.uri)) {
      deleteExportCacheFile(previous.uri);
    }
  }, []);

  const handleClose = useCallback(() => {
    operationCounterRef.current += 1;
    setSide('front');
    setAllowMissingPlaceholder(false);
    setLifecycle('idle');
    setErrorMessage(null);
    setStatusMessage(null);
    retireCurrentResult();
    onClose();
  }, [onClose, retireCurrentResult]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        const current = currentResultRef.current;
        if (current && current.side === 'back' && !isExportUriProtectedForSharing(current.uri)) {
          currentResultRef.current = null;
          setExportResult(null);
          setLifecycle('idle');
          deleteExportCacheFile(current.uri);
        }
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    return () => {
      const previous = currentResultRef.current;
      if (previous && !isExportUriProtectedForSharing(previous.uri)) {
        deleteExportCacheFile(previous.uri);
      }
    };
  }, []);

  const handleSelectSide = useCallback(
    (nextSide: ExportSide) => {
      if (nextSide === side) return;
      if (nextSide === 'back') {
        Alert.alert(
          'Export Reverse Side?',
          'The back of this ticket may contain a private note. Exporting or sharing it will make that note available outside ephemera.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Continue',
              onPress: () => {
                retireCurrentResult();
                setErrorMessage(null);
                setStatusMessage(null);
                setLifecycle('idle');
                setSide('back');
              },
            },
          ]
        );
        return;
      }

      retireCurrentResult();
      setErrorMessage(null);
      setStatusMessage(null);
      setLifecycle('idle');
      setSide('front');
    },
    [retireCurrentResult, side]
  );

  const handleSelectQuality = useCallback(
    (nextQuality: ExportQuality) => {
      if (nextQuality === quality) return;
      retireCurrentResult();
      setErrorMessage(null);
      setStatusMessage(null);
      setLifecycle('idle');
      setQuality(nextQuality);
    },
    [quality, retireCurrentResult]
  );

  const handleSelectBackground = useCallback(
    (nextBg: ExportBackground) => {
      if (nextBg === background) return;
      retireCurrentResult();
      setErrorMessage(null);
      setStatusMessage(null);
      setLifecycle('idle');
      setBackground(nextBg);
    },
    [background, retireCurrentResult]
  );

  const handleGenerate = useCallback(async () => {
    if (lifecycle === 'preparing' || lifecycle === 'capturing' || lifecycle === 'validating') {
      return;
    }

    if (side === 'front' && !hasOriginalPhoto && !allowMissingPlaceholder) {
      setErrorMessage(
        'Your original photo is unavailable. Confirm placeholder export or switch to Reverse.'
      );
      return;
    }

    if (!surfaceRef.current || !surfaceRef.current.isReady()) {
      setErrorMessage('Ticket proof is still preparing. Please try again in a moment.');
      return;
    }

    const opId = String(++operationCounterRef.current);
    setErrorMessage(null);
    setStatusMessage(null);
    retireCurrentResult();
    setLifecycle('preparing');

    try {
      setLifecycle('capturing');
      const captured = await surfaceRef.current.capturePng(quality);

      if (String(operationCounterRef.current) !== opId) {
        deleteExportCacheFile(captured.tmpUri);
        return;
      }

      setLifecycle('validating');
      const filename = buildExportFilename(ticket.serialNumber, side, `${quality}-${Date.now()}`);
      const finalized = await finalizeExportedPng(
        captured.tmpUri,
        filename,
        captured.expectedAspectRatio
      );

      if (String(operationCounterRef.current) !== opId) {
        if (!isExportUriProtectedForSharing(finalized.uri)) {
          deleteExportCacheFile(finalized.uri);
        }
        return;
      }

      const nextResult: TicketExportResult = {
        operationId: opId,
        uri: finalized.uri,
        filename,
        width: finalized.width,
        height: finalized.height,
        fileSize: finalized.fileSize,
        mimeType: 'image/png',
        side,
        quality,
        background,
        hasAlphaChannel: finalized.hasAlphaChannel,
        templateType: ticket.templateType,
      };

      currentResultRef.current = nextResult;
      setExportResult(nextResult);
      setLifecycle('ready');
    } catch (error) {
      logStorageError('TicketExportModal.handleGenerate', error);
      if (String(operationCounterRef.current) === opId) {
        setLifecycle('error');
        setErrorMessage(
          getUserFacingStorageMessage(error) ||
            'This ticket couldn’t be rendered. Please try again.'
        );
      }
    }
  }, [
    allowMissingPlaceholder,
    background,
    hasOriginalPhoto,
    lifecycle,
    quality,
    retireCurrentResult,
    side,
    ticket.serialNumber,
    ticket.templateType,
  ]);

  const handleShare = useCallback(async () => {
    if (!exportResult || lifecycle === 'sharing' || lifecycle === 'saving') return;
    setErrorMessage(null);
    setStatusMessage(null);
    setLifecycle('sharing');

    try {
      await runWithExternalActivityProtection(() => shareExportedTicket(exportResult));
      setLifecycle('ready');
    } catch (error) {
      setLifecycle('ready');
      setErrorMessage(getUserFacingStorageMessage(error));
    }
  }, [exportResult, lifecycle, runWithExternalActivityProtection]);

  const handleSaveToGallery = useCallback(async () => {
    if (!exportResult || lifecycle === 'saving' || lifecycle === 'sharing') return;
    setErrorMessage(null);
    setStatusMessage(null);
    setLifecycle('saving');

    try {
      const outcome = await saveExportedTicketToGallery(exportResult);
      setLifecycle('ready');

      if (outcome.status === 'saved') {
        setStatusMessage('Saved to your photo gallery.');
        return;
      }

      Alert.alert(
        'Gallery Access Unavailable',
        'Gallery access is unavailable. You can still share your ticket or change permissions in Settings.',
        [
          ...(outcome.canAskAgain
            ? [
                {
                  text: 'Try Again',
                  onPress: () => setStatusMessage('Tap Save to Gallery to try again.'),
                },
              ]
            : [{ text: 'Open Settings', onPress: () => void Linking.openSettings() }]),
          { text: 'Share Instead', onPress: () => void handleShare() },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } catch (error) {
      setLifecycle('ready');
      setErrorMessage(getUserFacingStorageMessage(error));
    }
  }, [exportResult, handleShare, lifecycle]);

  const isGenerating =
    lifecycle === 'preparing' || lifecycle === 'capturing' || lifecycle === 'validating';
  const isBusy = isGenerating || lifecycle === 'saving' || lifecycle === 'sharing';

  const specSummary = `${side === 'front' ? 'FRONT' : 'REVERSE'} · ${
    quality === 'high' ? '2160 PX' : '1080 PX'
  } · ${background === 'transparent' ? 'TRANSPARENT PNG' : 'DARK CANVAS PNG'}`;

  const proofMaxHeight = Math.min(340, Math.max(180, Math.round(responsive.availableHeight * 0.4)));
  const proofMinHeight = responsive.isShortHeight ? 184 : 236;

  return (
    <Modal animationType="fade" onRequestClose={handleClose} statusBarTranslucent visible={visible}>
      <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
        <View
          style={[
            styles.container,
            {
              maxWidth: responsive.maxContentWidth,
              paddingHorizontal: responsive.screenPadding,
            },
          ]}
        >
          <AppHeader
            backAccessibilityLabel="Close export"
            eyebrow={`NO. ${formatSerialNumber(ticket.serialNumber)} · PRINT PROOF`}
            onBack={handleClose}
            title="EXPORT PNG"
          />

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Dominant Proof Stage */}
            <View style={[styles.proofStage, { minHeight: proofMinHeight }]}>
              <View style={[styles.proofTick, styles.tickTL]} />
              <View style={[styles.proofTick, styles.tickTR]} />
              <View style={[styles.proofTick, styles.tickBL]} />
              <View style={[styles.proofTick, styles.tickBR]} />

              {exportResult ? (
                <View style={styles.resultStage}>
                  <View
                    style={[
                      styles.previewFrame,
                      {
                        maxHeight: proofMaxHeight,
                        aspectRatio: exportResult.width / exportResult.height,
                        backgroundColor:
                          exportResult.background === 'opaque'
                            ? EXPORT_OPAQUE_BACKGROUND
                            : 'transparent',
                      },
                    ]}
                  >
                    {exportResult.background === 'transparent' ? (
                      <TransparencyCheckerboard />
                    ) : null}
                    <Image
                      accessibilityLabel={`Exported PNG preview, ${exportResult.side} side`}
                      resizeMode="contain"
                      source={{ uri: exportResult.uri }}
                      style={styles.previewImage}
                    />
                  </View>

                  <View style={styles.proofMetaStack}>
                    <AppText color={colors.textPrimary} style={styles.metaText} variant="metadata">
                      {`${exportResult.width} × ${exportResult.height} PX · ${formatFileSize(exportResult.fileSize)}`}
                    </AppText>
                    <AppText color={colors.textSecondary} style={styles.metaText} variant="metadata">
                      {`${exportResult.side === 'front' ? 'FRONT' : 'REVERSE'} · ${
                        exportResult.background === 'transparent' && exportResult.hasAlphaChannel
                          ? 'ALPHA TRANSPARENT'
                          : 'OPAQUE CANVAS'
                      }`}
                    </AppText>
                  </View>
                </View>
              ) : isGenerating ? (
                <View style={styles.pendingStage}>
                  <ActivityIndicator color={colors.accent} size="small" />
                  <AppText color={colors.textPrimary} variant="metadata">
                    {lifecycle === 'validating' ? 'VERIFYING ARCHIVAL PNG…' : 'RENDERING PRINT PROOF…'}
                  </AppText>
                  <AppText color={colors.textSecondary} variant="support">
                    {specSummary}
                  </AppText>
                </View>
              ) : (
                <View style={styles.pendingStage}>
                  <View style={styles.proofSilhouette}>
                    <View style={styles.silhouettePhoto} />
                    <View style={styles.silhouetteLine} />
                    <View style={styles.silhouetteSubline} />
                  </View>
                  <AppText color={colors.textPrimary} style={styles.metaText} variant="metadata">
                    {specSummary}
                  </AppText>
                  <AppText color={colors.textSecondary} style={styles.pendingCopy} variant="support">
                    Generate a lossless PNG proof to inspect transparency before saving or sharing.
                  </AppText>
                </View>
              )}
            </View>

            {/* Compact 3-Row Hairline Print Spec Strip */}
            <View style={styles.specSheet}>
              <SpecRow
                disabled={isBusy}
                label="SIDE"
                onSelect={handleSelectSide}
                options={[
                  { id: 'front', text: 'Front', accessibilityLabel: 'Export front side' },
                  { id: 'back', text: 'Reverse', accessibilityLabel: 'Export reverse side' },
                ]}
                stacked={responsive.shouldStackControls}
                value={side}
              />
              <SpecRow
                disabled={isBusy}
                label="SCALE"
                onSelect={handleSelectQuality}
                options={[
                  {
                    id: 'standard',
                    text: '1080 px',
                    accessibilityLabel: 'Standard resolution, 1080 pixels wide',
                  },
                  {
                    id: 'high',
                    text: '2160 px',
                    accessibilityLabel: 'High resolution, 2160 pixels wide',
                  },
                ]}
                stacked={responsive.shouldStackControls}
                value={quality}
              />
              <SpecRow
                disabled={isBusy}
                label="MAT"
                onSelect={handleSelectBackground}
                options={[
                  {
                    id: 'transparent',
                    text: 'Transparent',
                    accessibilityLabel: 'Transparent PNG background',
                  },
                  {
                    id: 'opaque',
                    text: 'Dark Canvas',
                    accessibilityLabel: 'Dark opaque PNG background',
                  },
                ]}
                stacked={responsive.shouldStackControls}
                value={background}
              />
            </View>

            {side === 'front' && !hasOriginalPhoto ? (
              <View style={styles.warningStrip}>
                <AppText color={colors.error} variant="support">
                  Your original photograph is unavailable on device storage.
                </AppText>
                <Pressable
                  accessibilityLabel="Include photo unavailable placeholder in export"
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: allowMissingPlaceholder }}
                  onPress={() => setAllowMissingPlaceholder((prev) => !prev)}
                  style={styles.checkboxRow}
                >
                  <AppText color={colors.textPrimary} variant="support">
                    {allowMissingPlaceholder ? '☑' : '☐'} Export with “Photo unavailable” placeholder
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            {errorMessage ? (
              <AppText
                accessibilityLiveRegion="polite"
                color={colors.error}
                style={styles.feedbackText}
                variant="support"
              >
                {errorMessage}
              </AppText>
            ) : null}

            {statusMessage ? (
              <AppText
                accessibilityLiveRegion="polite"
                color={colors.success}
                style={styles.feedbackText}
                variant="support"
              >
                {statusMessage}
              </AppText>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            {exportResult ? (
              <View style={styles.readyActions}>
                <View style={responsive.shouldStackControls ? styles.readyColumn : styles.readyRow}>
                  <View style={responsive.shouldStackControls ? undefined : styles.halfAction}>
                    <PrimaryButton
                      label={lifecycle === 'saving' ? 'Saving…' : 'Save to Gallery'}
                      loading={lifecycle === 'saving'}
                      onPress={() => void handleSaveToGallery()}
                    />
                  </View>
                  <View style={responsive.shouldStackControls ? undefined : styles.halfAction}>
                    <ActionButton
                      accessibilityLabel="Share Ticket"
                      disabled={isBusy}
                      label={lifecycle === 'sharing' ? 'Opening…' : 'Share'}
                      loading={lifecycle === 'sharing'}
                      onPress={() => void handleShare()}
                      variant="secondary"
                    />
                  </View>
                </View>
                <ActionButton
                  accessibilityLabel="Regenerate Export"
                  disabled={isBusy}
                  label="Regenerate PNG"
                  onPress={() => void handleGenerate()}
                  variant="quiet"
                />
              </View>
            ) : (
              <PrimaryButton
                disabled={!surfaceReady || isBusy}
                label={isGenerating ? 'Rendering Proof…' : 'Generate PNG'}
                loading={isGenerating}
                onPress={() => void handleGenerate()}
              />
            )}
          </View>
        </View>

        {visible ? (
          <TicketExportSurface
            ref={surfaceRef}
            background={background}
            onReadyChange={setSurfaceReady}
            resolvedPhotoUri={resolvedPhotoUri}
            side={side}
            ticket={ticket}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.appBackground,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.screenPadding,
  },
  scrollContent: {
    gap: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  proofStage: {
    position: 'relative',
    minHeight: 248,
    backgroundColor: colors.studioMat,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofTick: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderColor: colors.border,
  },
  tickTL: {
    top: 8,
    left: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  tickTR: {
    top: 8,
    right: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  tickBL: {
    bottom: 8,
    left: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  tickBR: {
    bottom: 8,
    right: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  pendingStage: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  proofSilhouette: {
    width: 72,
    height: 98,
    padding: 8,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.appBackground,
    marginBottom: spacing.xs,
  },
  silhouettePhoto: {
    width: '100%',
    height: 40,
    backgroundColor: colors.secondaryBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  silhouetteLine: {
    width: '80%',
    height: 3,
    backgroundColor: colors.border,
  },
  silhouetteSubline: {
    width: '52%',
    height: 2,
    backgroundColor: colors.borderSubtle,
  },
  pendingCopy: {
    textAlign: 'center',
    maxWidth: 280,
  },
  resultStage: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.sm,
  },
  previewFrame: {
    width: '100%',
    maxHeight: 340,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  proofMetaStack: {
    alignItems: 'center',
    gap: 2,
  },
  metaText: {
    textAlign: 'center',
  },
  specSheet: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  specRow: {
    minHeight: layout.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  specRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    paddingTop: spacing.sm,
    gap: spacing.xxs,
  },
  specOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
  },
  specOptionsStacked: {
    width: '100%',
  },
  specOption: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.xxs,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
  specOptionActive: {
    borderBottomColor: colors.accent,
  },
  warningStrip: {
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(226, 123, 106, 0.35)',
    gap: spacing.xs,
  },
  checkboxRow: {
    minHeight: 40,
    justifyContent: 'center',
  },
  feedbackText: {
    textAlign: 'center',
  },
  footer: {
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  readyActions: {
    gap: spacing.xs,
  },
  readyRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  readyColumn: {
    gap: spacing.xs,
  },
  halfAction: {
    flex: 1,
  },
  pressed: {
    opacity: 0.72,
  },
});
