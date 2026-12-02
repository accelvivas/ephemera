export type EphemeraStorageErrorCode =
  | 'DB_INIT_FAILED'
  | 'UNSUPPORTED_SCHEMA_VERSION'
  | 'DB_CONSTRAINT_VIOLATION'
  | 'DUPLICATE_TICKET'
  | 'INVALID_INPUT'
  | 'INVALID_TICKET_ID'
  | 'TICKET_NOT_FOUND'
  | 'IMAGE_NOT_FOUND'
  | 'FILE_COPY_FAILED'
  | 'FILE_DELETE_FAILED'
  | 'INSUFFICIENT_STORAGE'
  | 'SAVE_INTERRUPTED'
  | 'SAVE_OUTCOME_UNKNOWN'
  | 'STORAGE_OPERATION_FAILED';

const DEFAULT_USER_MESSAGES: Record<EphemeraStorageErrorCode, string> = {
  DB_INIT_FAILED: 'Unable to open your local archive right now. Please try again.',
  UNSUPPORTED_SCHEMA_VERSION:
    'Your local archive was created by a newer version of ephemera and cannot be opened safely.',
  DB_CONSTRAINT_VIOLATION: 'This memory could not be saved because one of its fields is invalid.',
  DUPLICATE_TICKET: 'This memory has already been saved.',
  INVALID_INPUT: 'Please check your ticket details and try again.',
  INVALID_TICKET_ID: 'This ticket reference is invalid.',
  TICKET_NOT_FOUND: 'This ticket could not be found in your archive.',
  IMAGE_NOT_FOUND: 'The selected photograph could not be found.',
  FILE_COPY_FAILED: 'Unable to store the photograph safely in private storage.',
  FILE_DELETE_FAILED: 'Unable to remove the stored photograph file.',
  INSUFFICIENT_STORAGE: 'There is not enough free storage space on this device.',
  SAVE_INTERRUPTED: 'Saving was interrupted before completion. Your existing archive is unchanged.',
  SAVE_OUTCOME_UNKNOWN: 'The save could not be confirmed. Check the archive again before editing this draft.',
  STORAGE_OPERATION_FAILED: 'A local storage error occurred. Please try again.',
};

export class EphemeraStorageError extends Error {
  readonly code: EphemeraStorageErrorCode;
  readonly userMessage: string;
  readonly cause?: unknown;

  constructor(code: EphemeraStorageErrorCode, userMessage?: string, cause?: unknown) {
    const resolvedMessage = userMessage ?? DEFAULT_USER_MESSAGES[code];
    super(resolvedMessage);
    this.name = 'EphemeraStorageError';
    this.code = code;
    this.userMessage = resolvedMessage;
    this.cause = cause;
  }
}

export function isEphemeraStorageError(error: unknown): error is EphemeraStorageError {
  return error instanceof EphemeraStorageError;
}

export function getUserFacingStorageMessage(error: unknown): string {
  if (isEphemeraStorageError(error)) {
    return error.userMessage;
  }

  return DEFAULT_USER_MESSAGES.STORAGE_OPERATION_FAILED;
}

function getRawErrorText(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return '';
}

export function logStorageError(context: string, error: unknown): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const code = isEphemeraStorageError(error) ? error.code : 'UNKNOWN';
    const name = error instanceof Error ? error.name : typeof error;
    const message = getRawErrorText(error);
    console.error(`[EphemeraStorage:${context}] (${code}) ${name}: ${message}`);
  }
}

export function classifySqliteError(
  error: unknown,
  fallbackCode: EphemeraStorageErrorCode = 'STORAGE_OPERATION_FAILED'
): EphemeraStorageError {
  if (isEphemeraStorageError(error)) {
    return error;
  }

  const raw = getRawErrorText(error).toLowerCase();

  if (raw.includes('database or disk is full') || raw.includes('sqlite_full') || raw.includes('enospc')) {
    return new EphemeraStorageError('INSUFFICIENT_STORAGE', undefined, error);
  }

  if (raw.includes('unique constraint failed') && raw.includes('stubs.id')) {
    return new EphemeraStorageError('DUPLICATE_TICKET', undefined, error);
  }

  if (
    raw.includes('unique constraint failed') ||
    raw.includes('check constraint failed') ||
    raw.includes('not null constraint failed') ||
    raw.includes('constraint failed')
  ) {
    return new EphemeraStorageError('DB_CONSTRAINT_VIOLATION', undefined, error);
  }

  if (raw.includes('interrupted') || raw.includes('sqlite_interrupt')) {
    return new EphemeraStorageError('SAVE_INTERRUPTED', undefined, error);
  }

  return new EphemeraStorageError(fallbackCode, undefined, error);
}
