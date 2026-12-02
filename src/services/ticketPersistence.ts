import type { SQLiteDatabase } from 'expo-sqlite';

import { classifySqliteError, EphemeraStorageError, logStorageError } from '@/database/errors';
import {
  assertTicketTemplateType,
  assertValidTicketId,
  createTicket,
  deleteTicketRecord,
  generateTicketUuid,
  getTicketById,
  normalizeIsoTimestamp,
  normalizeOptionalText,
  normalizeTicketTitle,
  updateTicket,
} from '@/database/ticketRepository';
import { deleteThermalArchivePhotoCache } from '@/services/archivePhoto';
import {
  clearDeleteImageIntent,
  clearSealImageIntent,
  deleteTicketImage,
  imageExists,
  isPreparedDraftImage,
  listDeleteImageIntents,
  listSealImageIntents,
  recordDeleteImageIntent,
  resolveImageUri,
  saveTicketImage,
} from '@/services/imageStorage';
import { verifyPhotoReadable } from '@/services/photoPreparation';
import {
  TICKET_CONSTRAINTS,
  type DeleteSavedTicketResult,
  type SaveValidatedTicketInput,
  type TicketRecord,
  type UpdateTicketInput,
} from '@/types/ticket';

const inFlightTicketSaves = new Map<string, Promise<TicketRecord>>();
const ticketMutationQueues = new Map<string, Promise<void>>();

async function runWithTicketMutationLock<T>(
  ticketId: string,
  operation: () => Promise<T>
): Promise<T> {
  const previous = ticketMutationQueues.get(ticketId) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => gate);
  ticketMutationQueues.set(ticketId, tail);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (ticketMutationQueues.get(ticketId) === tail) {
      ticketMutationQueues.delete(ticketId);
    }
  }
}

async function reconcileImageIntent(db: SQLiteDatabase, imageRef: string) {
  const reference = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM stubs WHERE image_uri = ? LIMIT 1',
    [imageRef]
  );
  if (!reference) await deleteTicketImage(imageRef);
  clearSealImageIntent(imageRef);
}

export async function recoverSealImageIntents(db: SQLiteDatabase): Promise<void> {
  try {
    for (const imageRef of listSealImageIntents()) {
      try {
        await reconcileImageIntent(db, imageRef);
      } catch (error) {
        logStorageError('recoverSealImageIntent', error);
      }
    }
  } catch (error) {
    logStorageError('listSealImageIntents', error);
  }
}

export async function recoverDeleteImageIntents(db: SQLiteDatabase): Promise<void> {
  try {
    for (const imageRef of listDeleteImageIntents()) {
      try {
        const reference = await db.getFirstAsync<{ id: string }>(
          'SELECT id FROM stubs WHERE image_uri = ? LIMIT 1',
          [imageRef]
        );
        if (!reference) {
          await deleteTicketImage(imageRef);
          await deleteThermalArchivePhotoCache(imageRef);
        }
        clearDeleteImageIntent(imageRef);
      } catch (error) {
        logStorageError('recoverDeleteImageIntent', error);
      }
    }
  } catch (error) {
    logStorageError('listDeleteImageIntents', error);
  }
}

function confirmSavedRecord(record: TicketRecord): TicketRecord {
  if (!imageExists(record.imageUri)) {
    throw new EphemeraStorageError(
      'SAVE_OUTCOME_UNKNOWN',
      'The archive contains this ticket, but its photograph is unavailable.'
    );
  }
  try {
    clearSealImageIntent(record.imageUri);
  } catch (error) {
    logStorageError('clearCommittedSealIntent', error);
  }
  return record;
}

export function saveValidatedTicket(
  db: SQLiteDatabase,
  input: SaveValidatedTicketInput
): Promise<TicketRecord> {
  const ticketId = input.id !== undefined ? assertValidTicketId(input.id) : generateTicketUuid();
  const pending = inFlightTicketSaves.get(ticketId);
  if (pending) return pending;
  const operation = persistTicket(db, ticketId, { ...input }).finally(() => {
    inFlightTicketSaves.delete(ticketId);
  });
  inFlightTicketSaves.set(ticketId, operation);
  return operation;
}

async function persistTicket(db: SQLiteDatabase, ticketId: string, input: SaveValidatedTicketInput) {
  const existing = await getTicketById(db, ticketId).catch(() => {
    throw new EphemeraStorageError('SAVE_OUTCOME_UNKNOWN');
  });
  if (existing) return confirmSavedRecord(existing);
  const intentsForTicket = () => listSealImageIntents()
    .filter((imageRef) => imageRef.startsWith(`images/${ticketId}.`));
  try {
    const title = normalizeTicketTitle(input.title);
    const caption = normalizeOptionalText(
      input.caption,
      'Caption',
      TICKET_CONSTRAINTS.captionMaxLength
    );
    const backNote = normalizeOptionalText(
      input.backNote,
      'Back note',
      TICKET_CONSTRAINTS.backNoteMaxLength
    );
    const locationName = normalizeOptionalText(
      input.locationName,
      'Location',
      TICKET_CONSTRAINTS.locationNameMaxLength
    );
    const templateType = assertTicketTemplateType(input.templateType);
    const momentAt = normalizeIsoTimestamp(input.momentAt, 'Moment timestamp');

    const sourceImageUri =
      typeof input.sourceImageUri === 'string' ? input.sourceImageUri.trim() : '';
    if (!isPreparedDraftImage(sourceImageUri)) {
      throw new EphemeraStorageError('IMAGE_NOT_FOUND', 'Your photo is unavailable. Return to editing to select it again.');
    }
    await verifyPhotoReadable(sourceImageUri);

    for (const imageRef of intentsForTicket()) await reconcileImageIntent(db, imageRef);
    const storedImage = await saveTicketImage(sourceImageUri, ticketId, true);

    if (!imageExists(storedImage.imageRef)) {
      throw new EphemeraStorageError('FILE_COPY_FAILED');
    }

    const record = await createTicket(db, {
      id: ticketId,
      title,
      caption,
      backNote,
      templateType,
      imageUri: storedImage.imageRef,
      locationName,
      momentAt,
      validatedAt: input.validatedAt,
    });
    return confirmSavedRecord(record);
  } catch (error) {
    const committed = await getTicketById(db, ticketId).catch(() => {
      throw new EphemeraStorageError('SAVE_OUTCOME_UNKNOWN');
    });
    if (committed) return confirmSavedRecord(committed);
    try {
      for (const imageRef of intentsForTicket()) await reconcileImageIntent(db, imageRef);
    } catch (cleanupError) {
      logStorageError('saveValidatedTicket.reconcileImages', cleanupError);
    }

    logStorageError('saveValidatedTicket', error);
    throw classifySqliteError(error);
  }
}

/**
 * Updates only permitted descriptive metadata on an existing saved ticket,
 * serialized per ticket ID against concurrent edits or deletions.
 */
export async function updateSavedTicketMetadata(
  db: SQLiteDatabase,
  id: string,
  updates: UpdateTicketInput
): Promise<TicketRecord | null> {
  const validId = assertValidTicketId(id);
  return runWithTicketMutationLock(validId, () => updateTicket(db, validId, updates));
}

/**
 * Deletes a saved ticket record from SQLite first, then removes its permanently
 * stored image and derived thermal cache only when no remaining ticket references
 * the same file path. Preserves a durable cleanup intent if file removal fails.
 */
export async function deleteSavedTicket(
  db: SQLiteDatabase,
  id: string
): Promise<DeleteSavedTicketResult> {
  const validId = assertValidTicketId(id);

  return runWithTicketMutationLock(validId, async () => {
    const deletion = await deleteTicketRecord(db, validId);

    if (!deletion.deleted) {
      return {
        deleted: false,
        imageDeleted: false,
      };
    }

    if (!deletion.imageUri || deletion.isImageStillReferenced) {
      return {
        deleted: true,
        imageDeleted: false,
      };
    }

    try {
      recordDeleteImageIntent(deletion.imageUri);
    } catch (error) {
      logStorageError('recordDeleteImageIntent', error);
    }

    try {
      const imageDeleted = await deleteTicketImage(deletion.imageUri);
      await deleteThermalArchivePhotoCache(deletion.imageUri);
      try {
        clearDeleteImageIntent(deletion.imageUri);
      } catch (clearError) {
        logStorageError('clearDeleteImageIntent', clearError);
      }
      return {
        deleted: true,
        imageDeleted,
        cleanupPending: false,
      };
    } catch (error) {
      logStorageError('deleteSavedTicket.cleanup', error);
      return {
        deleted: true,
        imageDeleted: false,
        cleanupPending: true,
      };
    }
  });
}

/**
 * Resolves a saved ticket's stored image reference into a local URI usable by React Native `<Image>`.
 */
export function getTicketImageUri(ticket: Pick<TicketRecord, 'imageUri'>): string {
  return resolveImageUri(ticket.imageUri);
}
