import type { SQLiteDatabase } from 'expo-sqlite';

import { classifySqliteError, EphemeraStorageError, logStorageError } from '@/database/errors';
import { allocateNextSerialInTransaction } from '@/database/serialRepository';
import { runExclusiveWriteTransaction } from '@/database/transaction';
import { isAppOwnedImageRef } from '@/services/imageStorage';
import {
  isTicketTemplateType,
  TICKET_CONSTRAINTS,
  type CreateTicketInput,
  type TicketFilter,
  type TicketRecord,
  type TicketTemplateType,
  type UpdateTicketInput,
} from '@/types/ticket';

const TICKET_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

const STUB_SELECT_COLUMNS = `
  id,
  serial_number,
  title,
  caption,
  back_note,
  template_type,
  image_uri,
  location_name,
  moment_at,
  created_at,
  validated_at
`;

interface StubRow {
  id: string;
  serial_number: number;
  title: string;
  caption: string | null;
  back_note: string | null;
  template_type: string;
  image_uri: string;
  location_name: string | null;
  moment_at: string;
  created_at: string;
  validated_at: string;
}

interface CountRow {
  count: number;
}

interface ImageUriRow {
  image_uri: string;
}

export interface DeleteTicketRecordResult {
  readonly deleted: boolean;
  readonly imageUri: string | null;
  readonly isImageStillReferenced: boolean;
}

export function generateTicketUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }

  // RFC 4122 version 4 UUID bits
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

export function isValidTicketId(value: unknown): value is string {
  return typeof value === 'string' && TICKET_ID_PATTERN.test(value.trim());
}

export function assertValidTicketId(value: unknown): string {
  if (!isValidTicketId(value)) {
    throw new EphemeraStorageError('INVALID_TICKET_ID');
  }
  return value.trim();
}

export function normalizeTicketTitle(title: unknown): string {
  if (typeof title !== 'string') {
    throw new EphemeraStorageError('INVALID_INPUT', 'A ticket title is required.');
  }

  const trimmed = title.trim();
  if (trimmed.length === 0) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Ticket title cannot be empty.');
  }

  if (trimmed.length > TICKET_CONSTRAINTS.titleMaxLength) {
    throw new EphemeraStorageError(
      'INVALID_INPUT',
      `Ticket title must be ${TICKET_CONSTRAINTS.titleMaxLength} characters or fewer.`
    );
  }

  return trimmed;
}

export function normalizeOptionalText(
  value: unknown,
  fieldLabel: string,
  maxLength?: number
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new EphemeraStorageError('INVALID_INPUT', `${fieldLabel} must be text.`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (maxLength !== undefined && trimmed.length > maxLength) {
    throw new EphemeraStorageError(
      'INVALID_INPUT',
      `${fieldLabel} must be ${maxLength} characters or fewer.`
    );
  }

  return trimmed;
}

export function normalizeIsoTimestamp(value: unknown, fieldLabel: string): string {
  if (typeof value !== 'string') {
    throw new EphemeraStorageError('INVALID_INPUT', `${fieldLabel} is required.`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || Number.isNaN(Date.parse(trimmed))) {
    throw new EphemeraStorageError('INVALID_INPUT', `${fieldLabel} must be a valid timestamp.`);
  }

  return trimmed;
}

export function assertTicketTemplateType(value: unknown): TicketTemplateType {
  if (!isTicketTemplateType(value)) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Selected ticket template is not supported.');
  }
  return value;
}

function assertValidTicketFilter(filter: unknown): asserts filter is TicketFilter {
  if (filter !== 'all' && !isTicketTemplateType(filter)) {
    throw new EphemeraStorageError('INVALID_INPUT', 'Ticket filter is invalid.');
  }
}

function mapStubRowToTicketRecord(row: StubRow): TicketRecord {
  if (!isTicketTemplateType(row.template_type)) {
    throw new EphemeraStorageError('DB_CONSTRAINT_VIOLATION', 'Stored ticket template is invalid.');
  }

  return {
    id: row.id,
    serialNumber: row.serial_number,
    title: row.title,
    caption: row.caption,
    backNote: row.back_note,
    templateType: row.template_type,
    imageUri: row.image_uri,
    locationName: row.location_name,
    momentAt: row.moment_at,
    createdAt: row.created_at,
    validatedAt: row.validated_at,
  };
}

/**
 * Inserts a finalized, validated ticket record and atomically allocates its serial number.
 * Expects `input.imageUri` to already be an app-owned permanent image reference.
 */
export async function createTicket(
  db: SQLiteDatabase,
  input: CreateTicketInput
): Promise<TicketRecord> {
  const id = input.id !== undefined ? assertValidTicketId(input.id) : generateTicketUuid();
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

  const imageUri = typeof input.imageUri === 'string' ? input.imageUri.trim() : '';
  if (!isAppOwnedImageRef(imageUri)) {
    throw new EphemeraStorageError(
      'INVALID_INPUT',
      'Saved tickets require a permanent app-owned photograph reference.'
    );
  }

  const createdAt = new Date().toISOString();

  try {
    return await runExclusiveWriteTransaction(db, async (txn) => {
      const serialNumber = await allocateNextSerialInTransaction(txn);

      await txn.runAsync(
        `INSERT INTO stubs (
          id,
          serial_number,
          title,
          caption,
          back_note,
          template_type,
          image_uri,
          location_name,
          moment_at,
          created_at,
          validated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          serialNumber,
          title,
          caption,
          backNote,
          templateType,
          imageUri,
          locationName,
          momentAt,
          createdAt,
          validatedAt,
        ]
      );

      return {
        id,
        serialNumber,
        title,
        caption,
        backNote,
        templateType,
        imageUri,
        locationName,
        momentAt,
        createdAt,
        validatedAt,
      };
    });
  } catch (error) {
    logStorageError('createTicket', error);
    throw classifySqliteError(error);
  }
}

export async function getAllTickets(db: SQLiteDatabase): Promise<TicketRecord[]> {
  try {
    const rows = await db.getAllAsync<StubRow>(
      `SELECT ${STUB_SELECT_COLUMNS}
       FROM stubs
       ORDER BY validated_at DESC, serial_number DESC`
    );

    return rows.map(mapStubRowToTicketRecord);
  } catch (error) {
    logStorageError('getAllTickets', error);
    throw classifySqliteError(error);
  }
}

export async function getTicketById(db: SQLiteDatabase, id: string): Promise<TicketRecord | null> {
  if (!isValidTicketId(id)) {
    return null;
  }

  try {
    const row = await db.getFirstAsync<StubRow>(
      `SELECT ${STUB_SELECT_COLUMNS}
       FROM stubs
       WHERE id = ?`,
      [id.trim()]
    );

    return row ? mapStubRowToTicketRecord(row) : null;
  } catch (error) {
    logStorageError('getTicketById', error);
    throw classifySqliteError(error);
  }
}

/**
 * Updates only editable descriptive fields on an existing ticket.
 * UUID, serial number, template type, image reference, moment date, created_at,
 * and validated_at remain immutable.
 */
export async function updateTicket(
  db: SQLiteDatabase,
  id: string,
  updates: UpdateTicketInput
): Promise<TicketRecord | null> {
  const validId = assertValidTicketId(id);

  const assignments: string[] = [];
  const params: (string | null)[] = [];

  if (updates.title !== undefined) {
    assignments.push('title = ?');
    params.push(normalizeTicketTitle(updates.title));
  }

  if (updates.caption !== undefined) {
    assignments.push('caption = ?');
    params.push(
      normalizeOptionalText(updates.caption, 'Caption', TICKET_CONSTRAINTS.captionMaxLength)
    );
  }

  if (updates.backNote !== undefined) {
    assignments.push('back_note = ?');
    params.push(normalizeOptionalText(updates.backNote, 'Back note'));
  }

  if (updates.locationName !== undefined) {
    assignments.push('location_name = ?');
    params.push(normalizeOptionalText(updates.locationName, 'Location'));
  }

  if (assignments.length === 0) {
    return getTicketById(db, validId);
  }

  try {
    return await runExclusiveWriteTransaction(db, async (txn) => {
      const result = await txn.runAsync(
        `UPDATE stubs SET ${assignments.join(', ')} WHERE id = ?`,
        [...params, validId]
      );

      if (result.changes === 0) {
        return null;
      }

      const updatedRow = await txn.getFirstAsync<StubRow>(
        `SELECT ${STUB_SELECT_COLUMNS}
         FROM stubs
         WHERE id = ?`,
        [validId]
      );

      return updatedRow ? mapStubRowToTicketRecord(updatedRow) : null;
    });
  } catch (error) {
    logStorageError('updateTicket', error);
    throw classifySqliteError(error);
  }
}

/**
 * Removes a ticket record from SQLite inside a transaction and reports whether
 * its image reference is still used by any remaining ticket.
 */
export async function deleteTicketRecord(
  db: SQLiteDatabase,
  id: string
): Promise<DeleteTicketRecordResult> {
  const validId = assertValidTicketId(id);

  try {
    return await runExclusiveWriteTransaction(db, async (txn) => {
      const existing = await txn.getFirstAsync<ImageUriRow>(
        'SELECT image_uri FROM stubs WHERE id = ?',
        [validId]
      );

      if (!existing) {
        return {
          deleted: false,
          imageUri: null,
          isImageStillReferenced: false,
        };
      }

      await txn.runAsync('DELETE FROM stubs WHERE id = ?', [validId]);

      const referenceCount = await txn.getFirstAsync<CountRow>(
        'SELECT COUNT(*) AS count FROM stubs WHERE image_uri = ?',
        [existing.image_uri]
      );

      return {
        deleted: true,
        imageUri: existing.image_uri,
        isImageStillReferenced: (referenceCount?.count ?? 0) > 0,
      };
    });
  } catch (error) {
    logStorageError('deleteTicketRecord', error);
    throw classifySqliteError(error);
  }
}

export async function filterTickets(
  db: SQLiteDatabase,
  filter: TicketFilter
): Promise<TicketRecord[]> {
  assertValidTicketFilter(filter);

  if (filter === 'all') {
    return getAllTickets(db);
  }

  try {
    const rows = await db.getAllAsync<StubRow>(
      `SELECT ${STUB_SELECT_COLUMNS}
       FROM stubs
       WHERE template_type = ?
       ORDER BY validated_at DESC, serial_number DESC`,
      [filter]
    );

    return rows.map(mapStubRowToTicketRecord);
  } catch (error) {
    logStorageError('filterTickets', error);
    throw classifySqliteError(error);
  }
}

export async function searchTickets(
  db: SQLiteDatabase,
  query: string,
  filter: TicketFilter = 'all'
): Promise<TicketRecord[]> {
  assertValidTicketFilter(filter);

  const trimmedQuery = typeof query === 'string' ? query.trim() : '';
  if (trimmedQuery.length === 0) {
    return filterTickets(db, filter);
  }

  const escapedQuery = trimmedQuery.replace(/[\\%_]/g, '\\$&');
  const pattern = `%${escapedQuery}%`;

  try {
    const rows =
      filter === 'all'
        ? await db.getAllAsync<StubRow>(
            `SELECT ${STUB_SELECT_COLUMNS}
             FROM stubs
             WHERE (
               LOWER(title) LIKE LOWER(?) ESCAPE '\\'
               OR LOWER(COALESCE(location_name, '')) LIKE LOWER(?) ESCAPE '\\'
             )
             ORDER BY validated_at DESC, serial_number DESC`,
            [pattern, pattern]
          )
        : await db.getAllAsync<StubRow>(
            `SELECT ${STUB_SELECT_COLUMNS}
             FROM stubs
             WHERE template_type = ?
               AND (
                 LOWER(title) LIKE LOWER(?) ESCAPE '\\'
                 OR LOWER(COALESCE(location_name, '')) LIKE LOWER(?) ESCAPE '\\'
               )
             ORDER BY validated_at DESC, serial_number DESC`,
            [filter, pattern, pattern]
          );

    return rows.map(mapStubRowToTicketRecord);
  } catch (error) {
    logStorageError('searchTickets', error);
    throw classifySqliteError(error);
  }
}

export async function countTickets(
  db: SQLiteDatabase,
  filter: TicketFilter = 'all'
): Promise<number> {
  assertValidTicketFilter(filter);

  try {
    const row =
      filter === 'all'
        ? await db.getFirstAsync<CountRow>('SELECT COUNT(*) AS count FROM stubs')
        : await db.getFirstAsync<CountRow>(
            'SELECT COUNT(*) AS count FROM stubs WHERE template_type = ?',
            [filter]
          );

    return row?.count ?? 0;
  } catch (error) {
    logStorageError('countTickets', error);
    throw classifySqliteError(error);
  }
}
