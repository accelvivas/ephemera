import { useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { ClassicTicket } from '@/components/ticket/classic-ticket';
import { MomentDateTimeField } from '@/components/ticket/moment-datetime-picker';
import { TicketPreviewModal } from '@/components/ticket/ticket-preview-modal';
import { createTicketRenderModelFromDraft } from '@/components/ticket/ticket-render-model';
import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import { useTicketDraft } from '@/features/ticket-draft/ticket-draft-context';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';
import { stampCurrentLocation } from '@/services/locationStamp';
import { pickPhotoFromGallery, recoverPendingGalleryPhoto } from '@/services/photoPicker';
import { colors, layout, radii, spacing } from '@/theme/tokens';
import { TICKET_CONSTRAINTS } from '@/types/ticket';
import { isValidMomentTimestamp } from '@/utils/moment-timestamp';

interface TemplateOptionProps {
  description: string;
  label: string;
  onPress: () => void;
  selected: boolean;
}

function TemplateOption({ description, label, onPress, selected }: TemplateOptionProps) {
  return (
    <Pressable
      accessibilityLabel={`${label} ticket template`}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.templateOption,
        selected ? styles.templateSelected : undefined,
        pressed ? styles.optionPressed : undefined,
      ]}
    >
      <View style={[styles.radio, selected ? styles.radioSelected : undefined]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
      <View style={styles.optionCopy}>
        <AppText variant="sectionHeading">{label}</AppText>
        <AppText color={colors.textSecondary} variant="support">
          {description}
        </AppText>
      </View>
    </Pressable>
  );
}

interface PhotoOptionProps {
  disabled?: boolean;
  glyph: string;
  label: string;
  loading?: boolean;
  onPress: () => void;
}

function PhotoOption({
  disabled = false,
  glyph,
  label,
  loading = false,
  onPress,
}: PhotoOptionProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.photoOption,
        pressed && !disabled && !loading ? styles.optionPressed : undefined,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.accent} size="small" />
      ) : (
        <AppText color={colors.textPrimary} style={styles.photoGlyph}>
          {glyph}
        </AppText>
      )}
      <AppText color={colors.textPrimary} variant="button">
        {loading ? 'Opening...' : label}
      </AppText>
    </Pressable>
  );
}

interface PhotoActionChipProps {
  disabled?: boolean;
  label: string;
  onPress: () => void;
}

function PhotoActionChip({ disabled = false, label, onPress }: PhotoActionChipProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.photoActionChip,
        pressed && !disabled ? styles.optionPressed : undefined,
        disabled ? styles.photoActionDisabled : undefined,
      ]}
    >
      <AppText color={disabled ? colors.textDisabled : colors.textPrimary} variant="button">
        {label}
      </AppText>
    </Pressable>
  );
}

export default function CreateScreen() {
  const router = useRouter();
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

  const [isPickingGallery, setIsPickingGallery] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const [photoError, setPhotoError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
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
    if (isPickingGallery) {
      return;
    }

    setIsPickingGallery(true);
    setPhotoError(null);

    try {
      const result = await pickPhotoFromGallery();
      if (result.status === 'selected') {
        setPhoto(result.photo);
      }
    } catch (error) {
      logStorageError('CreateScreen.handleChooseFromGallery', error);
      setPhotoError(getUserFacingStorageMessage(error));
    } finally {
      setIsPickingGallery(false);
    }
  }, [isPickingGallery, setPhoto]);

  const showCameraDeniedAlert = useCallback(() => {
    Alert.alert(
      'Camera Access Needed',
      'Camera access is required to take a photo. You can enable it in Settings or choose a photo from your gallery instead.',
      [
        { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        { text: 'Choose from Gallery', onPress: () => void handleChooseFromGallery() },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  }, [handleChooseFromGallery]);

  const handleTakePhoto = useCallback(async () => {
    setPhotoError(null);

    if (cameraPermission?.granted) {
      router.navigate('/camera');
      return;
    }

    if (cameraPermission && !cameraPermission.canAskAgain) {
      showCameraDeniedAlert();
      return;
    }

    try {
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
    if (isLocating) {
      return;
    }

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
      if (titleError && nextTitle.trim().length > 0 && nextTitle.trim().length <= TICKET_CONSTRAINTS.titleMaxLength) {
        setTitleError(null);
      }
    },
    [setTitle, titleError]
  );

  const handleSelectTemplate = useCallback(
    (nextTemplate: 'classic_stub' | 'thermal_receipt') => {
      setTemplateType(nextTemplate);
      if (nextTemplate === 'classic_stub') {
        setTemplateError(null);
      }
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
    let valid = true;

    if (draft.templateType !== 'classic_stub') {
      setTemplateError('Thermal Receipt arrives in Phase 06. Select Classic Stub to continue.');
      valid = false;
    } else {
      setTemplateError(null);
    }

    if (!draft.photo) {
      setPhotoError('Add a photo to continue.');
      valid = false;
    } else {
      setPhotoError(null);
    }

    const trimmedTitle = draft.title.trim();
    if (trimmedTitle.length === 0) {
      setTitleError('Enter a moment title.');
      valid = false;
    } else if (trimmedTitle.length > TICKET_CONSTRAINTS.titleMaxLength) {
      setTitleError(`Maximum ${TICKET_CONSTRAINTS.titleMaxLength} characters.`);
      valid = false;
    } else {
      setTitleError(null);
    }

    if (!isValidMomentTimestamp(draft.momentAt)) {
      setMomentAt(new Date().toISOString());
    }

    if (!valid) {
      return;
    }

    router.navigate('/seal');
  }, [draft.momentAt, draft.photo, draft.templateType, draft.title, router, setMomentAt]);

  const isClassicSelected = draft.templateType === 'classic_stub';

  return (
    <AppScreen
      contentContainerStyle={styles.screenContent}
      fixedAction={
        <View style={styles.fixedActionRow}>
          {isClassicSelected ? (
            <Pressable
              accessibilityLabel="Preview Ticket"
              accessibilityRole="button"
              onPress={() => setIsPreviewOpen(true)}
              style={({ pressed }) => [
                styles.previewShortcutButton,
                pressed ? styles.optionPressed : undefined,
              ]}
            >
              <AppText variant="button">Preview Ticket</AppText>
            </Pressable>
          ) : null}
          <View style={styles.primaryActionWrap}>
            <PrimaryButton label="Ready to Seal" onPress={handleContinueToSeal} />
          </View>
        </View>
      }
      keyboardAware
      scrollable
    >
      <AppHeader
        backAccessibilityLabel="Return to Archive"
        eyebrow="STEP 01 / STUDIO"
        onBack={handleBack}
        rightAction={
          isClassicSelected ? (
            <Pressable
              accessibilityLabel="Open full ticket preview"
              accessibilityRole="button"
              onPress={() => setIsPreviewOpen(true)}
              style={({ pressed }) => [
                styles.headerPreviewPill,
                pressed ? styles.optionPressed : undefined,
              ]}
            >
              <AppText color={colors.accent} variant="metadata">
                PREVIEW
              </AppText>
            </Pressable>
          ) : undefined
        }
        title="NEW MEMORY"
      />

      <View style={styles.intro}>
        <AppText accessibilityRole="header" variant="pageHeading">
          Shape the moment.
        </AppText>
        <AppText color={colors.textSecondary} style={styles.introCopy} variant="body">
          Compose your ticket below. Every change updates the printed stub in real time.
        </AppText>
      </View>

      {/* Live Ticket Preview */}
      <View style={styles.previewSection}>
        {isClassicSelected ? (
          <ClassicTicket model={ticketRenderModel} mode="preview" />
        ) : (
          <View style={styles.unavailableTemplateCard}>
            <AppText color={colors.accent} variant="metadata">
              THERMAL RECEIPT / PHASE 06
            </AppText>
            <AppText variant="pageHeading">Thermal Receipt arrives next.</AppText>
            <AppText color={colors.textSecondary} style={styles.unavailableCopy} variant="body">
              The Thermal Receipt renderer is scheduled for Phase 06. Switch back to Classic Stub
              to preview and customize your ticket now.
            </AppText>
            <View style={styles.unavailableAction}>
              <PhotoActionChip
                label="Use Classic Stub"
                onPress={() => handleSelectTemplate('classic_stub')}
              />
            </View>
          </View>
        )}
      </View>

      {/* Template Selection */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <AppText variant="sectionHeading">Ticket form</AppText>
          <AppText color={colors.textSecondary} variant="support">
            Select the physical character of this memory.
          </AppText>
        </View>
        <View accessibilityRole="radiogroup" style={styles.templateOptions}>
          <TemplateOption
            description="Cinema and event stub"
            label="Classic Stub"
            onPress={() => handleSelectTemplate('classic_stub')}
            selected={draft.templateType === 'classic_stub'}
          />
          <TemplateOption
            description="Thermal keepsake · Phase 06"
            label="Thermal Receipt"
            onPress={() => handleSelectTemplate('thermal_receipt')}
            selected={draft.templateType === 'thermal_receipt'}
          />
        </View>
        {templateError ? (
          <AppText accessibilityLiveRegion="polite" color={colors.error} style={styles.fieldErrorText} variant="support">
            {templateError}
          </AppText>
        ) : null}
      </View>

      {/* Photograph Controls */}
      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <AppText variant="sectionHeading">Photograph</AppText>
          <AppText color={colors.textSecondary} variant="support">
            {draft.photo
              ? `${draft.photo.source === 'camera' ? 'Captured' : 'Selected'} (${draft.photo.width} × ${draft.photo.height}). Stored in this draft until sealed.`
              : 'Capture a moment or choose a photograph from your device.'}
          </AppText>
        </View>

        {draft.photo ? (
          <View style={styles.photoActionsRow}>
            {draft.photo.source === 'camera' ? (
              <>
                <PhotoActionChip
                  disabled={isPickingGallery}
                  label="Retake Photo"
                  onPress={() => void handleTakePhoto()}
                />
                <PhotoActionChip
                  disabled={isPickingGallery}
                  label={isPickingGallery ? 'Opening Gallery...' : 'Choose Another Photo'}
                  onPress={() => void handleChooseFromGallery()}
                />
              </>
            ) : (
              <>
                <PhotoActionChip
                  disabled={isPickingGallery}
                  label={isPickingGallery ? 'Opening Gallery...' : 'Change Photo'}
                  onPress={() => void handleChooseFromGallery()}
                />
                <PhotoActionChip
                  disabled={isPickingGallery}
                  label="Take Photo"
                  onPress={() => void handleTakePhoto()}
                />
              </>
            )}
          </View>
        ) : (
          <View style={styles.photoOptions}>
            <PhotoOption
              disabled={isPickingGallery}
              glyph="◎"
              label="Take Photo"
              onPress={() => void handleTakePhoto()}
            />
            <PhotoOption
              glyph="▧"
              label="Choose from Gallery"
              loading={isPickingGallery}
              onPress={() => void handleChooseFromGallery()}
            />
          </View>
        )}

        {photoError ? (
          <AppText accessibilityLiveRegion="polite" color={colors.error} style={styles.fieldErrorText} variant="support">
            {photoError}
          </AppText>
        ) : null}
      </View>

      {/* Memory Details */}
      <View style={[styles.section, styles.fields]}>
        <View style={styles.sectionHeading}>
          <AppText variant="sectionHeading">Memory details</AppText>
          <AppText color={colors.textSecondary} variant="support">
            Printed on the face of your ticket, with an optional private note for the reverse.
          </AppText>
        </View>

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

        <MomentDateTimeField momentAt={draft.momentAt} onChangeMomentAt={setMomentAt} />

        <View style={styles.locationBlock}>
          <TextField
            autoCapitalize="words"
            label="Location"
            maxLength={100}
            onChangeText={(value) => {
              setLocationName(value);
              if (locationNote) {
                setLocationNote(null);
              }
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
                styles.locationButton,
                pressed && !isLocating ? styles.optionPressed : undefined,
              ]}
            >
              {isLocating ? (
                <ActivityIndicator color={colors.accent} size="small" />
              ) : null}
              <AppText color={colors.accent} variant="metadata">
                {isLocating ? 'STAMPING LOCATION...' : '◎ USE CURRENT LOCATION'}
              </AppText>
            </Pressable>

            {locationNote?.showSettings ? (
              <Pressable
                accessibilityLabel="Open app settings for location permission"
                accessibilityRole="button"
                onPress={() => void Linking.openSettings()}
                style={({ pressed }) => [styles.settingsLink, pressed ? styles.optionPressed : undefined]}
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
          ) : null}
        </View>

        <TextField
          autoCapitalize="sentences"
          label="Back Note"
          maxLength={280}
          multiline
          onChangeText={setBackNote}
          placeholder="A private note for the reverse (not printed on front)"
          showCharacterCount
          value={draft.backNote}
        />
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
    paddingBottom: spacing.xxxl,
  },
  headerPreviewPill: {
    minHeight: 34,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondaryBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radii.pill,
  },
  intro: {
    marginTop: spacing.md,
  },
  introCopy: {
    maxWidth: 460,
    marginTop: spacing.xs,
  },
  previewSection: {
    marginTop: spacing.xl,
    alignItems: 'center',
  },
  unavailableTemplateCard: {
    width: '100%',
    padding: spacing.lg,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    gap: spacing.xs,
  },
  unavailableCopy: {
    marginTop: spacing.xxs,
  },
  unavailableAction: {
    marginTop: spacing.sm,
    flexDirection: 'row',
  },
  section: {
    marginTop: spacing.xxl,
  },
  sectionHeading: {
    gap: spacing.xxs,
    marginBottom: spacing.md,
  },
  photoOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  photoOption: {
    minWidth: 140,
    minHeight: 112,
    flexBasis: 140,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
  photoGlyph: {
    fontSize: 28,
    lineHeight: 32,
  },
  photoActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  photoActionChip: {
    minHeight: layout.touchTarget,
    flexGrow: 1,
    flexBasis: 140,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
  photoActionDisabled: {
    opacity: 0.5,
  },
  fieldErrorText: {
    marginTop: spacing.xs,
  },
  templateOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  templateOption: {
    minWidth: 140,
    minHeight: 104,
    flexBasis: 140,
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
  templateSelected: {
    backgroundColor: colors.elevatedBackground,
    borderColor: colors.accent,
  },
  optionPressed: {
    opacity: 0.8,
  },
  optionCopy: {
    flex: 1,
    gap: spacing.xxs,
  },
  radio: {
    width: 18,
    height: 18,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.textDisabled,
  },
  radioSelected: {
    borderColor: colors.accent,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  fields: {
    gap: spacing.lg,
  },
  locationBlock: {
    gap: spacing.xs,
  },
  locationActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  locationButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.secondaryBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
  settingsLink: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  fixedActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  previewShortcutButton: {
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
  primaryActionWrap: {
    flex: 1,
  },
});
