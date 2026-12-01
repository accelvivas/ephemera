import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { EphemeraStorageError, logStorageError } from '@/database/errors';
import { preparePhotoDraft } from '@/services/photoPreparation';
import type { PhotoDraft } from '@/types/ticket';

export type GalleryPickResult =
  | { readonly status: 'selected'; readonly photo: PhotoDraft }
  | { readonly status: 'canceled' };

const recoveredPendingUris = new Set<string>();

async function processPickerAsset(asset: ImagePicker.ImagePickerAsset): Promise<PhotoDraft> {
  if (asset.type && asset.type !== 'image') {
    throw new EphemeraStorageError(
      'INVALID_INPUT',
      'Only photographs are supported. Please select an image.'
    );
  }

  return preparePhotoDraft({
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    source: 'gallery',
    mimeType: asset.mimeType ?? null,
    fileName: asset.fileName ?? null,
  });
}

/**
 * Opens the native system photo picker for a single image without requesting
 * broad photo-library permissions upfront.
 */
export async function pickPhotoFromGallery(): Promise<GalleryPickResult> {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      allowsEditing: false,
      quality: 0.95,
      exif: false,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { status: 'canceled' };
    }

    const photo = await processPickerAsset(result.assets[0]);
    return { status: 'selected', photo };
  } catch (error) {
    logStorageError('pickPhotoFromGallery', error);
    if (error instanceof EphemeraStorageError) {
      throw error;
    }
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'Unable to open your photo library right now. Please try again.',
      error
    );
  }
}

/**
 * Recovers a gallery selection if Android terminated and recreated the Activity
 * while the external system photo picker was open. Deduplicates repeated calls.
 */
export async function recoverPendingGalleryPhoto(): Promise<PhotoDraft | null> {
  if (Platform.OS !== 'android') {
    return null;
  }

  try {
    const pending = await ImagePicker.getPendingResultAsync();
    if (!pending) {
      return null;
    }

    if ('code' in pending) {
      throw new EphemeraStorageError(
        'STORAGE_OPERATION_FAILED',
        'Your selected photograph could not be recovered. Please choose it again.'
      );
    }

    if (pending.canceled || !pending.assets || pending.assets.length === 0) {
      return null;
    }

    const asset = pending.assets[0];
    if (!asset.uri || recoveredPendingUris.has(asset.uri)) {
      return null;
    }

    recoveredPendingUris.add(asset.uri);
    return await processPickerAsset(asset);
  } catch (error) {
    logStorageError('recoverPendingGalleryPhoto', error);
    if (error instanceof EphemeraStorageError) {
      throw error;
    }
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'Unable to recover the selected photograph. Please try again.',
      error
    );
  }
}
