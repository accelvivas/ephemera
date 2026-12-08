import { colors } from '@/theme/tokens';
import type { TicketFilter, TicketTemplateType } from '@/types/ticket';

export interface TemplateDefinition {
  readonly id: TicketTemplateType;
  readonly name: string;
  readonly uppercaseName: string;
  readonly shortFilterLabel: string;
  readonly subtitle: string;
  readonly emptyFilterTitle: string;
  readonly requiresThermalPhoto: boolean;
  readonly gridWidthFactor: number;
  readonly editorNaturalWidth: number;
  readonly editorFallbackScale: number;
  readonly exportLogicalWidth: number;
  readonly maxWidths: {
    readonly detail: number;
    readonly seal: number;
    readonly stack: number;
    readonly editor: number;
    readonly modal: number;
  };
  readonly palette: {
    readonly paper: string;
    readonly paperDeep: string;
    readonly ink: string;
    readonly muted: string;
    readonly accent: string;
    readonly rule: string;
  };
}

export const TEMPLATE_REGISTRY: Record<TicketTemplateType, TemplateDefinition> = {
  classic_stub: {
    id: 'classic_stub',
    name: 'Classic Stub',
    uppercaseName: 'CLASSIC STUB',
    shortFilterLabel: 'Classic',
    subtitle: 'Cardstock Stub',
    emptyFilterTitle: 'No Classic Stubs yet.',
    requiresThermalPhoto: false,
    gridWidthFactor: 1,
    editorNaturalWidth: 312,
    editorFallbackScale: 0.54,
    exportLogicalWidth: 368,
    maxWidths: {
      detail: 368,
      seal: 368,
      stack: 364,
      editor: 320,
      modal: 368,
    },
    palette: {
      paper: colors.ticketPaper,
      paperDeep: colors.ticketPaperDeep,
      ink: colors.ticketInk,
      muted: colors.ticketMuted,
      accent: colors.sealStamp,
      rule: colors.ticketRule,
    },
  },
  thermal_receipt: {
    id: 'thermal_receipt',
    name: 'Thermal Receipt',
    uppercaseName: 'THERMAL RECEIPT',
    shortFilterLabel: 'Thermal',
    subtitle: 'Mono Thermal',
    emptyFilterTitle: 'No Thermal Receipts yet.',
    requiresThermalPhoto: true,
    gridWidthFactor: 0.84,
    editorNaturalWidth: 264,
    editorFallbackScale: 0.56,
    exportLogicalWidth: 292,
    maxWidths: {
      detail: 292,
      seal: 292,
      stack: 286,
      editor: 264,
      modal: 292,
    },
    palette: {
      paper: colors.thermalPaper,
      paperDeep: colors.thermalSecondaryPaper,
      ink: colors.thermalInk,
      muted: colors.thermalMuted,
      accent: colors.thermalInk,
      rule: colors.thermalRule,
    },
  },
  boarding_pass: {
    id: 'boarding_pass',
    name: 'Boarding Pass',
    uppercaseName: 'BOARDING PASS',
    shortFilterLabel: 'Boarding',
    subtitle: 'Journey Keepsake',
    emptyFilterTitle: 'No Boarding Passes yet.',
    requiresThermalPhoto: false,
    gridWidthFactor: 1,
    editorNaturalWidth: 316,
    editorFallbackScale: 0.54,
    exportLogicalWidth: 368,
    maxWidths: {
      detail: 368,
      seal: 368,
      stack: 364,
      editor: 320,
      modal: 368,
    },
    palette: {
      paper: '#F0EBDD',
      paperDeep: '#E5DEC9',
      ink: '#263B46',
      muted: '#676D68',
      accent: '#943F2C',
      rule: 'rgba(38, 59, 70, 0.22)',
    },
  },
  polaroid_stub: {
    id: 'polaroid_stub',
    name: 'Polaroid Stub',
    uppercaseName: 'POLAROID STUB',
    shortFilterLabel: 'Polaroid',
    subtitle: 'Instant Print',
    emptyFilterTitle: 'No Polaroid Stubs yet.',
    requiresThermalPhoto: false,
    gridWidthFactor: 0.96,
    editorNaturalWidth: 304,
    editorFallbackScale: 0.55,
    exportLogicalWidth: 356,
    maxWidths: {
      detail: 356,
      seal: 356,
      stack: 352,
      editor: 312,
      modal: 356,
    },
    palette: {
      paper: '#EEE9DE',
      paperDeep: '#E3DDD0',
      ink: '#3D3731',
      muted: '#81796E',
      accent: '#A55B49',
      rule: 'rgba(61, 55, 49, 0.20)',
    },
  },
};

export const TEMPLATE_LIST: readonly TemplateDefinition[] = [
  TEMPLATE_REGISTRY.classic_stub,
  TEMPLATE_REGISTRY.thermal_receipt,
  TEMPLATE_REGISTRY.boarding_pass,
  TEMPLATE_REGISTRY.polaroid_stub,
];

export const ARCHIVE_FILTER_OPTIONS: readonly {
  readonly id: TicketFilter;
  readonly label: string;
}[] = [
  { id: 'all', label: 'All' },
  { id: 'classic_stub', label: TEMPLATE_REGISTRY.classic_stub.shortFilterLabel },
  { id: 'thermal_receipt', label: TEMPLATE_REGISTRY.thermal_receipt.shortFilterLabel },
  { id: 'boarding_pass', label: TEMPLATE_REGISTRY.boarding_pass.shortFilterLabel },
  { id: 'polaroid_stub', label: TEMPLATE_REGISTRY.polaroid_stub.shortFilterLabel },
];

export function getTemplateDefinition(templateType: TicketTemplateType): TemplateDefinition {
  return TEMPLATE_REGISTRY[templateType];
}
