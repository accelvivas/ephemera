import type { SQLiteDatabase } from 'expo-sqlite';

import { CURRENT_SCHEMA_VERSION, TICKET_SERIAL_SEQUENCE_NAME } from '@/database/constants';
import { EphemeraStorageError, logStorageError } from '@/database/errors';
import { runExclusiveWriteTransaction } from '@/database/transaction';

interface UserVersionRow {
  user_version: number;
}

const MIGRATION_V1_SQL = `
CREATE TABLE IF NOT EXISTS stubs (
  id TEXT PRIMARY KEY NOT NULL,
  serial_number INTEGER UNIQUE NOT NULL CHECK (serial_number >= 1),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 30),
  caption TEXT CHECK (caption IS NULL OR length(caption) <= 100),
  back_note TEXT,
  template_type TEXT NOT NULL CHECK (template_type IN ('classic_stub', 'thermal_receipt')),
  image_uri TEXT NOT NULL CHECK (length(trim(image_uri)) > 0),
  location_name TEXT,
  moment_at TEXT NOT NULL CHECK (length(trim(moment_at)) > 0),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0),
  validated_at TEXT NOT NULL CHECK (length(trim(validated_at)) > 0)
);

CREATE TABLE IF NOT EXISTS serial_sequences (
  sequence_name TEXT PRIMARY KEY NOT NULL,
  next_value INTEGER NOT NULL CHECK (next_value >= 1)
);

INSERT OR IGNORE INTO serial_sequences (sequence_name, next_value)
VALUES ('${TICKET_SERIAL_SEQUENCE_NAME}', 1);

CREATE INDEX IF NOT EXISTS idx_stubs_validated_at
  ON stubs (validated_at DESC, serial_number DESC);

CREATE INDEX IF NOT EXISTS idx_stubs_template_validated_at
  ON stubs (template_type, validated_at DESC, serial_number DESC);
`;

const MIGRATION_V2_SQL = `
CREATE TABLE stubs_v2 (
  id TEXT PRIMARY KEY NOT NULL,
  serial_number INTEGER UNIQUE NOT NULL CHECK (serial_number >= 1),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 30),
  caption TEXT CHECK (caption IS NULL OR length(caption) <= 100),
  back_note TEXT,
  template_type TEXT NOT NULL CHECK (template_type IN ('classic_stub', 'thermal_receipt', 'boarding_pass', 'polaroid_stub')),
  image_uri TEXT NOT NULL CHECK (length(trim(image_uri)) > 0),
  location_name TEXT,
  moment_at TEXT NOT NULL CHECK (length(trim(moment_at)) > 0),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0),
  validated_at TEXT NOT NULL CHECK (length(trim(validated_at)) > 0)
);

INSERT INTO stubs_v2 (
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
)
SELECT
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
FROM stubs;

DROP TABLE stubs;

ALTER TABLE stubs_v2 RENAME TO stubs;

CREATE INDEX IF NOT EXISTS idx_stubs_validated_at
  ON stubs (validated_at DESC, serial_number DESC);

CREATE INDEX IF NOT EXISTS idx_stubs_template_validated_at
  ON stubs (template_type, validated_at DESC, serial_number DESC);
`;

async function configureDatabaseConnection(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync('PRAGMA busy_timeout = 5000;');

  try {
    await db.execAsync('PRAGMA journal_mode = WAL;');
  } catch (error) {
    // Some non-file or web backends may not support WAL; keep default journal mode safely.
    logStorageError('wal_configuration', error);
  }
}

async function getSchemaVersion(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<UserVersionRow>('PRAGMA user_version;');
  return row?.user_version ?? 0;
}

async function applyVersion1Migration(txn: SQLiteDatabase): Promise<void> {
  await txn.execAsync(MIGRATION_V1_SQL);
  await txn.execAsync('PRAGMA user_version = 1;');
}

async function applyVersion2Migration(txn: SQLiteDatabase): Promise<void> {
  await txn.execAsync(MIGRATION_V2_SQL);
  await txn.execAsync('PRAGMA user_version = 2;');
}

/**
 * Configures SQLite settings and applies any pending non-destructive schema migrations.
 * Safe to invoke repeatedly across app restarts.
 */
export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  try {
    await configureDatabaseConnection(db);

    const initialVersion = await getSchemaVersion(db);
    if (initialVersion > CURRENT_SCHEMA_VERSION) {
      throw new EphemeraStorageError('UNSUPPORTED_SCHEMA_VERSION');
    }

    if (initialVersion === CURRENT_SCHEMA_VERSION) {
      return;
    }

    await runExclusiveWriteTransaction(db, async (txn) => {
      const versionInTxn = await getSchemaVersion(txn);

      if (versionInTxn > CURRENT_SCHEMA_VERSION) {
        throw new EphemeraStorageError('UNSUPPORTED_SCHEMA_VERSION');
      }

      if (versionInTxn < 1) {
        await applyVersion1Migration(txn);
      }

      if (versionInTxn < 2) {
        await applyVersion2Migration(txn);
      }
    });
  } catch (error) {
    logStorageError('initializeDatabase', error);
    if (error instanceof EphemeraStorageError) {
      throw error;
    }
    throw new EphemeraStorageError('DB_INIT_FAILED', undefined, error);
  }
}
