import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { getTemplateDefinition } from '@/components/ticket/template-registry';
import { createTicketRenderModelFromRecord } from '@/components/ticket/ticket-render-model';
import { TicketRenderer } from '@/components/ticket/ticket-renderer';
import type { ArchiveTicket } from '@/database/ticketRepository';
import { getCachedThermalArchivePhoto, prepareThermalArchivePhoto } from '@/services/archivePhoto';
import { isAppOwnedImageRef, resolveImageUri } from '@/services/imageStorage';
import type { TicketRecord } from '@/types/ticket';

function resolveArchivePhoto(imageRef: string) {
  try {
    return resolveImageUri(imageRef);
  } catch {
    return null;
  }
}

export const ArchivedTicket = memo(function ArchivedTicket({ ticket, width, onOpen }: {
  readonly ticket: ArchiveTicket | TicketRecord;
  readonly width: number;
  readonly onOpen?: (id: string) => void;
}) {
  const { imageUri: imageRef, templateType } = ticket;
  const templateDef = getTemplateDefinition(templateType);
  const isThermal = templateDef.requiresThermalPhoto;
  const validRef = isAppOwnedImageRef(imageRef);
  const [prepared, setPrepared] = useState<{ ref: string; uri: string | null } | undefined>(() => {
    if (!isThermal || !validRef) return undefined;
    const cachedUri = getCachedThermalArchivePhoto(imageRef);
    return cachedUri ? { ref: imageRef, uri: cachedUri } : undefined;
  });

  useEffect(() => {
    if (!isThermal || !validRef) return;
    const cachedUri = getCachedThermalArchivePhoto(imageRef);
    if (cachedUri) {
      setPrepared((current) =>
        current?.ref === imageRef && current.uri === cachedUri
          ? current
          : { ref: imageRef, uri: cachedUri }
      );
      return;
    }
    let active = true;
    void prepareThermalArchivePhoto(imageRef, () => active).then((uri) => {
      if (active) setPrepared({ ref: imageRef, uri });
    });
    return () => { active = false; };
  }, [imageRef, isThermal, validRef]);

  const model = useMemo(() => {
    const photo = !validRef ? null : isThermal
      ? prepared?.ref === imageRef ? prepared.uri : null
      : resolveArchivePhoto(imageRef);
    return {
      ...createTicketRenderModelFromRecord(ticket, photo),
      imageLoading: isThermal && validRef && prepared?.ref !== imageRef,
    };
  }, [imageRef, isThermal, prepared, ticket, validRef]);

  const surface = <TicketRenderer model={model} mode={onOpen ? 'thumbnail' : 'detail'} width={width} />;
  if (!onOpen) return surface;

  return (
    <Pressable
      accessibilityLabel={`${model.title}, ${templateDef.name}, ${model.formattedDate}, ${model.serialLabel}`}
      accessibilityRole="button"
      onPress={() => onOpen(ticket.id)}
      style={({ pressed }) => [styles.touch, pressed && styles.pressed]}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {surface}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  touch: { alignItems: 'center', alignSelf: 'stretch' },
  pressed: { opacity: 0.78 },
});
