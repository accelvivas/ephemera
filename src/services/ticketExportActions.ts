import { File } from 'expo-file-system';
import { Asset, getPermissionsAsync, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';

import { EphemeraStorageError, logStorageError } from '@/database/errors';
import type { TicketExportResult } from '@/types/export';

const activeSharingUris = new Set<string>();
const SHARE_RETENTION_MS = 60_000;

export function isExportUriProtectedForSharing(uri: string): boolean {
  return activeSharingUris.has(uri);
}

export type GallerySaveOutcome =
  | { readonly status: 'saved'; readonly assetId: string }
  | { readonly status: 'denied'; readonly canAskAgain: boolean };

/**
 * Opens the native OS share sheet for an exported PNG file while protecting
 * the temporary export file from premature cleanup.
 */
export async function shareExportedTicket(result: TicketExportResult): Promise<void> {
  const file = new File(result.uri);
  if (!file.exists || file.size <= 0) {
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'The exported ticket file is no longer available. Please generate it again.'
    );
  }

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'Native sharing is not available on this device.'
    );
  }

  activeSharingUris.add(result.uri);
  try {
    await Sharing.shareAsync(result.uri, {
      mimeType: result.mimeType,
      dialogTitle: `Share ${result.filename}`,
      UTI: 'public.png',
    });
  } catch (error) {
    logStorageError('shareExportedTicket', error);
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'The sharing interface couldn’t be opened.',
      error
    );
  } finally {
    setTimeout(() => {
      activeSharingUris.delete(result.uri);
    }, SHARE_RETENTION_MS);
  }
}

/**
 * Saves an exported PNG to the device's media library using write-only photo
 * permissions where supported.
 */
export async function saveExportedTicketToGallery(
  result: TicketExportResult
): Promise<GallerySaveOutcome> {
  const file = new File(result.uri);
  if (!file.exists || file.size <= 0) {
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'The exported ticket file is no longer available. Please generate it again.'
    );
  }

  let granted = false;
  let canAskAgain = false;

  try {
    const existingPermission = await getPermissionsAsync(true, ['photo']);
    granted = existingPermission.granted;
    canAskAgain = existingPermission.canAskAgain;

    if (!granted) {
      if (!canAskAgain) {
        return { status: 'denied', canAskAgain: false };
      }

      const requested = await requestPermissionsAsync(true, ['photo']);
      granted = requested.granted;
      canAskAgain = requested.canAskAgain;
    }
  } catch (error) {
    logStorageError('saveExportedTicketToGallery.permissions', error);
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'Gallery permissions are unavailable in this app build. Use Share instead, or rebuild your Android dev client.',
      error
    );
  }

  if (!granted) {
    return { status: 'denied', canAskAgain };
  }

  try {
    const asset = await Asset.create(result.uri);
    return {
      status: 'saved',
      assetId: asset.id,
    };
  } catch (error) {
    logStorageError('saveExportedTicketToGallery', error);
    throw new EphemeraStorageError(
      'STORAGE_OPERATION_FAILED',
      'The ticket couldn’t be saved to your gallery.',
      error
    );
  }
}
