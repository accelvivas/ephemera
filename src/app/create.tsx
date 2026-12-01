import { useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextField } from '@/components/ui/text-field';
import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import { useTicketDraft } from '@/features/ticket-draft/ticket-draft-context';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';
import { pickPhotoFromGallery, recoverPendingGalleryPhoto } from '@/services/photoPicker';
import { colors, layout, radii, spacing } from '@/theme/tokens';
import { TICKET_CONSTRAINTS } from '@/types/ticket';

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
  const [photoError, setPhotoError] = useState<string | null>(null);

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

  const handleBack = useCallback(() => {
    resetDraft();
    goBack();
  }, [goBack, resetDraft]);

  const isReadyToSeal = Boolean(draft.photo) && draft.title.trim().length > 0;

  return (
    <AppScreen
      contentContainerStyle={styles.screenContent}
      fixedAction={
        <PrimaryButton
          disabled={!isReadyToSeal}
          label="Ready to Seal"
          onPress={() => router.navigate('/seal')}
        />
      }
      keyboardAware
      scrollable
    >
      <AppHeader
        backAccessibilityLabel="Return to Archive"
        eyebrow="STEP 01 / COMPOSE"
        onBack={handleBack}
        title="NEW MEMORY"
      />

      <View style={styles.intro}>
        <AppText accessibilityRole="header" variant="pageHeading">
          Shape the moment.
        </AppText>
        <AppText color={colors.textSecondary} style={styles.introCopy} variant="body">
          Begin with a photograph, then choose the paper form it will keep.
        </AppText>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <AppText variant="sectionHeading">Photograph</AppText>
          <AppText color={colors.textSecondary} variant="support">
            {draft.photo
              ? 'Stored privately in this draft until you seal the ticket.'
              : 'Capture a moment or choose a photograph from your device.'}
          </AppText>
        </View>

        {draft.photo ? (
          <View style={styles.photoPreviewCard}>
            <View style={styles.photoPreviewFrame}>
              <Image
                accessibilityLabel="Selected memory photograph"
                resizeMode="cover"
                source={{ uri: draft.photo.uri }}
                style={styles.photoPreviewImage}
              />
            </View>

            <View style={styles.photoMetaRow}>
              <AppText color={colors.textSecondary} variant="metadata">
                {draft.photo.source === 'camera' ? 'CAMERA CAPTURE' : 'GALLERY SELECTION'}
              </AppText>
              <AppText color={colors.textSecondary} variant="metadata">
                {draft.photo.width} × {draft.photo.height}
              </AppText>
            </View>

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
          <AppText color={colors.error} style={styles.photoErrorText} variant="support">
            {photoError}
          </AppText>
        ) : null}
      </View>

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
            onPress={() => setTemplateType('classic_stub')}
            selected={draft.templateType === 'classic_stub'}
          />
          <TemplateOption
            description="Quiet thermal keepsake"
            label="Thermal Receipt"
            onPress={() => setTemplateType('thermal_receipt')}
            selected={draft.templateType === 'thermal_receipt'}
          />
        </View>
      </View>

      <View style={[styles.section, styles.fields]}>
        <View style={styles.sectionHeading}>
          <AppText variant="sectionHeading">Memory details</AppText>
          <AppText color={colors.textSecondary} variant="support">
            {isReadyToSeal
              ? 'Photo and title are ready. Ticket rendering and sealing arrive in later phases.'
              : 'Add a photograph and a moment title to prepare this draft.'}
          </AppText>
        </View>
        <TextField
          autoCapitalize="sentences"
          label="Moment Title"
          maxLength={TICKET_CONSTRAINTS.titleMaxLength}
          onChangeText={setTitle}
          placeholder="A name for this moment"
          showCharacterCount
          value={draft.title}
        />
        <TextField
          autoCapitalize="sentences"
          label="Caption"
          maxLength={TICKET_CONSTRAINTS.captionMaxLength}
          multiline
          onChangeText={setCaption}
          placeholder="What do you want to remember?"
          showCharacterCount
          value={draft.caption}
        />
        <TextField
          autoCapitalize="words"
          label="Location"
          maxLength={100}
          onChangeText={setLocationName}
          placeholder="Where it happened"
          value={draft.locationName}
        />
        <TextField
          label="Date and Time"
          maxLength={80}
          onChangeText={setMomentAt}
          placeholder="When it happened"
          value={draft.momentAt}
        />
        <TextField
          autoCapitalize="sentences"
          label="Back Note"
          maxLength={280}
          multiline
          onChangeText={setBackNote}
          placeholder="A private note for the reverse"
          showCharacterCount
          value={draft.backNote}
        />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingBottom: spacing.xxxl,
  },
  intro: {
    marginTop: spacing.lg,
  },
  introCopy: {
    maxWidth: 460,
    marginTop: spacing.xs,
  },
  section: {
    marginTop: spacing.xxxl,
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
    minHeight: 128,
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
  photoPreviewCard: {
    padding: spacing.sm,
    backgroundColor: colors.secondaryBackground,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    gap: spacing.sm,
  },
  photoPreviewFrame: {
    width: '100%',
    aspectRatio: 4 / 3,
    overflow: 'hidden',
    borderRadius: radii.small,
    backgroundColor: colors.elevatedBackground,
  },
  photoPreviewImage: {
    width: '100%',
    height: '100%',
  },
  photoMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
    backgroundColor: colors.elevatedBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radii.small,
  },
  photoActionDisabled: {
    opacity: 0.5,
  },
  photoErrorText: {
    marginTop: spacing.xs,
  },
  templateOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  templateOption: {
    minWidth: 140,
    minHeight: 112,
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
});
