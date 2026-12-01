import type { SQLiteDatabase } from 'expo-sqlite';

import { TICKET_SERIAL_SEQUENCE_NAME } from '@/database/constants';
import { classifySqliteError, EphemeraStorageError } from '@/database/errors';

interface AllocatedSerialRow {
  serial_number: number;
}

interface NextSerialRow {
  next_value: number;
}

/**
 * Allocates the next monotonic ticket serial number inside an active write transaction.
 * Because this runs inside the ticket insert transaction, failed inserts roll back
 * cleanly while deleted tickets never rewind the persisted counter.
 */
export async function allocateNextSerialInTransaction(txn: SQLiteDatabase): Promise<number> {
  try {
    const updateResult = await txn.runAsync(
      'UPDATE serial_sequences SET next_value = next_value + 1 WHERE sequence_name = ?',
      [TICKET_SERIAL_SEQUENCE_NAME]
    );

    if (updateResult.changes !== 1) {
      throw new EphemeraStorageError(
        'DB_INIT_FAILED',
        'Ticket serial sequence is missing or corrupted.'
      );
    }

    const row = await txn.getFirstAsync<AllocatedSerialRow>(
      'SELECT next_value - 1 AS serial_number FROM serial_sequences WHERE sequence_name = ?',
      [TICKET_SERIAL_SEQUENCE_NAME]
    );

    if (!row || !Number.isInteger(row.serial_number) || row.serial_number < 1) {
      throw new EphemeraStorageError(
        'DB_INIT_FAILED',
        'Unable to allocate a valid ticket serial number.'
      );
    }

    return row.serial_number;
  } catch (error) {
    throw classifySqliteError(error);
  }
}

/**
 * Reads the next serial number that would be allocated without modifying state.
 */
export async function peekNextSerialNumber(db: SQLiteDatabase): Promise<number> {
  try {
    const row = await db.getFirstAsync<NextSerialRow>(
      'SELECT next_value FROM serial_sequences WHERE sequence_name = ?',
      [TICKET_SERIAL_SEQUENCE_NAME]
    );

    if (!row || !Number.isInteger(row.next_value) || row.next_value < 1) {
      throw new EphemeraStorageError(
        'DB_INIT_FAILED',
        'Ticket serial sequence is unavailable.'
      );
    }

    return row.next_value;
  } catch (error) {
    throw classifySqliteError(error);
  }
}
