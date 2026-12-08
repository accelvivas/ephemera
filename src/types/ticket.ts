export const TICKET_TEMPLATES = [
  'classic_stub',
  'thermal_receipt',
  'boarding_pass',
  'polaroid_stub',
] as const;

export type TicketTemplateType = (typeof TICKET_TEMPLATES)[number];

export type TicketFilter = 'all' | TicketTemplateType;

export type PhotoDraftSource = 'camera' | 'gallery';

export interface PhotoDraft {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
  readonly source: PhotoDraftSource;
  readonly mimeType?: string | null;
  readonly fileName?: string | null;
  readonly selectedAt: string;
}

export const TICKET_CONSTRAINTS = {
  titleMaxLength: 30,
  captionMaxLength: 100,
  backNoteMaxLength: 280,
  locationNameMaxLength: 100,
  serialPaddingDigits: 5,
} as const;

/**
 * Validated, permanently saved ticket stub retrieved from local SQLite storage.
 */
export interface TicketRecord {
  readonly id: string;
  readonly serialNumber: number;
  readonly title: string;
  readonly caption: string | null;
  readonly backNote: string | null;
  readonly templateType: TicketTemplateType;
  readonly imageUri: string;
  readonly locationName: string | null;
  readonly momentAt: string;
  readonly createdAt: string;
  readonly validatedAt: string;
}

/**
 * Validated payload required to insert a finalized ticket record into SQLite.
 * `imageUri` must already be an Ephemera-owned permanent image reference.
 */
export interface CreateTicketInput {
  readonly id?: string;
  readonly title: string;
  readonly caption?: string | null;
  readonly backNote?: string | null;
  readonly templateType: TicketTemplateType;
  readonly imageUri: string;
  readonly locationName?: string | null;
  readonly momentAt: string;
  readonly validatedAt?: string;
}

/**
 * Validated payload required to persist a finalized ticket and copy its image
 * from temporary capture/picker storage into permanent app storage.
 */
export interface SaveValidatedTicketInput {
  readonly id?: string;
  readonly title: string;
  readonly caption?: string | null;
  readonly backNote?: string | null;
  readonly templateType: TicketTemplateType;
  readonly sourceImageUri: string;
  readonly locationName?: string | null;
  readonly momentAt: string;
  readonly validatedAt?: string;
}

/**
 * Fields permitted during ordinary editing of an already-saved ticket.
 * Immutable identity and validation metadata are intentionally excluded.
 */
export interface UpdateTicketInput {
  readonly title?: string;
  readonly caption?: string | null;
  readonly backNote?: string | null;
  readonly locationName?: string | null;
}

/**
 * Unfinished ticket draft held in UI/application state before Tear-to-Seal.
 * Intentionally distinct from TicketRecord so drafts cannot be treated as saved stubs.
 */
export interface TicketDraft {
  readonly id: string;
  readonly status: 'draft';
  readonly templateType: TicketTemplateType;
  readonly photo: PhotoDraft | null;
  readonly title: string;
  readonly caption: string;
  readonly backNote: string;
  readonly locationName: string;
  readonly momentAt: string;
}

export interface DeleteSavedTicketResult {
  readonly deleted: boolean;
  readonly imageDeleted: boolean;
  readonly cleanupPending?: boolean;
}

export function isTicketTemplateType(value: unknown): value is TicketTemplateType {
  return typeof value === 'string' && (TICKET_TEMPLATES as readonly string[]).includes(value);
}

export function formatSerialNumber(serialNumber: number): string {
  if (!Number.isInteger(serialNumber) || serialNumber < 1) {
    throw new RangeError('Serial number must be a positive integer.');
  }

  return String(serialNumber).padStart(TICKET_CONSTRAINTS.serialPaddingDigits, '0');
}
