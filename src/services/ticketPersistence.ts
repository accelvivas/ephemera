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
} from '@/database/ticketRepository';
import {
  deleteTicketImage,
  imageExists,
  resolveImageUri,
  saveTicketImage,
} from '@/services/imageStorage';
import {
  TICKET_CONSTRAINTS,
  type DeleteSavedTicketResult,
  type SaveValidatedTicketInput,
  type TicketRecord,
} from '@/types/ticket';

const inFlightTicketSaves = new Set<string>();

/**
 * Coordinates image file storage and SQLite persistence for a finalized ticket:
 * 1. Validates ticket fields and guards against duplicate submissions.
 * 2. Copies the source photograph into permanent private `images/` storage.
 * 3. Verifies the copied file exists on disk.
 * 4. Allocates a unique serial number and inserts the SQLite record atomically.
 * 5. Removes the newly copied permanent image if the database insert fails,
 *    leaving the original source/draft image untouched.
 */
export async function saveValidatedTicket(
  db: SQLiteDatabase,
  input: SaveValidatedTicketInput
): Promise<TicketRecord> {
  const ticketId = input.id !== undefined ? assertValidTicketId(input.id) : generateTicketUuid();

  if (inFlightTicketSaves.has(ticketId)) {
    throw new EphemeraStorageError('DUPLICATE_TICKET');
  }

  inFlightTicketSaves.add(ticketId);

  let copiedImageRef: string | null = null;

  try {
    const title = normalizeTicketTitle(input.title);
    const caption = normalizeOptionalText(
      input.caption,
      'Caption',
      TICKET_CONSTRAINTS.captionMaxLength
    );
    const backNote = normalizeOptionalText(input.backNote, 'Back note');
    const locationName = normalizeOptionalText(input.locationName, 'Location');
    const templateType = assertTicketTemplateType(input.templateType);
    const momentAt = normalizeIsoTimestamp(input.momentAt, 'Moment timestamp');
    const validatedAt =
      input.validatedAt !== undefined
        ? normalizeIsoTimestamp(input.validatedAt, 'Validation timestamp')
        : new Date().toISOString();

    const sourceImageUri =
      typeof input.sourceImageUri === 'string' ? input.sourceImageUri.trim() : '';
    if (!sourceImageUri) {
      throw new EphemeraStorageError('INVALID_INPUT', 'A photograph is required before saving.');
    }

    if (input.id !== undefined) {
      const existing = await getTicketById(db, ticketId);
      if (existing) {
        throw new EphemeraStorageError('DUPLICATE_TICKET');
      }
    }

    const storedImage = await saveTicketImage(sourceImageUri, ticketId);
    copiedImageRef = storedImage.imageRef;

    if (!imageExists(storedImage.imageRef)) {
      throw new EphemeraStorageError('FILE_COPY_FAILED');
    }

    return await createTicket(db, {
      id: ticketId,
      title,
      caption,
      backNote,
      templateType,
      imageUri: storedImage.imageRef,
      locationName,
      momentAt,
      validatedAt,
    });
  } catch (error) {
    if (copiedImageRef) {
      try {
        await deleteTicketImage(copiedImageRef);
      } catch (cleanupError) {
        logStorageError('saveValidatedTicket.rollbackImage', cleanupError);
      }
    }

    logStorageError('saveValidatedTicket', error);
    throw classifySqliteError(error);
  } finally {
    inFlightTicketSaves.delete(ticketId);
  }
}

/**
 * Deletes a saved ticket record from SQLite and removes its permanently stored image
 * only when no remaining ticket references the same file path.
 */
export async function deleteSavedTicket(
  db: SQLiteDatabase,
  id: string
): Promise<DeleteSavedTicketResult> {
  const deletion = await deleteTicketRecord(db, id);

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

  const imageDeleted = await deleteTicketImage(deletion.imageUri);
  return {
    deleted: true,
    imageDeleted,
  };
}

/**
 * Resolves a saved ticket's stored image reference into a local URI usable by React Native `<Image>`.
 */
export function getTicketImageUri(ticket: Pick<TicketRecord, 'imageUri'>): string {
  return resolveImageUri(ticket.imageUri);
}
