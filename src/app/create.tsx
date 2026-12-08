import { Camera, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { MomentDateTimeField } from '@/components/ticket/moment-datetime-picker';
import { TemplateMiniature } from '@/components/ticket/template-miniature';
import { TicketBack } from '@/components/ticket/ticket-back';
import { TicketPreviewModal } from '@/components/ticket/ticket-preview-modal';
import { createTicketRenderModelFromDraft } from '@/components/ticket/ticket-render-model';
import { TicketRenderer } from '@/components/ticket/ticket-renderer';
import { ActionButton } from '@/components/ui/action-button';
import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import { useAppSecurity } from '@/features/security/app-security-context';
import { useTicketDraft } from '@/features/ticket-draft/ticket-draft-context';
import { validateTicketDraft } from '@/features/ticket-draft/validate-ticket-draft';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';
import { stampCurrentLocation } from '@/services/locationStamp';
import { pickPhotoFromGallery, recoverPendingGalleryPhoto } from '@/services/photoPicker';
import { colors, fontFamilies, layout, radii, spacing } from '@/theme/tokens';
import { TICKET_CONSTRAINTS, type TicketTemplateType } from '@/types/ticket';

type StudioTab = 'photo' | 'print' | 'stamp' | 'reverse';

const STUDIO_TABS: readonly { readonly id: StudioTab; readonly label: string }[] = [
  { id: 'photo', label: 'Photo' },
  { id: 'print', label: 'Print' },
  { id: 'stamp', label: 'Stamp' },
  { id: 'reverse', label: 'Reverse' },
];

const TEMPLATE_OPTIONS: readonly {
  readonly id: TicketTemplateType;
  readonly label: string;
  readonly subtitle: string;
}[] = [
  {
    id: 'classic_stub',
    label: 'Classic Stub',
    subtitle: 'Cardstock Stub',
  },
  {
    id: 'thermal_receipt',
    label: 'Thermal Receipt',
    subtitle: 'Mono Thermal',
  },
];

export default function CreateScreen() {
  const router = useRouter();
  const responsive = useResponsiveLayout();
  const { runWithExternalActivityProtection } = useAppSecurity();
  const { goBack } = useArchiveNavigation();
  const {
    draft,
    resetDraft,
    setBackNote,
    setCaption,
    setLocationName,
    setMomentAt,
    setPhoto,
    setTemplateType,
    setTitle,
  } = useTicketDraft();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [activeTab, setActiveTab] = useState<StudioTab>(draft.photo ? 'print' : 'photo');
  const [isPickingGallery, setIsPickingGallery] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewSize, setPreviewSize] = useState<{
    readonly key: string;
    readonly height: number;
  } | null>(null);

  const [photoError, setPhotoError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [draftHint, setDraftHint] = useState<string | null>(null);
  const [locationNote, setLocationNote] = useState<{
    readonly message: string;
    readonly showSettings: boolean;
  } | null>(null);

  const ticketRenderModel = useMemo(() => createTicketRenderModelFromDraft(draft), [draft]);

  useEffect(() => {
    let cancelled = false;

    async function checkPendingGallery() {
      try {
        const recovered = await recoverPendingGalleryPhoto();
        if (recovered && !cancelled) {
          setPhoto(recovered);
          setPhotoError(null);
          setDraftHint(null);
        }
      } catch (error) {
        logStorageError('CreateScreen.recoverPendingGallery', error);
        if (!cancelled) {
          setPhotoError(getUserFacingStorageMessage(error));
        }
      }
    }

    void checkPendingGallery();
    return () => {
      cancelled = true;
    };
  }, [setPhoto]);

  const handleChooseFromGallery = useCallback(async () => {
    if (isPickingGallery) return;

    setIsPickingGallery(true);
    setPhotoError(null);
    setDraftHint(null);

    try {
      const result = await runWithExternalActivityProtection(() => pickPhotoFromGallery());
      if (result.status === 'selected') {
        setPhoto(result.photo);
        setActiveTab((current) => (current === 'photo' ? 'print' : current));
      }
    } catch (error) {
      logStorageError('CreateScreen.handleChooseFromGallery', error);
      setPhotoError(getUserFacingStorageMessage(error));
    } finally {
      setIsPickingGallery(false);
    }
  }, [isPickingGallery, runWithExternalActivityProtection, setPhoto]);

  const showCameraDeniedAlert = useCallback(() => {
    Alert.alert(
      'Camera Access Needed',
      'Camera access is required to take a photo. You can enable it in Settings or choose a photo from your gallery instead.',
      [
        {
          text: 'Open Settings',
          onPress: () => void runWithExternalActivityProtection(() => Linking.openSettings()),
        },
        { text: 'Choose from Gallery', onPress: () => void handleChooseFromGallery() },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  }, [handleChooseFromGallery, runWithExternalActivityProtection]);

  const handleTakePhoto = useCallback(async () => {
    setPhotoError(null);
    setDraftHint(null);

    try {
      const currentPermission = cameraPermission?.granted
        ? cameraPermission
        : await Camera.getCameraPermissionsAsync();

      if (currentPermission.granted) {
        router.navigate('/camera');
        return;
      }

      if (!currentPermission.canAskAgain) {
        showCameraDeniedAlert();
        return;
      }

      const result = await requestCameraPermission();
      if (result.granted) {
        router.navigate('/camera');
        return;
      }
      showCameraDeniedAlert();
    } catch (error) {
      logStorageError('CreateScreen.handleTakePhoto', error);
      setPhotoError('Unable to check camera permission right now.');
    }
  }, [cameraPermission, requestCameraPermission, router, showCameraDeniedAlert]);

  const handleStampLocation = useCallback(async () => {
    if (isLocating) return;

    setIsLocating(true);
    setLocationNote(null);

    try {
      const result = await stampCurrentLocation();
      if (result.status === 'resolved') {
        setLocationName(result.label);
      } else if (result.status === 'denied') {
        setLocationNote({
          message: result.message,
          showSettings: !result.canAskAgain,
        });
      } else {
        setLocationNote({
          message: result.message,
          showSettings: false,
        });
      }
    } finally {
      setIsLocating(false);
    }
  }, [isLocating, setLocationName]);

  const handleTitleChange = useCallback(
    (nextTitle: string) => {
      setTitle(nextTitle);
      if (
        titleError &&
        nextTitle.trim().length > 0 &&
        nextTitle.trim().length <= TICKET_CONSTRAINTS.titleMaxLength
      ) {
        setTitleError(null);
        setDraftHint(null);
      }
    },
    [setTitle, titleError]
  );

  const handleSelectTemplate = useCallback(
    (nextTemplate: TicketTemplateType) => {
      setTemplateType(nextTemplate);
      setTemplateError(null);
    },
    [setTemplateType]
  );

  const handleBack = useCallback(() => {
    const hasUnsavedContent =
      Boolean(draft.photo) ||
      draft.title.trim().length > 0 ||
      draft.caption.trim().length > 0 ||
      draft.locationName.trim().length > 0 ||
      draft.backNote.trim().length > 0;

    if (!hasUnsavedContent) {
      resetDraft();
      goBack();
      return;
    }

    Alert.alert(
      'Discard Draft?',
      'Your unsaved photograph and ticket details will be cleared.',
      [
        { text: 'Keep Editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            resetDraft();
            goBack();
          },
        },
      ]
    );
  }, [draft, goBack, resetDraft]);

  const handleContinueToSeal = useCallback(() => {
    const errors = validateTicketDraft(draft);
    setTemplateError(errors.template);
    setPhotoError(errors.photo);
    setTitleError(errors.title);

    if (errors.photo) {
      setActiveTab('photo');
      setDraftHint(errors.photo);
      return;
    }
    if (errors.title) {
      setActiveTab('print');
      setDraftHint(errors.title);
      return;
    }
    const other = errors.details ?? errors.template;
    if (other) {
      setDraftHint(other);
      return;
    }

    setDraftHint(null);
    router.navigate('/seal');
  }, [draft, router]);

  const draftValidation = useMemo(() => validateTicketDraft(draft), [draft]);
  const isDraftValid =
    !draftValidation.photo &&
    !draftValidation.title &&
    !draftValidation.template &&
    !draftValidation.details;

  const needsPhoto = Boolean(draftValidation.photo);
  const needsTitle = Boolean(draftValidation.title);

  const requirementHint = useMemo(() => {
    if (isDraftValid) return null;
    if (needsPhoto && needsTitle) return 'Add a photograph and moment title to seal.';
    if (needsPhoto) return 'Add a photograph to continue.';
    if (needsTitle) return draftValidation.title ?? 'Add a moment title to continue.';
    return draftValidation.details ?? draftValidation.template ?? null;
  }, [draftValidation.details, draftValidation.template, draftValidation.title, isDraftValid, needsPhoto, needsTitle]);

  const previewViewportHeight = responsive.isTablet
    ? Math.min(360, Math.max(260, Math.round(responsive.availableHeight * 0.44)))
    : responsive.isShortHeight
      ? Math.max(196, Math.round(responsive.availableHeight * 0.3))
      : Math.min(308, Math.max(236, Math.round(responsive.availableHeight * 0.34)));

  const stageColumnWidth = responsive.isTablet
    ? Math.floor((responsive.contentWidth - spacing.xl) / 2)
    : responsive.contentWidth;
  const maxStageInnerWidth = Math.max(200, stageColumnWidth - spacing.lg);
  const naturalTicketWidth = draft.templateType === 'thermal_receipt' ? 264 : 312;
  const previewKey = `${draft.templateType}:${activeTab === 'reverse' ? 'back' : 'front'}`;
  const measuredNaturalHeight = previewSize?.key === previewKey ? previewSize.height : 0;

  const widthFitScale = maxStageInnerWidth / naturalTicketWidth;
  const heightFitScale =
    measuredNaturalHeight > 0
      ? (previewViewportHeight - spacing.md) / measuredNaturalHeight
      : draft.templateType === 'thermal_receipt'
        ? 0.56
        : 0.54;
  const fitScale = Math.min(1, widthFitScale, heightFitScale);

  const stackTemplateCards = stageColumnWidth < 300 || responsive.isLargeFont;
  const scrollableTabs = responsive.isLargeFont || stageColumnWidth < 296;
  const stackPhotoActions = responsive.shouldStackControls && !responsive.isTablet;

  const handlePreviewLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.round(event.nativeEvent.layout.height);
      if (nextHeight <= 0) return;
      setPreviewSize((current) =>
        current?.key === previewKey && current.height === nextHeight
          ? current
          : { key: previewKey, height: nextHeight }
      );
    },
    [previewKey]
  );

  const footerMessage = draftHint ?? requirementHint;

  return (
    <AppScreen
      contentContainerStyle={styles.screenContent}
      fixedAction={
        <View style={styles.fixedActionStack}>
          {footerMessage ? (
            <AppText
              accessibilityLiveRegion="polite"
              color={draftHint ? colors.error : colors.textSecondary}
              style={styles.draftHintText}
              variant="support"
            >
              {footerMessage}
            </AppText>
          ) : null}
          <PrimaryButton
            disabled={!isDraftValid || isPickingGallery}
            label="Ready to Seal"
            onPress={handleContinueToSeal}
          />
        </View>
      }
      fixedHeader={
        <AppHeader
          backAccessibilityLabel="Return to Archive"
          eyebrow="PRINT STUDIO"
          onBack={handleBack}
          rightAction={
            <Pressable
              accessibilityLabel="Inspect full ticket proof"
              accessibilityRole="button"
              onPress={() => setIsPreviewOpen(true)}
              style={({ pressed }) => [styles.proofButton, pressed ? styles.pressed : undefined]}
            >
              <AppText color={colors.accent} variant="metadata">
                PROOF
              </AppText>
            </Pressable>
          }
          title="NEW MEMORY"
          variant="compact"
        />
      }
      keyboardAware
      scrollable
    >
      {/* Adaptive Workspace: Vertical on Phones, Side-by-Side on Tablet/Unfolded */}
      <View style={responsive.isTablet ? styles.tabletWorkspace : styles.phoneWorkspace}>
        {/* Print Bench Stage */}
        <View style={[styles.printBench, responsive.isTablet ? styles.tabletColumn : undefined]}>
          <View style={[styles.benchCorner, styles.benchTL]} />
          <View style={[styles.benchCorner, styles.benchTR]} />
          <View style={[styles.benchCorner, styles.benchBL]} />
          <View style={[styles.benchCorner, styles.benchBR]} />

          {/* Consistent-Height Proportionally Scaled Ticket Preview Viewport */}
          <Pressable
            accessibilityHint="Opens full-size scrollable ticket proof"
            accessibilityLabel="Live ticket preview. Tap to inspect full proof."
            accessibilityRole="button"
            onPress={() => setIsPreviewOpen(true)}
            style={[styles.previewViewport, { height: previewViewportHeight }]}
          >
            <View
              onLayout={handlePreviewLayout}
              style={[
                styles.previewScaler,
                {
                  width: naturalTicketWidth,
                  transform: [{ scale: fitScale }],
                },
              ]}
            >
              {activeTab === 'reverse' ? (
                <TicketBack
                  backNote={draft.backNote.trim() || null}
                  serialNumber={null}
                  templateType={draft.templateType}
                  validatedAt={null}
                  width={naturalTicketWidth}
                />
              ) : (
                <TicketRenderer model={ticketRenderModel} mode="preview" width={naturalTicketWidth} />
              )}
            </View>
          </Pressable>

          <AppText color={colors.textDisabled} style={styles.proofCaption} variant="metadata">
            {activeTab === 'reverse' ? 'REVERSE PROOF · TAP TO EXPAND' : 'TAP PREVIEW FOR FULL PROOF'}
          </AppText>

          {/* Balanced Two-Column Template Selector (stacks on ultra-narrow / extra-large font) */}
          <View
            accessibilityRole="radiogroup"
            style={[
              styles.templateGrid,
              stackTemplateCards ? styles.templateGridStacked : undefined,
            ]}
          >
            {TEMPLATE_OPTIONS.map((option) => {
              const selected = draft.templateType === option.id;
              return (
                <Pressable
                  key={option.id}
                  accessibilityLabel={`${option.label} template, ${option.subtitle}`}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => handleSelectTemplate(option.id)}
                  style={({ pressed }) => [
                    styles.templateCard,
                    stackTemplateCards ? styles.templateCardStacked : undefined,
                    selected ? styles.templateCardSelected : styles.templateCardUnselected,
                    pressed ? styles.pressed : undefined,
                  ]}
                >
                  <View
                    style={[
                      styles.selectionMark,
                      selected ? styles.selectionMarkActive : styles.selectionMarkIdle,
                    ]}
                  />

                  <View style={styles.miniatureStage}>
                    <TemplateMiniature templateType={option.id} />
                  </View>

                  <View style={styles.templateCopy}>
                    <AppText
                      color={selected ? colors.textPrimary : colors.textSecondary}
                      style={styles.templateTitle}
                    >
                      {option.label}
                    </AppText>
                    <AppText
                      color={selected ? colors.textSecondary : colors.textDisabled}
                      style={styles.templateSubtitle}
                    >
                      {option.subtitle}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {templateError ? (
            <AppText color={colors.error} style={styles.inlineError} variant="support">
              {templateError}
            </AppText>
          ) : null}
        </View>

        {/* Studio Workbench Column */}
        <View style={responsive.isTablet ? styles.tabletColumn : undefined}>
          {/* Studio Workbench Tabs */}
          {scrollableTabs ? (
            <ScrollView
              accessibilityRole="tablist"
              contentContainerStyle={styles.workbenchTabsScrollContent}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.workbenchTabs, responsive.isTablet ? styles.workbenchTabsTablet : undefined]}
            >
              {STUDIO_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                const showDot =
                  (tab.id === 'photo' && needsPhoto) || (tab.id === 'print' && needsTitle);
                return (
                  <Pressable
                    key={tab.id}
                    accessibilityLabel={`${tab.label} controls${showDot ? ', required' : ''}`}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setActiveTab(tab.id)}
                    style={({ pressed }) => [
                      styles.workbenchTabScrollable,
                      selected ? styles.workbenchTabActive : undefined,
                      pressed ? styles.pressed : undefined,
                    ]}
                  >
                    <View style={styles.tabLabelRow}>
                      <AppText
                        color={selected ? colors.textPrimary : colors.textSecondary}
                        style={styles.tabLabelText}
                      >
                        {tab.label.toUpperCase()}
                      </AppText>
                      {showDot ? <View style={styles.requiredDot} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View
              accessibilityRole="tablist"
              style={[
                styles.workbenchTabs,
                responsive.isTablet ? styles.workbenchTabsTablet : undefined,
              ]}
            >
              {STUDIO_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                const showDot =
                  (tab.id === 'photo' && needsPhoto) || (tab.id === 'print' && needsTitle);
                return (
                  <Pressable
                    key={tab.id}
                    accessibilityLabel={`${tab.label} controls${showDot ? ', required' : ''}`}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setActiveTab(tab.id)}
                    style={({ pressed }) => [
                      styles.workbenchTab,
                      selected ? styles.workbenchTabActive : undefined,
                      pressed ? styles.pressed : undefined,
                    ]}
                  >
                    <View style={styles.tabLabelRow}>
                      <AppText
                        color={selected ? colors.textPrimary : colors.textSecondary}
                        style={styles.tabLabelText}
                      >
                        {tab.label.toUpperCase()}
                      </AppText>
                      {showDot ? <View style={styles.requiredDot} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Contextual Workbench Body */}
          <View style={styles.workbenchBody}>
            {activeTab === 'photo' ? (
              <View style={styles.panelStack}>
                <AppText color={colors.textSecondary} variant="support">
                  {draft.photo
                    ? `${draft.photo.source === 'camera' ? 'Captured' : 'Selected'} · ${draft.photo.width} × ${draft.photo.height} px`
                    : 'Select a photograph to mount onto the ticket paper.'}
                </AppText>

                <View style={stackPhotoActions ? styles.photoColumn : styles.photoRow}>
                  <View style={stackPhotoActions ? undefined : styles.flexButton}>
                    <ActionButton
                      disabled={isPickingGallery}
                      label={draft.photo?.source === 'camera' ? 'Retake Photo' : 'Take Photo'}
                      onPress={() => void handleTakePhoto()}
                      variant={draft.photo ? 'secondary' : 'primary'}
                    />
                  </View>
                  <View style={stackPhotoActions ? undefined : styles.flexButton}>
                    <ActionButton
                      disabled={isPickingGallery}
                      label={
                        isPickingGallery
                          ? 'Opening…'
                          : draft.photo
                            ? 'Change Photo'
                            : 'Photo Library'
                      }
                      loading={isPickingGallery}
                      onPress={() => void handleChooseFromGallery()}
                      variant="secondary"
                    />
                  </View>
                </View>

                {photoError ? (
                  <AppText accessibilityLiveRegion="polite" color={colors.error} variant="support">
                    {photoError}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            {activeTab === 'print' ? (
              <View style={styles.panelStack}>
                <TextField
                  autoCapitalize="sentences"
                  error={titleError ?? undefined}
                  label="Moment Title"
                  maxLength={TICKET_CONSTRAINTS.titleMaxLength}
                  onChangeText={handleTitleChange}
                  placeholder="Coffee After the Rain"
                  showCharacterCount
                  value={draft.title}
                />

                <TextField
                  autoCapitalize="sentences"
                  label="Caption"
                  maxLength={TICKET_CONSTRAINTS.captionMaxLength}
                  multiline
                  onChangeText={setCaption}
                  placeholder="A quiet afternoon worth remembering."
                  showCharacterCount
                  value={draft.caption}
                />
              </View>
            ) : null}

            {activeTab === 'stamp' ? (
              <View style={styles.panelStack}>
                <MomentDateTimeField momentAt={draft.momentAt} onChangeMomentAt={setMomentAt} />

                <View style={styles.locationBlock}>
                  <TextField
                    autoCapitalize="words"
                    label="Location"
                    maxLength={100}
                    onChangeText={(value) => {
                      setLocationName(value);
                      if (locationNote) setLocationNote(null);
                    }}
                    placeholder="City or venue"
                    value={draft.locationName}
                  />

                  <View style={styles.locationActions}>
                    <Pressable
                      accessibilityLabel="Use Current Location"
                      accessibilityRole="button"
                      accessibilityState={{ busy: isLocating }}
                      disabled={isLocating}
                      onPress={() => void handleStampLocation()}
                      style={({ pressed }) => [
                        styles.locationAction,
                        pressed && !isLocating ? styles.pressed : undefined,
                      ]}
                    >
                      {isLocating ? <ActivityIndicator color={colors.accent} size="small" /> : null}
                      <AppText color={colors.accent} variant="metadata">
                        {isLocating ? 'LOCATING…' : '◎ USE CURRENT LOCATION'}
                      </AppText>
                    </Pressable>

                    {locationNote?.showSettings ? (
                      <Pressable
                        accessibilityLabel="Open app settings for location permission"
                        accessibilityRole="button"
                        onPress={() => void Linking.openSettings()}
                        style={styles.locationAction}
                      >
                        <AppText color={colors.textPrimary} variant="metadata">
                          OPEN SETTINGS
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>

                  {locationNote ? (
                    <AppText color={colors.textSecondary} variant="support">
                      {locationNote.message}
                    </AppText>
                  ) : (
                    <AppText color={colors.textDisabled} variant="support">
                      Automatic place names may use your device&apos;s location services. You can enter a location manually instead.
                    </AppText>
                  )}
                </View>
              </View>
            ) : null}

            {activeTab === 'reverse' ? (
              <View style={styles.panelStack}>
                <TextField
                  autoCapitalize="sentences"
                  label="Private Back Note"
                  maxLength={280}
                  multiline
                  onChangeText={setBackNote}
                  placeholder="A note for the reverse side of this ticket (kept off the front)."
                  showCharacterCount
                  value={draft.backNote}
                />
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <TicketPreviewModal
        model={ticketRenderModel}
        onClose={() => setIsPreviewOpen(false)}
        visible={isPreviewOpen}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingBottom: spacing.xxl,
  },
  proofButton: {
    minHeight: 40,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  phoneWorkspace: {
    width: '100%',
  },
  tabletWorkspace: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xl,
    marginTop: spacing.sm,
  },
  tabletColumn: {
    flex: 1,
    minWidth: 0,
    marginTop: 0,
  },
  printBench: {
    position: 'relative',
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.studioMat,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    gap: spacing.sm,
  },
  benchCorner: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderColor: colors.border,
  },
  benchTL: { top: -1, left: -1, borderTopWidth: 1, borderLeftWidth: 1 },
  benchTR: { top: -1, right: -1, borderTopWidth: 1, borderRightWidth: 1 },
  benchBL: { bottom: -1, left: -1, borderBottomWidth: 1, borderLeftWidth: 1 },
  benchBR: { bottom: -1, right: -1, borderBottomWidth: 1, borderRightWidth: 1 },
  previewViewport: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  previewScaler: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofCaption: {
    fontSize: 9,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  templateGrid: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  templateGridStacked: {
    flexDirection: 'column',
  },
  templateCard: {
    position: 'relative',
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs + 2,
    borderWidth: 1,
    borderRadius: radii.small,
  },
  templateCardStacked: {
    flex: 0,
    width: '100%',
  },
  templateCardSelected: {
    backgroundColor: 'rgba(215, 106, 82, 0.08)',
    borderColor: colors.accent,
  },
  templateCardUnselected: {
    backgroundColor: '#131317',
    borderColor: colors.border,
  },
  selectionMark: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 6,
    height: 6,
    borderWidth: 1,
  },
  selectionMarkActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  selectionMarkIdle: {
    borderColor: colors.border,
    backgroundColor: 'transparent',
  },
  miniatureStage: {
    width: '100%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateCopy: {
    width: '100%',
    alignItems: 'center',
    gap: 2,
  },
  templateTitle: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  templateSubtitle: {
    fontFamily: fontFamilies.mono,
    fontSize: 9.5,
    lineHeight: 15,
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  inlineError: {
    textAlign: 'center',
  },
  workbenchTabs: {
    flexDirection: 'row',
    marginTop: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  workbenchTabsTablet: {
    marginTop: 0,
  },
  workbenchTabsScrollContent: {
    flexGrow: 1,
    flexDirection: 'row',
  },
  workbenchTab: {
    flex: 1,
    minHeight: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
  workbenchTabScrollable: {
    minHeight: layout.touchTarget,
    minWidth: 82,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
  workbenchTabActive: {
    borderBottomColor: colors.accent,
  },
  tabLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabLabelText: {
    fontFamily: fontFamilies.monoMedium,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.9,
  },
  requiredDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.accent,
  },
  workbenchBody: {
    paddingTop: spacing.lg,
  },
  panelStack: {
    gap: spacing.lg,
  },
  photoRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  photoColumn: {
    flexDirection: 'column',
    gap: spacing.sm,
  },
  flexButton: {
    flex: 1,
  },
  locationBlock: {
    gap: spacing.xs,
  },
  locationActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  locationAction: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  fixedActionStack: {
    gap: spacing.xs,
  },
  draftHintText: {
    textAlign: 'center',
  },
});
