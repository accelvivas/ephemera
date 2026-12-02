import type { TicketRecord, TicketTemplateType } from '@/types/ticket';

export type ExportSide = 'front' | 'back';

export type ExportQuality = 'standard' | 'high';

export type ExportBackground = 'transparent' | 'opaque';

export type ExportLifecycleState =
  | 'idle'
  | 'preparing'
  | 'capturing'
  | 'validating'
  | 'ready'
  | 'saving'
  | 'sharing'
  | 'error';

export const EXPORT_RESOLUTION_TARGETS: Record<ExportQuality, number> = {
  standard: 1080,
  high: 2160,
};

export const MAX_EXPORT_PIXELS = 2160 * 4200;

export const EXPORT_OPAQUE_BACKGROUND = '#0A0A0C';

export interface TicketExportRequest {
  readonly operationId: string;
  readonly ticket: TicketRecord;
  readonly side: ExportSide;
  readonly quality: ExportQuality;
  readonly background: ExportBackground;
  readonly allowMissingPhotoPlaceholder?: boolean;
}

export interface TicketExportResult {
  readonly operationId: string;
  readonly uri: string;
  readonly filename: string;
  readonly width: number;
  readonly height: number;
  readonly fileSize: number;
  readonly mimeType: 'image/png';
  readonly side: ExportSide;
  readonly quality: ExportQuality;
  readonly background: ExportBackground;
  readonly hasAlphaChannel: boolean;
  readonly templateType: TicketTemplateType;
}
