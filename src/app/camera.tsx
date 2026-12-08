import {
  Camera,
  CameraView,
  useCameraPermissions,
  type CameraType,
  type FlashMode,
  type PermissionResponse,
} from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/action-button';
import { AppHeader } from '@/components/ui/app-header';
import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/icon-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import { useAppSecurity } from '@/features/security/app-security-context';
import { useTicketDraftActions } from '@/features/ticket-draft/ticket-draft-context';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';
import { preparePhotoDraft } from '@/services/photoPreparation';
import { pickPhotoFromGallery } from '@/services/photoPicker';
import { colors, layout, radii, spacing } from '@/theme/tokens';

const FLASH_SEQUENCE: readonly FlashMode[] = ['off', 'on', 'auto'];

const FLASH_LABELS: Record<FlashMode, string> = {
  off: 'FLASH OFF',
  on: 'FLASH ON',
  auto: 'FLASH AUTO',
  screen: 'FLASH SCREEN',
};

export default function CameraScreen() {
  const router = useRouter();
  const responsive = useResponsiveLayout();
  const { runWithExternalActivityProtection } = useAppSecurity();
  const { goBack } = useArchiveNavigation();
  const { setPhoto } = useTicketDraftActions();
  const [hookPermission, requestPermission] = useCameraPermissions();
  const [refreshedPermission, setRefreshedPermission] = useState<PermissionResponse | null>(null);
  const permission = refreshedPermission ?? hookPermission;

  const cameraRef = useRef<CameraView | null>(null);
  const isMountedRef = useRef(true);
  const captureLockRef = useRef(false);

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [isFocused, setIsFocused] = useState(true);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isPickingGallery, setIsPickingGallery] = useState(false);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refreshCameraPermission = useCallback(async () => {
    try {
      const latest = await Camera.getCameraPermissionsAsync();
      if (isMountedRef.current) {
        setRefreshedPermission(latest);
      }
    } catch {
      // Keep last known permission state if query fails.
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const active = nextState === 'active';
      setIsAppActive(active);
      if (active) {
        void refreshCameraPermission();
      } else {
        setIsCameraReady(false);
        captureLockRef.current = false;
        setIsCapturing(false);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [refreshCameraPermission]);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      setErrorMessage(null);
      void refreshCameraPermission();
      return () => {
        setIsFocused(false);
        setIsCameraReady(false);
        captureLockRef.current = false;
      };
    }, [refreshCameraPermission])
  );

  const returnToCustomizer = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/create');
  }, [router]);

  const handleToggleFacing = useCallback(() => {
    if (isCapturing) {
      return;
    }
    setErrorMessage(null);
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
  }, [isCapturing]);

  const handleCycleFlash = useCallback(() => {
    setFlash((current) => {
      const index = FLASH_SEQUENCE.indexOf(current);
      return FLASH_SEQUENCE[(index + 1) % FLASH_SEQUENCE.length] ?? 'off';
    });
  }, []);

  const handleCameraReady = useCallback(() => {
    if (isMountedRef.current) {
      setIsCameraReady(true);
    }
  }, []);

  const handleMountError = useCallback(() => {
    if (isMountedRef.current) {
      setIsCameraReady(false);
      setErrorMessage('Camera preview could not be started on this device.');
    }
  }, []);

  const handleCapture = useCallback(async () => {
    if (captureLockRef.current || !cameraRef.current || !isCameraReady || !isFocused || !isAppActive) {
      return;
    }

    captureLockRef.current = true;
    setIsCapturing(true);
    setErrorMessage(null);

    try {
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: false,
        skipProcessing: false,
      });

      if (!picture?.uri) {
        throw new Error('Captured photo did not produce an image URI.');
      }

      const photoDraft = await preparePhotoDraft({
        uri: picture.uri,
        width: picture.width,
        height: picture.height,
        source: 'camera',
      });

      if (!isMountedRef.current) {
        return;
      }

      setPhoto(photoDraft);
      returnToCustomizer();
    } catch (error) {
      logStorageError('CameraScreen.handleCapture', error);
      if (isMountedRef.current) {
        setErrorMessage(
          getUserFacingStorageMessage(error) || 'Unable to capture photograph. Please try again.'
        );
      }
    } finally {
      captureLockRef.current = false;
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }
  }, [isAppActive, isCameraReady, isFocused, returnToCustomizer, setPhoto]);

  const handleChooseFromGallery = useCallback(async () => {
    if (isPickingGallery) {
      return;
    }

    setIsPickingGallery(true);
    setErrorMessage(null);

    try {
      const result = await runWithExternalActivityProtection(() => pickPhotoFromGallery());
      if (result.status === 'selected' && isMountedRef.current) {
        setPhoto(result.photo);
        returnToCustomizer();
      }
    } catch (error) {
      logStorageError('CameraScreen.handleChooseFromGallery', error);
      if (isMountedRef.current) {
        setErrorMessage(getUserFacingStorageMessage(error));
      }
    } finally {
      if (isMountedRef.current) {
        setIsPickingGallery(false);
      }
    }
  }, [isPickingGallery, returnToCustomizer, runWithExternalActivityProtection, setPhoto]);

  const handleRequestCameraAccess = useCallback(async () => {
    if (isRequestingPermission) return;
    setIsRequestingPermission(true);
    setErrorMessage(null);
    try {
      const result = await requestPermission();
      if (isMountedRef.current) {
        setRefreshedPermission(result);
      }
    } catch (error) {
      logStorageError('CameraScreen.handleRequestCameraAccess', error);
      if (isMountedRef.current) {
        setErrorMessage('Unable to request camera access right now.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsRequestingPermission(false);
      }
    }
  }, [isRequestingPermission, requestPermission]);

  const handleOpenSettings = useCallback(async () => {
    try {
      await runWithExternalActivityProtection(() => Linking.openSettings());
    } catch {
      if (isMountedRef.current) {
        setErrorMessage('Unable to open device Settings. Please enable Camera permission manually.');
      }
    }
  }, [runWithExternalActivityProtection]);

  if (!permission) {
    return (
      <AppScreen
        fixedHeader={
          <AppHeader
            eyebrow="CAMERA"
            onBack={goBack}
            title="CAPTURE MOMENT"
            variant="compact"
          />
        }
      >
        <View style={styles.permissionLoading}>
          <ActivityIndicator color={colors.accent} size="small" />
          <AppText color={colors.textSecondary} variant="support">
            Checking camera access…
          </AppText>
        </View>
      </AppScreen>
    );
  }

  if (!permission.granted) {
    return (
      <AppScreen
        fixedHeader={
          <AppHeader
            eyebrow="CAMERA / PERMISSION"
            onBack={goBack}
            title="CAPTURE MOMENT"
            variant="compact"
          />
        }
        scrollable
      >
        <View style={styles.permissionContent}>
          <AppText accessibilityRole="header" variant="pageHeading">
            Camera access needed.
          </AppText>
          <AppText color={colors.textSecondary} style={styles.permissionCopy} variant="body">
            {permission.canAskAgain
              ? 'Camera access is required to take a photo. Grant camera permission or choose a photo from your gallery instead.'
              : 'Camera permission is currently turned off in Android Settings. Open Settings to enable Camera for Ephemera, or choose a photo from your gallery instead.'}
          </AppText>
          {errorMessage ? (
            <AppText color={colors.error} style={styles.permissionError} variant="support">
              {errorMessage}
            </AppText>
          ) : null}
          <View style={styles.permissionActions}>
            {permission.canAskAgain ? (
              <PrimaryButton
                disabled={isRequestingPermission}
                label={isRequestingPermission ? 'Requesting…' : 'Grant Camera Access'}
                loading={isRequestingPermission}
                onPress={() => void handleRequestCameraAccess()}
              />
            ) : (
              <PrimaryButton label="Open Settings" onPress={() => void handleOpenSettings()} />
            )}
            <ActionButton
              disabled={isPickingGallery}
              label={isPickingGallery ? 'Opening Gallery...' : 'Choose from Gallery'}
              loading={isPickingGallery}
              onPress={() => void handleChooseFromGallery()}
              variant="secondary"
            />
          </View>
        </View>
      </AppScreen>
    );
  }

  const shouldRenderCamera = isFocused && isAppActive;
  const shutterOuterSize = responsive.isShortHeight ? 66 : 76;
  const shutterInnerSize = responsive.isShortHeight ? 52 : 60;

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.container}>
      <View
        style={[
          styles.topBar,
          {
            paddingHorizontal: responsive.screenPadding,
            maxWidth: responsive.maxContentWidth,
          },
        ]}
      >
        <IconButton accessibilityLabel="Close camera" onPress={returnToCustomizer}>
          <AppText color={colors.textPrimary} style={styles.closeGlyph}>
            ✕
          </AppText>
        </IconButton>

        <View style={styles.titleBlock}>
          <AppText accessibilityRole="header" numberOfLines={1} variant="sectionHeading">
            CAPTURE MOMENT
          </AppText>
          <AppText color={colors.textSecondary} numberOfLines={1} variant="metadata">
            FRAME YOUR MEMORY
          </AppText>
        </View>

        <Pressable
          accessibilityLabel={`Toggle flash mode, currently ${flash}`}
          accessibilityRole="button"
          onPress={handleCycleFlash}
          style={({ pressed }) => [styles.flashButton, pressed ? styles.controlPressed : undefined]}
        >
          <AppText color={colors.textPrimary} variant="metadata">
            {FLASH_LABELS[flash]}
          </AppText>
        </Pressable>
      </View>

      <View
        style={[
          styles.previewFrame,
          {
            marginHorizontal: responsive.screenPadding,
            maxWidth: responsive.maxContentWidth - 2 * responsive.screenPadding,
          },
        ]}
      >
        {shouldRenderCamera ? (
          <CameraView
            ref={cameraRef}
            facing={facing}
            flash={flash}
            mode="picture"
            onCameraReady={handleCameraReady}
            onMountError={handleMountError}
            style={styles.camera}
          />
        ) : (
          <View style={styles.cameraPausedPlaceholder} />
        )}

        <View
          pointerEvents="none"
          style={[
            styles.guideOverlay,
            { padding: responsive.isCompact || responsive.isShortHeight ? spacing.md : spacing.xl },
          ]}
        >
          <View style={styles.guideFrame}>
            <View style={[styles.corner, styles.cornerTopLeft]} />
            <View style={[styles.corner, styles.cornerTopRight]} />
            <View style={[styles.corner, styles.cornerBottomLeft]} />
            <View style={[styles.corner, styles.cornerBottomRight]} />
            <View style={styles.frameLabelPill}>
              <AppText color={colors.textPrimary} style={styles.frameLabelText} variant="metadata">
                4 : 3 PRINT CROP
              </AppText>
            </View>
          </View>
        </View>
      </View>

      {errorMessage ? (
        <View style={[styles.errorBanner, { paddingHorizontal: responsive.screenPadding }]}>
          <AppText color={colors.error} style={styles.errorText} variant="support">
            {errorMessage}
          </AppText>
        </View>
      ) : null}

      <View
        style={[
          styles.controlsBar,
          {
            paddingHorizontal: responsive.screenPadding,
            paddingVertical: responsive.isShortHeight ? spacing.sm : spacing.lg,
            maxWidth: responsive.maxContentWidth,
          },
        ]}
      >
        <View style={styles.controlSlot}>
          <AppText color={colors.textSecondary} variant="metadata">
            {facing === 'back' ? 'REAR' : 'FRONT'}
          </AppText>
        </View>

        <Pressable
          accessibilityLabel="Take photograph"
          accessibilityRole="button"
          accessibilityState={{ busy: isCapturing, disabled: !isCameraReady || isCapturing }}
          disabled={!isCameraReady || isCapturing}
          onPress={() => void handleCapture()}
          style={({ pressed }) => [
            styles.shutterOuter,
            {
              width: shutterOuterSize,
              height: shutterOuterSize,
              borderRadius: shutterOuterSize / 2,
            },
            !isCameraReady ? styles.shutterDisabled : undefined,
            pressed && isCameraReady && !isCapturing ? styles.shutterPressed : undefined,
          ]}
        >
          {isCapturing ? (
            <ActivityIndicator color={colors.ticketPaper} size="small" />
          ) : (
            <View
              style={[
                styles.shutterInner,
                {
                  width: shutterInnerSize,
                  height: shutterInnerSize,
                  borderRadius: shutterInnerSize / 2,
                },
                !isCameraReady ? styles.shutterInnerDisabled : undefined,
              ]}
            />
          )}
        </Pressable>

        <View style={[styles.controlSlot, styles.controlSlotRight]}>
          <IconButton
            accessibilityLabel="Switch camera"
            disabled={isCapturing}
            onPress={handleToggleFacing}
          >
            <AppText color={colors.textPrimary} style={styles.flipGlyph}>
              ↺
            </AppText>
          </IconButton>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.appBackground,
  },
  topBar: {
    width: '100%',
    alignSelf: 'center',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingVertical: 4,
  },
  closeGlyph: {
    fontSize: 20,
    lineHeight: 24,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: spacing.xxs,
  },
  flashButton: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondaryBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radii.pill,
  },
  controlPressed: {
    opacity: 0.75,
  },
  previewFrame: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    borderRadius: radii.medium,
    overflow: 'hidden',
    backgroundColor: colors.secondaryBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  camera: {
    flex: 1,
  },
  cameraPausedPlaceholder: {
    flex: 1,
    backgroundColor: colors.secondaryBackground,
  },
  guideOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  guideFrame: {
    width: '100%',
    maxWidth: 344,
    aspectRatio: 4 / 3,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: spacing.xs,
  },
  frameLabelPill: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    backgroundColor: 'rgba(10, 10, 12, 0.48)',
  },
  frameLabelText: {
    fontSize: 8.5,
    letterSpacing: 1.4,
    opacity: 0.78,
  },
  corner: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderColor: 'rgba(244, 241, 235, 0.45)',
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1.5,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 1.5,
    borderRightWidth: 1.5,
  },
  errorBanner: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.sm,
  },
  errorText: {
    textAlign: 'center',
  },
  controlsBar: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  controlSlot: {
    flex: 1,
    alignItems: 'flex-start',
  },
  controlSlotRight: {
    alignItems: 'flex-end',
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.textPrimary,
    backgroundColor: 'rgba(13, 13, 15, 0.4)',
  },
  shutterDisabled: {
    borderColor: colors.textDisabled,
  },
  shutterPressed: {
    transform: [{ scale: 0.95 }],
    opacity: 0.85,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.ticketPaper,
  },
  shutterInnerDisabled: {
    backgroundColor: colors.textDisabled,
  },
  flipGlyph: {
    fontSize: 24,
    lineHeight: 28,
  },
  permissionLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  permissionContent: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: spacing.xxxl,
  },
  permissionCopy: {
    maxWidth: 420,
    marginTop: spacing.sm,
  },
  permissionError: {
    marginTop: spacing.md,
  },
  permissionActions: {
    marginTop: spacing.xxl,
    gap: spacing.sm,
  },
  secondaryAction: {
    minHeight: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.secondaryBackground,
  },
  secondaryActionPressed: {
    backgroundColor: colors.elevatedBackground,
  },
});
