import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { getTemplateDefinition } from '@/components/ticket/template-registry';
import { TicketBack } from '@/components/ticket/ticket-back';
import { createTicketRenderModelFromRecord } from '@/components/ticket/ticket-render-model';
import { TicketRenderer } from '@/components/ticket/ticket-renderer';
import { EphemeraStorageError } from '@/database/errors';
import {
  EXPORT_OPAQUE_BACKGROUND,
  EXPORT_RESOLUTION_TARGETS,
  MAX_EXPORT_PIXELS,
  type ExportBackground,
  type ExportQuality,
  type ExportSide,
} from '@/types/export';
import type { TicketRecord } from '@/types/ticket';

export interface TicketExportSurfaceProps {
  readonly ticket: TicketRecord;
  readonly resolvedPhotoUri: string | null;
  readonly side: ExportSide;
  readonly background: ExportBackground;
  readonly onReadyChange?: (ready: boolean) => void;
}

export interface TicketExportSurfaceHandle {
  readonly isReady: () => boolean;
  readonly getAspectRatio: () => number;
  readonly capturePng: (quality: ExportQuality) => Promise<{
    readonly tmpUri: string;
    readonly expectedAspectRatio: number;
  }>;
}

export const TicketExportSurface = forwardRef<TicketExportSurfaceHandle, TicketExportSurfaceProps>(
  function TicketExportSurface(
    { ticket, resolvedPhotoUri, side, background, onReadyChange },
    ref
  ) {
    const viewRef = useRef<ComponentRef<typeof View> | null>(null);
    const [layoutSize, setLayoutSize] = useState<{ width: number; height: number } | null>(null);
    const [imageReady, setImageReady] = useState<boolean>(
      side === 'back' || resolvedPhotoUri === null
    );

    const logicalWidth = getTemplateDefinition(ticket.templateType).exportLogicalWidth;
    const needsPhotoLoad = side === 'front' && resolvedPhotoUri !== null;

    useEffect(() => {
      setImageReady(!needsPhotoLoad);
    }, [needsPhotoLoad, resolvedPhotoUri, side, ticket.id]);

    const ready = Boolean(layoutSize && layoutSize.width > 0 && layoutSize.height > 0 && imageReady);

    useEffect(() => {
      onReadyChange?.(ready);
    }, [onReadyChange, ready]);

    const model = useMemo(
      () => createTicketRenderModelFromRecord(ticket, resolvedPhotoUri),
      [resolvedPhotoUri, ticket]
    );

    useImperativeHandle(
      ref,
      () => ({
        isReady: () => ready,
        getAspectRatio: () =>
          layoutSize && layoutSize.height > 0 ? layoutSize.width / layoutSize.height : 0.65,
        async capturePng(quality: ExportQuality) {
          if (!viewRef.current || !layoutSize || layoutSize.width <= 0 || layoutSize.height <= 0) {
            throw new EphemeraStorageError(
              'STORAGE_OPERATION_FAILED',
              'This ticket couldn’t be rendered. Please try again.'
            );
          }

          if (!imageReady) {
            throw new EphemeraStorageError(
              'IMAGE_NOT_FOUND',
              'Your original photo is still loading or unavailable.'
            );
          }

          const targetWidth = EXPORT_RESOLUTION_TARGETS[quality];
          const aspectRatio = layoutSize.width / layoutSize.height;
          const targetHeight = Math.round(targetWidth / aspectRatio);

          if (targetWidth * targetHeight > MAX_EXPORT_PIXELS) {
            throw new EphemeraStorageError(
              'STORAGE_OPERATION_FAILED',
              'This resolution couldn’t be generated on your device. Try Standard quality.'
            );
          }

          const tmpUri = await captureRef(viewRef, {
            format: 'png',
            quality: 1,
            result: 'tmpfile',
            width: targetWidth,
            height: targetHeight,
          });

          return {
            tmpUri,
            expectedAspectRatio: aspectRatio,
          };
        },
      }),
      [imageReady, layoutSize, ready]
    );

    return (
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.offscreenHost}
      >
        <View
          ref={viewRef}
          collapsable={false}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setLayoutSize({ width, height });
            }
          }}
          style={[
            styles.captureTarget,
            {
              width: logicalWidth,
              backgroundColor:
                background === 'transparent' ? 'transparent' : EXPORT_OPAQUE_BACKGROUND,
            },
          ]}
        >
          {side === 'front' ? (
            <TicketRenderer
              model={model}
              mode="export"
              onImageReady={() => setImageReady(true)}
              width={logicalWidth}
            />
          ) : (
            <TicketBack
              backNote={ticket.backNote}
              disableShadow
              serialNumber={ticket.serialNumber}
              templateType={ticket.templateType}
              unboundedNote
              validatedAt={ticket.validatedAt}
              width={logicalWidth}
            />
          )}
        </View>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  offscreenHost: {
    position: 'absolute',
    left: -10000,
    top: 0,
    opacity: 1,
  },
  captureTarget: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
