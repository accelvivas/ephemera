import { Directory, File, FileMode, Paths } from 'expo-file-system';

import { EphemeraStorageError, logStorageError } from '@/database/errors';
import type { ExportSide } from '@/types/export';
import { formatSerialNumber } from '@/types/ticket';

const EXPORT_CACHE_DIR = 'exports';
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export interface PngInspectionResult {
  readonly width: number;
  readonly height: number;
  readonly hasAlphaChannel: boolean;
}

export function getExportCacheDirectory(): Directory {
  return new Directory(Paths.cache, EXPORT_CACHE_DIR);
}

export function ensureExportCacheDirectory(): Directory {
  const dir = getExportCacheDirectory();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function isAppOwnedExportUri(uri: string): boolean {
  if (typeof uri !== 'string') return false;
  const prefix = getExportCacheDirectory().uri.replace(/\/+$/, '');
  return uri.trim().startsWith(`${prefix}/`);
}

export function buildExportFilename(
  serialNumber: number,
  side: ExportSide,
  uniqueToken?: string
): string {
  const padded = formatSerialNumber(serialNumber);
  const suffix = uniqueToken ? `-${uniqueToken.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';
  return `ephemera-${padded}-${side}${suffix}.png`;
}

/**
 * Inspects a local file's PNG signature and IHDR chunk (first 29 bytes)
 * without loading the full image into JS memory.
 */
export async function inspectPngFile(
  fileUri: string,
  expectedAspectRatio?: number
): Promise<PngInspectionResult> {
  const file = new File(fileUri);
  if (!file.exists || file.size <= 29) {
    throw new EphemeraStorageError('FILE_COPY_FAILED', 'Exported PNG file is empty or missing.');
  }

  const handle = file.open(FileMode.ReadOnly);
  let header: Uint8Array;
  try {
    header = await handle.readBytes(29);
  } finally {
    handle.close();
  }

  if (header.length < 29) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Exported file is not a valid PNG.');
  }

  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (header[i] !== PNG_SIGNATURE[i]) {
      throw new EphemeraStorageError('INVALID_INPUT', 'Exported file failed PNG signature check.');
    }
  }

  // Bytes 12..15 must be ASCII 'IHDR'
  if (
    header[12] !== 0x49 ||
    header[13] !== 0x48 ||
    header[14] !== 0x44 ||
    header[15] !== 0x52
  ) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Exported PNG header is invalid.');
  }

  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  const colorType = header[25];
  const hasAlphaChannel = colorType === 4 || colorType === 6;

  if (width <= 0 || height <= 0) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Exported PNG has invalid dimensions.');
  }

  if (expectedAspectRatio && expectedAspectRatio > 0) {
    const actualRatio = width / height;
    const relativeDiff = Math.abs(actualRatio - expectedAspectRatio) / expectedAspectRatio;
    if (relativeDiff > 0.08) {
      throw new EphemeraStorageError(
        'STORAGE_OPERATION_FAILED',
        'Exported PNG aspect ratio did not match the ticket.'
      );
    }
  }

  return {
    width,
    height,
    hasAlphaChannel,
  };
}

/**
 * Moves a captured temporary PNG into `cache/exports/<filename>` and validates
 * its signature and dimensions before returning it.
 */
export async function finalizeExportedPng(
  capturedUri: string,
  filename: string,
  expectedAspectRatio?: number
): Promise<{
  readonly uri: string;
  readonly fileSize: number;
  readonly width: number;
  readonly height: number;
  readonly hasAlphaChannel: boolean;
}> {
  const dir = ensureExportCacheDirectory();
  const source = new File(capturedUri);
  if (!source.exists || source.size <= 0) {
    throw new EphemeraStorageError('STORAGE_OPERATION_FAILED', 'Captured export file is missing.');
  }

  const destination = new File(dir, filename);
  if (destination.exists) {
    destination.delete();
  }

  await source.move(destination);

  try {
    const inspected = await inspectPngFile(destination.uri, expectedAspectRatio);
    return {
      uri: destination.uri,
      fileSize: destination.size,
      width: inspected.width,
      height: inspected.height,
      hasAlphaChannel: inspected.hasAlphaChannel,
    };
  } catch (error) {
    try {
      if (destination.exists) {
        destination.delete();
      }
    } catch (cleanupError) {
      logStorageError('finalizeExportedPng.cleanup', cleanupError);
    }
    throw error;
  }
}

export function deleteExportCacheFile(uri: string): boolean {
  if (!isAppOwnedExportUri(uri)) {
    return false;
  }
  try {
    const file = new File(uri);
    if (!file.exists) return false;
    file.delete();
    return true;
  } catch (error) {
    logStorageError('deleteExportCacheFile', error);
    return false;
  }
}

export function isReverseExportUri(uri: string): boolean {
  if (!isAppOwnedExportUri(uri)) return false;
  const filename = uri.slice(uri.lastIndexOf('/') + 1);
  return /^ephemera-\d+-back(?:-[a-zA-Z0-9_-]+)?\.png$/.test(filename);
}

/**
 * Purges unprotected reverse-side PNG exports (which may render private back notes)
 * without disturbing active native share sessions or front-side previews.
 */
export function cleanupReverseExportFiles(protectedUris: ReadonlySet<string>): void {
  try {
    const dir = getExportCacheDirectory();
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (
        entry instanceof File &&
        isReverseExportUri(entry.uri) &&
        !protectedUris.has(entry.uri) &&
        entry.exists
      ) {
        entry.delete();
      }
    }
  } catch (error) {
    logStorageError('cleanupReverseExportFiles', error);
  }
}

/**
 * Cleans up old temporary export PNGs in `cache/exports/` while preserving
 * any URIs currently active in sharing or preview.
 */
export function cleanupStaleExportFiles(protectedUris: ReadonlySet<string>): void {
  try {
    const dir = getExportCacheDirectory();
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (entry instanceof File && !protectedUris.has(entry.uri) && entry.exists) {
        entry.delete();
      }
    }
  } catch (error) {
    logStorageError('cleanupStaleExportFiles', error);
  }
}
