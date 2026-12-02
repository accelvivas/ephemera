import {
  formatSerialNumber,
  type TicketDraft,
  type TicketRecord,
  type TicketTemplateType,
} from '@/types/ticket';
import { formatMomentDate, formatMomentTime } from '@/utils/moment-timestamp';

export type TicketRenderMode = 'preview' | 'thumbnail' | 'detail' | 'export';

export interface TicketRenderModel {
  readonly templateType: TicketTemplateType;
  readonly imageUri: string | null;
  readonly imageWidth?: number;
  readonly imageHeight?: number;
  readonly imageLoading?: boolean;
  readonly title: string;
  readonly caption: string | null;
  readonly locationName: string | null;
  readonly formattedDate: string;
  readonly formattedTime: string;
  readonly serialLabel: string;
  readonly isSealed: boolean;
  readonly validationLabel?: string;
}

export const UNASSIGNED_SERIAL_LABEL = 'NO. ———';

export function createTicketRenderModelFromDraft(draft: TicketDraft): TicketRenderModel {
  const trimmedTitle = draft.title.trim();
  const trimmedCaption = draft.caption.trim();
  const trimmedLocation = draft.locationName.trim();

  return {
    templateType: draft.templateType,
    imageUri: draft.photo?.uri ?? null,
    imageWidth: draft.photo?.width,
    imageHeight: draft.photo?.height,
    title: trimmedTitle,
    caption: trimmedCaption.length > 0 ? trimmedCaption : null,
    locationName: trimmedLocation.length > 0 ? trimmedLocation : null,
    formattedDate: formatMomentDate(draft.momentAt),
    formattedTime: formatMomentTime(draft.momentAt),
    serialLabel: UNASSIGNED_SERIAL_LABEL,
    isSealed: false,
  };
}

export function createTicketRenderModelFromRecord(
  record: Pick<TicketRecord, 'templateType' | 'title' | 'momentAt' | 'serialNumber' | 'validatedAt'>
    & Partial<Pick<TicketRecord, 'caption' | 'locationName'>>,
  resolvedImageUri: string | null
): TicketRenderModel {
  return {
    templateType: record.templateType,
    imageUri: resolvedImageUri,
    title: record.title,
    caption: record.caption ?? null,
    locationName: record.locationName ?? null,
    formattedDate: formatMomentDate(record.momentAt),
    formattedTime: formatMomentTime(record.momentAt),
    serialLabel: `NO. ${formatSerialNumber(record.serialNumber)}`,
    isSealed: true,
    validationLabel: `${formatMomentDate(record.validatedAt)} · ${formatMomentTime(record.validatedAt)}`,
  };
}
