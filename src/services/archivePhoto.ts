import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { resolveImageFile } from '@/services/imageStorage';

const THERMAL_SIZE = 800;
const THERMAL_CACHE_DIR = 'ephemera-thermal-thumbnails-v1';
const DEFAULT_THERMAL_CACHE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const DEFAULT_THERMAL_CACHE_MAX_FILES = 120;
const MAX_IN_MEMORY_THERMAL_CACHE = 160;
// Keep downsampling off the scrolling path and bound simultaneous decoding.
let thermalQueue = Promise.resolve();

interface InFlightThermalJob {
  readonly promise: Promise<string | null>;
  readonly checkers: Set<() => boolean>;
}

const resolvedThermalUriCache = new Map<string, string>();
const inFlightThermalJobs = new Map<string, InFlightThermalJob>();

function rememberThermalUri(imageRef: string, uri: string): void {
  if (resolvedThermalUriCache.has(imageRef)) {
    resolvedThermalUriCache.delete(imageRef);
  }
  resolvedThermalUriCache.set(imageRef, uri);
  if (resolvedThermalUriCache.size > MAX_IN_MEMORY_THERMAL_CACHE) {
    const oldestKey = resolvedThermalUriCache.keys().next().value;
    if (typeof oldestKey === 'string') {
      resolvedThermalUriCache.delete(oldestKey);
    }
  }
}

/**
 * Returns a previously resolved thermal thumbnail URI synchronously when available
 * in memory so Archive scrolling and Grid/Stack switches avoid redundant disk stats.
 */
export function getCachedThermalArchivePhoto(imageRef: string): string | null {
  const cached = resolvedThermalUriCache.get(imageRef);
  if (!cached) return null;
  // Refresh LRU recency.
  resolvedThermalUriCache.delete(imageRef);
  resolvedThermalUriCache.set(imageRef, cached);
  return cached;
}

/**
 * Conservatively prunes stale or excess derived thermal thumbnails in `Paths.cache`.
 * Never touches permanent original photographs in `Paths.document/images/`.
 */
export function pruneThermalArchivePhotoCache(
  maxAgeMs = DEFAULT_THERMAL_CACHE_MAX_AGE_MS,
  maxFiles = DEFAULT_THERMAL_CACHE_MAX_FILES
): void {
  try {
    const folder = new Directory(Paths.cache, THERMAL_CACHE_DIR);
    if (!folder.exists) return;

    const now = Date.now();
    const retained: { readonly file: File; readonly mtime: number }[] = [];
    let deletedAny = false;

    for (const entry of folder.list()) {
      if (!(entry instanceof File) || !entry.exists) continue;
      const mtime = typeof entry.modificationTime === 'number' ? entry.modificationTime : 0;
      if (mtime > 0 && now - mtime > maxAgeMs) {
        entry.delete();
        deletedAny = true;
      } else {
        retained.push({ file: entry, mtime });
      }
    }

    if (retained.length > maxFiles) {
      retained.sort((a, b) => a.mtime - b.mtime);
      const excess = retained.length - maxFiles;
      for (let i = 0; i < excess; i += 1) {
        const target = retained[i]?.file;
        if (target?.exists) {
          target.delete();
          deletedAny = true;
        }
      }
    }

    if (deletedAny) {
      resolvedThermalUriCache.clear();
    }
  } catch {
    // Derived cache pruning is best-effort.
  }
}

export async function deleteThermalArchivePhotoCache(imageRef: string): Promise<void> {
  resolvedThermalUriCache.delete(imageRef);
  inFlightThermalJobs.delete(imageRef);
  try {
    const source = resolveImageFile(imageRef);
    const folder = new Directory(Paths.cache, THERMAL_CACHE_DIR);
    if (!folder.exists) return;
    const prefix = `${source.name}-`;
    for (const entry of folder.list()) {
      if (entry instanceof File && entry.name.startsWith(prefix) && entry.exists) {
        entry.delete();
      }
    }
  } catch {
    // Derived cache cleanup is best-effort.
  }
}

export function prepareThermalArchivePhoto(imageRef: string, stillNeeded: () => boolean) {
  const memoryHit = getCachedThermalArchivePhoto(imageRef);
  if (memoryHit) {
    return Promise.resolve(memoryHit);
  }

  const existing = inFlightThermalJobs.get(imageRef);
  if (existing) {
    existing.checkers.add(stillNeeded);
    return existing.promise;
  }

  const checkers = new Set<() => boolean>([stillNeeded]);

  const job = thermalQueue.then(async () => {
    const anyNeeded = Array.from(checkers).some((check) => check());
    if (!anyNeeded) return null;
    const source = resolveImageFile(imageRef);
    if (!source.exists || source.size <= 0) return null;
    const folder = new Directory(Paths.cache, THERMAL_CACHE_DIR);
    const cached = new File(folder, `${source.name}-${source.modificationTime ?? 0}-${source.size}.jpg`);
    if (cached.exists && cached.size > 0) {
      rememberThermalUri(imageRef, cached.uri);
      return cached.uri;
    }
    folder.create({ intermediates: true, idempotent: true });

    const context = ImageManipulator.manipulate(source.uri, { maxWidth: THERMAL_SIZE, maxHeight: THERMAL_SIZE });
    try {
      const image = await context.renderAsync();
      try {
        const output = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.86 });
        const temporary = new File(output.uri);
        try {
          await temporary.move(cached, { overwrite: true });
        } finally {
          // A successful move changes the File object's URI to the cache destination.
          if (temporary.uri === output.uri && temporary.exists) temporary.delete();
        }
        rememberThermalUri(imageRef, cached.uri);
        return cached.uri;
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  }).catch(() => null).finally(() => {
    const current = inFlightThermalJobs.get(imageRef);
    if (current?.checkers === checkers) {
      inFlightThermalJobs.delete(imageRef);
    }
  });

  inFlightThermalJobs.set(imageRef, { promise: job, checkers });
  thermalQueue = job.then(() => undefined);
  return job;
}
