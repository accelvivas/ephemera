import { memo } from 'react';

import { ClassicTicket } from '@/components/ticket/classic-ticket';
import { ThermalReceipt } from '@/components/ticket/thermal-receipt';
import type { RenderTearParts } from '@/components/ticket/ticket-seal-parts';
import type {
  TicketRenderMode,
  TicketRenderModel,
} from '@/components/ticket/ticket-render-model';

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
  if (model.templateType === 'thermal_receipt') {
    return (
      <ThermalReceipt
        model={model}
        mode={mode}
        width={width}
        renderTearParts={renderTearParts}
        onImageReady={onImageReady}
      />
    );
  }

  return (
    <ClassicTicket
      model={model}
      mode={mode}
      width={width}
      renderTearParts={renderTearParts}
      onImageReady={onImageReady}
    />
  );
});
