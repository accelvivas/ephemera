import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

const writeQueues = new WeakMap<SQLiteDatabase, Promise<void>>();

/**
 * Serializes write transactions per database instance in JS while also using
 * SQLite exclusive transactions on native platforms to prevent lock races.
 */
export async function runExclusiveWriteTransaction<T>(
  db: SQLiteDatabase,
  task: (txn: SQLiteDatabase) => Promise<T>
): Promise<T> {
  const previous = writeQueues.get(db) ?? Promise.resolve();

  let releaseCurrent: () => void = () => undefined;
  const currentGate = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });

  const queued = previous.then(() => currentGate);
  writeQueues.set(db, queued);

  await previous;

  try {
    let result!: T;
    if (Platform.OS !== 'web' && typeof db.withExclusiveTransactionAsync === 'function') {
      await db.withExclusiveTransactionAsync(async (txn) => {
        result = await task(txn);
      });
    } else {
      await db.withTransactionAsync(async () => {
        result = await task(db);
      });
    }
    return result;
  } finally {
    releaseCurrent();
  }
}
