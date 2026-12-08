import { memo } from 'react';

import { BoardingPass } from '@/components/ticket/boarding-pass';
import { ClassicTicket } from '@/components/ticket/classic-ticket';
import { PolaroidStub } from '@/components/ticket/polaroid-stub';
import { ThermalReceipt } from '@/components/ticket/thermal-receipt';
import type {
  TicketRenderMode,
  TicketRenderModel,
} from '@/components/ticket/ticket-render-model';
import type { RenderTearParts } from '@/components/ticket/ticket-seal-parts';

interface TicketRendererProps {
  readonly model: TicketRenderModel;
  readonly mode?: TicketRenderMode;
  readonly width?: number;
  readonly renderTearParts?: RenderTearParts;
  readonly onImageReady?: () => void;
}

export const TicketRenderer = memo(function TicketRenderer({
  model,
  mode = 'preview',
  width,
  renderTearParts,
  onImageReady,
}: TicketRendererProps) {
  switch (model.templateType) {
    case 'thermal_receipt':
      return (
        <ThermalReceipt
          model={model}
          mode={mode}
          onImageReady={onImageReady}
          renderTearParts={renderTearParts}
          width={width}
        />
      );
    case 'boarding_pass':
      return (
        <BoardingPass
          model={model}
          mode={mode}
          onImageReady={onImageReady}
          renderTearParts={renderTearParts}
          width={width}
        />
      );
    case 'polaroid_stub':
      return (
        <PolaroidStub
          model={model}
          mode={mode}
          onImageReady={onImageReady}
          renderTearParts={renderTearParts}
          width={width}
        />
      );
    case 'classic_stub':
    default:
      return (
        <ClassicTicket
          model={model}
          mode={mode}
          onImageReady={onImageReady}
          renderTearParts={renderTearParts}
          width={width}
        />
      );
  }
});
