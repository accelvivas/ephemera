import { Image } from 'react-native';

import { EphemeraStorageError, logStorageError } from '@/database/errors';
import { deleteDraftImage, saveDraftImage } from '@/services/imageStorage';
import type { PhotoDraft, PhotoDraftSource } from '@/types/ticket';

export interface RawPhotoCandidate {
  readonly uri: string;
  readonly width?: number | null;
  readonly height?: number | null;
  readonly source: PhotoDraftSource;
  readonly mimeType?: string | null;
  readonly fileName?: string | null;
}

const MIN_IMAGE_DIMENSION_PX = 16;

function measureImageDimensions(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => {
        resolve({ width, height });
      },
      (error) => {
        reject(error);
      }
    );
  });
}

function isValidDimension(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_IMAGE_DIMENSION_PX;
}

export async function verifyPhotoReadable(uri: string): Promise<void> {
  try {
    const { width, height } = await measureImageDimensions(uri);
    if (isValidDimension(width) && isValidDimension(height)) return;
  } catch {
    // Report the same actionable message for unreadable and missing photos.
  }
  throw new EphemeraStorageError('IMAGE_NOT_FOUND', 'Your photo is unavailable. Return to editing to select it again.');
}

/**
 * Validates a captured or picked photograph, copies it into temporary app-owned
 * draft storage, verifies decodeable dimensions, and returns a normalized PhotoDraft.
 */
export async function preparePhotoDraft(candidate: RawPhotoCandidate): Promise<PhotoDraft> {
  const sourceUri = typeof candidate.uri === 'string' ? candidate.uri.trim() : '';
  if (!sourceUri) {
    throw new EphemeraStorageError('IMAGE_NOT_FOUND');
  }

  const savedDraft = await saveDraftImage(sourceUri, candidate.mimeType);

  try {
    let width = candidate.width ?? 0;
    let height = candidate.height ?? 0;

    if (!isValidDimension(width) || !isValidDimension(height)) {
      const measured = await measureImageDimensions(savedDraft.uri);
      width = measured.width;
      height = measured.height;
    }

    if (!isValidDimension(width) || !isValidDimension(height)) {
      throw new EphemeraStorageError(
        'INVALID_INPUT',
        'The selected photograph could not be read. Please choose another image.'
      );
    }

    return {
      uri: savedDraft.uri,
      width: Math.round(width),
      height: Math.round(height),
      source: candidate.source,
      mimeType: candidate.mimeType ?? `image/${savedDraft.extension === 'jpg' ? 'jpeg' : savedDraft.extension}`,
      fileName: candidate.fileName ?? null,
      selectedAt: new Date().toISOString(),
    };
  } catch (error) {
    await deleteDraftImage(savedDraft.uri);
    logStorageError('preparePhotoDraft', error);
    if (error instanceof EphemeraStorageError) {
      throw error;
    }
    throw new EphemeraStorageError(
      'INVALID_INPUT',
      'The selected photograph could not be prepared. Please choose another image.',
      error
    );
  }
}
