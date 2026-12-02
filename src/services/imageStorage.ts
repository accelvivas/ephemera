import { Directory, File, Paths } from 'expo-file-system';

import { STORAGE_DIRECTORIES } from '@/database/constants';
import { EphemeraStorageError, logStorageError } from '@/database/errors';

const SUPPORTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'] as const;
type SupportedImageExtension = (typeof SUPPORTED_IMAGE_EXTENSIONS)[number];

const MIME_TO_EXTENSION: Record<string, SupportedImageExtension> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const MIN_DISK_SPACE_RESERVE_BYTES = 1024 * 1024; // 1 MiB safety buffer
const DEFAULT_STALE_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const SAFE_IMAGE_REF_PATTERN = /^images\/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(jpg|jpeg|png|webp|heic|heif)$/i;
const SAFE_TICKET_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const DRAFT_FILENAME_PATTERN = /^draft-(\d+)-[a-z0-9]+\.(jpg|jpeg|png|webp|heic|heif)$/i;
const DRAFTS_DIRECTORY_NAME = 'ephemera-drafts';

function getSealIntentDirectory(): Directory {
  return new Directory(Paths.document, 'seal-intents');
}

function getSealIntentFile(imageRef: string): File {
  return new File(getSealIntentDirectory(), imageRef.slice('images/'.length) + '.pending');
}

export function listSealImageIntents(): string[] {
  const directory = getSealIntentDirectory();
  if (!directory.exists) return [];
  return directory.list()
    .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.pending'))
    .map((entry) => 'images/' + entry.name.slice(0, -'.pending'.length))
    .filter(isAppOwnedImageRef);
}

export function clearSealImageIntent(imageRef: string): void {
  resolveImageFile(imageRef);
  const intent = getSealIntentFile(imageRef);
  if (intent.exists) intent.delete();
}

function getDeleteIntentDirectory(): Directory {
  return new Directory(Paths.document, 'delete-intents');
}

function getDeleteIntentFile(imageRef: string): File {
  return new File(getDeleteIntentDirectory(), imageRef.slice('images/'.length) + '.pending');
}

export function recordDeleteImageIntent(imageRef: string): void {
  resolveImageFile(imageRef);
  getDeleteIntentDirectory().create({ intermediates: true, idempotent: true });
  const intent = getDeleteIntentFile(imageRef);
  if (!intent.exists) intent.create();
}

export function listDeleteImageIntents(): string[] {
  const directory = getDeleteIntentDirectory();
  if (!directory.exists) return [];
  return directory.list()
    .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.pending'))
    .map((entry) => 'images/' + entry.name.slice(0, -'.pending'.length))
    .filter(isAppOwnedImageRef);
}

export function clearDeleteImageIntent(imageRef: string): void {
  resolveImageFile(imageRef);
  const intent = getDeleteIntentFile(imageRef);
  if (intent.exists) intent.delete();
}

export function isPreparedDraftImage(uri: string): boolean {
  if (!isAppOwnedDraftUri(uri)) return false;
  const filename = uri.slice(uri.lastIndexOf('/') + 1);
  if (!/^draft-\d+-[a-z0-9]+\.(jpg|jpeg|png|webp|heic|heif)$/.test(filename)) return false;
  const file = new File(getDraftsDirectory(), filename);
  return file.uri === uri && file.exists && file.size > 0;
}

export interface StoredImageResult {
  readonly imageRef: string;
  readonly resolvedUri: string;
}

export interface DraftImageResult {
  readonly uri: string;
  readonly extension: SupportedImageExtension;
}

function getImagesDirectory(): Directory {
  return new Directory(Paths.document, STORAGE_DIRECTORIES.images);
}

function getExportsDirectory(): Directory {
  return new Directory(Paths.document, STORAGE_DIRECTORIES.exports);
}

function getDraftsDirectory(): Directory {
  return new Directory(Paths.cache, DRAFTS_DIRECTORY_NAME);
}

function classifyFileSystemError(
  error: unknown,
  fallbackCode: 'FILE_COPY_FAILED' | 'FILE_DELETE_FAILED' | 'DB_INIT_FAILED'
): EphemeraStorageError {
  if (error instanceof EphemeraStorageError) {
    return error;
  }

  const raw = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();

  if (
    raw.includes('enospc') ||
    raw.includes('no space') ||
    raw.includes('disk full') ||
    raw.includes('insufficient')
  ) {
    return new EphemeraStorageError('INSUFFICIENT_STORAGE', undefined, error);
  }

  if (raw.includes('enoent') || raw.includes('does not exist') || raw.includes('not found')) {
    return new EphemeraStorageError('IMAGE_NOT_FOUND', undefined, error);
  }

  return new EphemeraStorageError(fallbackCode, undefined, error);
}

function extractRawExtension(uri: string): string | null {
  const withoutQuery = uri.split(/[?#]/, 1)[0] ?? '';
  const lastSlash = withoutQuery.lastIndexOf('/');
  const filename = lastSlash >= 0 ? withoutQuery.slice(lastSlash + 1) : withoutQuery;
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) {
    return null;
  }
  return filename.slice(lastDot + 1).toLowerCase();
}

function isSupportedImageExtension(ext: string): ext is SupportedImageExtension {
  return (SUPPORTED_IMAGE_EXTENSIONS as readonly string[]).includes(ext);
}

function resolveImageExtension(sourceUri: string, mimeType: string): SupportedImageExtension {
  const uriExtension = extractRawExtension(sourceUri);
  if (uriExtension !== null) {
    if (isSupportedImageExtension(uriExtension)) {
      return uriExtension;
    }
    const normalizedMime = mimeType.trim().toLowerCase();
    if (normalizedMime in MIME_TO_EXTENSION) {
      return MIME_TO_EXTENSION[normalizedMime];
    }
    throw new EphemeraStorageError(
      'INVALID_INPUT',
      'Unsupported photograph format. Please choose a JPEG, PNG, WEBP, or HEIC image.'
    );
  }

  const normalizedMime = mimeType.trim().toLowerCase();
  if (normalizedMime) {
    if (normalizedMime in MIME_TO_EXTENSION) {
      return MIME_TO_EXTENSION[normalizedMime];
    }
    throw new EphemeraStorageError(
      'INVALID_INPUT',
      'Unsupported photograph format. Please choose a JPEG, PNG, WEBP, or HEIC image.'
    );
  }

  // Some Android content:// or temporary URIs omit both extension and MIME metadata.
  return 'jpg';
}

/**
 * Ensures Ephemera's private document subdirectories (`images/` and `exports/`) exist
 * without overwriting or modifying any previously stored files.
 */
export function ensureStorageDirectories(): void {
  try {
    const directories = [getImagesDirectory(), getExportsDirectory()];
    for (const directory of directories) {
      if (!directory.exists) {
        directory.create({ intermediates: true, idempotent: true });
      }
    }
  } catch (error) {
    logStorageError('ensureStorageDirectories', error);
    throw classifyFileSystemError(error, 'DB_INIT_FAILED');
  }
}

/**
 * Validates that an image reference uses Ephemera's canonical relative path (`images/<id>.<ext>`).
 * Rejects temporary cache paths, content:// URIs, absolute paths, and path traversal segments.
 */
export function isAppOwnedImageRef(imageRef: string): boolean {
  return typeof imageRef === 'string' && SAFE_IMAGE_REF_PATTERN.test(imageRef.trim());
}

/**
 * Resolves an app-owned relative image reference into an Expo `File` instance.
 */
export function resolveImageFile(imageRef: string): File {
  const normalized = typeof imageRef === 'string' ? imageRef.trim() : '';
  if (!isAppOwnedImageRef(normalized)) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Stored photograph reference is invalid.');
  }

  const filename = normalized.slice(`${STORAGE_DIRECTORIES.images}/`.length);
  return new File(getImagesDirectory(), filename);
}

/**
 * Resolves an app-owned relative image reference into a platform `file://` URI for rendering.
 */
export function resolveImageUri(imageRef: string): string {
  return resolveImageFile(imageRef).uri;
}

/**
 * Checks whether a permanently stored ticket image currently exists on disk.
 */
export function imageExists(imageRef: string): boolean {
  if (!isAppOwnedImageRef(imageRef)) {
    return false;
  }

  try {
    return resolveImageFile(imageRef).exists;
  } catch (error) {
    logStorageError('imageExists', error);
    return false;
  }
}

/**
 * Copies a temporary or imported photograph into Ephemera's permanent private `images/` directory.
 * Never overwrites existing saved images and never modifies or deletes the source file.
 */
export async function saveTicketImage(
  sourceUri: string,
  ticketId: string,
  trackSealIntent = false
): Promise<StoredImageResult> {
  const trimmedSourceUri = typeof sourceUri === 'string' ? sourceUri.trim() : '';
  const trimmedTicketId = typeof ticketId === 'string' ? ticketId.trim() : '';

  if (!trimmedSourceUri) {
    throw new EphemeraStorageError('INVALID_INPUT', 'A photograph is required before saving.');
  }

  if (!SAFE_TICKET_ID_PATTERN.test(trimmedTicketId)) {
    throw new EphemeraStorageError('INVALID_TICKET_ID');
  }

  try {
    ensureStorageDirectories();

    const sourceFile = new File(trimmedSourceUri);
    if (!sourceFile.exists) {
      throw new EphemeraStorageError('IMAGE_NOT_FOUND');
    }

    const extension = resolveImageExtension(trimmedSourceUri, sourceFile.type ?? '');
    const sourceSize = typeof sourceFile.size === 'number' ? sourceFile.size : 0;
    const availableSpace = Paths.availableDiskSpace;

    if (
      typeof availableSpace === 'number' &&
      availableSpace > 0 &&
      sourceSize > 0 &&
      availableSpace < sourceSize + MIN_DISK_SPACE_RESERVE_BYTES
    ) {
      throw new EphemeraStorageError('INSUFFICIENT_STORAGE');
    }

    const filename = `${trimmedTicketId}.${extension}`;
    const imageRef = `${STORAGE_DIRECTORIES.images}/${filename}`;
    const destinationFile = new File(getImagesDirectory(), filename);

    if (destinationFile.exists) {
      throw new EphemeraStorageError(
        'FILE_COPY_FAILED',
        'A saved photograph already exists for this ticket reference.'
      );
    }

    if (trackSealIntent) {
      getSealIntentDirectory().create({ intermediates: true, idempotent: true });
      getSealIntentFile(imageRef).create();
    }

    await sourceFile.copy(destinationFile);

    if (!destinationFile.exists || destinationFile.size !== sourceSize || sourceSize <= 0) {
      try {
        if (destinationFile.exists) {
          destinationFile.delete();
        }
      } catch (cleanupError) {
        logStorageError('saveTicketImage.cleanupPartial', cleanupError);
      }
      throw new EphemeraStorageError('FILE_COPY_FAILED');
    }

    return {
      imageRef,
      resolvedUri: destinationFile.uri,
    };
  } catch (error) {
    logStorageError('saveTicketImage', error);
    throw classifyFileSystemError(error, 'FILE_COPY_FAILED');
  }
}

/**
 * Safely deletes a permanently stored ticket photograph if present.
 * Returns `true` if a file was removed, or `false` if the file was already absent.
 */
export async function deleteTicketImage(imageRef: string): Promise<boolean> {
  const normalized = typeof imageRef === 'string' ? imageRef.trim() : '';
  if (!isAppOwnedImageRef(normalized)) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Cannot remove an unmanaged photograph path.');
  }

  try {
    const targetFile = resolveImageFile(normalized);
    if (!targetFile.exists) {
      return false;
    }

    targetFile.delete();
    return true;
  } catch (error) {
    logStorageError('deleteTicketImage', error);
    throw classifyFileSystemError(error, 'FILE_DELETE_FAILED');
  }
}

export function isAppOwnedDraftUri(uri: string): boolean {
  if (typeof uri !== 'string') {
    return false;
  }
  const normalized = uri.trim();
  const draftsPrefix = getDraftsDirectory().uri.replace(/\/+$/, '');
  return normalized.startsWith(`${draftsPrefix}/`);
}

function createDraftFilename(extension: SupportedImageExtension): string {
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  return `draft-${Date.now()}-${randomSuffix}.${extension}`;
}

/**
 * Copies a captured or picked photograph into Ephemera's temporary cache drafts directory
 * so the draft does not depend on transient external picker URIs.
 * Never touches permanent `images/` storage or deletes the source file.
 */
export async function saveDraftImage(
  sourceUri: string,
  mimeTypeHint?: string | null
): Promise<DraftImageResult> {
  const trimmedSourceUri = typeof sourceUri === 'string' ? sourceUri.trim() : '';
  if (!trimmedSourceUri) {
    throw new EphemeraStorageError('INVALID_INPUT', 'A photograph is required.');
  }

  try {
    const draftsDirectory = getDraftsDirectory();
    if (!draftsDirectory.exists) {
      draftsDirectory.create({ intermediates: true, idempotent: true });
    }

    const sourceFile = new File(trimmedSourceUri);
    if (!sourceFile.exists) {
      throw new EphemeraStorageError('IMAGE_NOT_FOUND');
    }

    const extension = resolveImageExtension(
      trimmedSourceUri,
      mimeTypeHint || sourceFile.type || ''
    );
    const sourceSize = typeof sourceFile.size === 'number' ? sourceFile.size : 0;
    const availableSpace = Paths.availableDiskSpace;

    if (
      typeof availableSpace === 'number' &&
      availableSpace > 0 &&
      sourceSize > 0 &&
      availableSpace < sourceSize + MIN_DISK_SPACE_RESERVE_BYTES
    ) {
      throw new EphemeraStorageError('INSUFFICIENT_STORAGE');
    }

    const destinationFile = new File(draftsDirectory, createDraftFilename(extension));
    if (destinationFile.exists) {
      throw new EphemeraStorageError('FILE_COPY_FAILED');
    }

    await sourceFile.copy(destinationFile);

    if (!destinationFile.exists || (sourceSize > 0 && destinationFile.size <= 0)) {
      try {
        if (destinationFile.exists) {
          destinationFile.delete();
        }
      } catch (cleanupError) {
        logStorageError('saveDraftImage.cleanupPartial', cleanupError);
      }
      throw new EphemeraStorageError('FILE_COPY_FAILED');
    }

    return {
      uri: destinationFile.uri,
      extension,
    };
  } catch (error) {
    logStorageError('saveDraftImage', error);
    throw classifyFileSystemError(error, 'FILE_COPY_FAILED');
  }
}

/**
 * Safely deletes an app-owned temporary draft photograph if present.
 * Never deletes permanent ticket images or external user gallery files.
 */
export async function deleteDraftImage(draftUri: string): Promise<boolean> {
  if (!isAppOwnedDraftUri(draftUri)) {
    return false;
  }

  try {
    const targetFile = new File(draftUri.trim());
    if (!targetFile.exists) {
      return false;
    }

    targetFile.delete();
    return true;
  } catch (error) {
    logStorageError('deleteDraftImage', error);
    return false;
  }
}

/**
 * Conservatively removes abandoned temporary draft images in `Paths.cache/ephemera-drafts/`
 * that are older than `maxAgeMs` (default 24 hours). Never touches active recent drafts
 * or permanent photographs stored in `Paths.document/images/`.
 */
export function pruneStaleDraftImages(maxAgeMs = DEFAULT_STALE_DRAFT_MAX_AGE_MS): number {
  let removed = 0;
  try {
    const draftsDirectory = getDraftsDirectory();
    if (!draftsDirectory.exists) {
      return 0;
    }

    const now = Date.now();
    for (const entry of draftsDirectory.list()) {
      if (!(entry instanceof File) || !entry.exists) continue;
      const match = DRAFT_FILENAME_PATTERN.exec(entry.name);
      if (!match) continue;

      const parsedCreatedAt = Number(match[1]);
      const mtime = typeof entry.modificationTime === 'number' && entry.modificationTime > 0
        ? entry.modificationTime
        : Number.isFinite(parsedCreatedAt)
          ? parsedCreatedAt
          : 0;

      if (mtime > 0 && now - mtime > maxAgeMs) {
        entry.delete();
        removed += 1;
      }
    }
  } catch {
    // Cache pruning is best-effort and must never interfere with app startup.
  }

  return removed;
}
