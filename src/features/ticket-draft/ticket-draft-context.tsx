import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { deleteDraftImage } from '@/services/imageStorage';
import { generateTicketUuid } from '@/database/ticketRepository';
import type { PhotoDraft, TicketDraft, TicketTemplateType } from '@/types/ticket';

function createEmptyDraft(): TicketDraft {
  return {
    id: generateTicketUuid(),
    status: 'draft',
    templateType: 'classic_stub',
    photo: null,
    title: '',
    caption: '',
    backNote: '',
    locationName: '',
    momentAt: new Date().toISOString(),
  };
}

export interface TicketDraftActions {
  readonly setTemplateType: (templateType: TicketTemplateType) => void;
  readonly setTitle: (title: string) => void;
  readonly setCaption: (caption: string) => void;
  readonly setBackNote: (backNote: string) => void;
  readonly setLocationName: (locationName: string) => void;
  readonly setMomentAt: (momentAt: string) => void;
  readonly setPhoto: (photo: PhotoDraft) => void;
  readonly resetDraft: () => void;
  readonly setFinalizationLock: (locked: boolean) => void;
}

interface TicketDraftContextValue extends TicketDraftActions {
  readonly draft: TicketDraft;
}

const TicketDraftStateContext = createContext<TicketDraft | null>(null);
const TicketDraftActionsContext = createContext<TicketDraftActions | null>(null);

export function TicketDraftProvider({ children }: PropsWithChildren) {
  const [draft, setDraft] = useState<TicketDraft>(() => createEmptyDraft());
  const activePhotoUriRef = useRef<string | null>(null);
  const finalizationLock = useRef(false);
  const setFinalizationLock = useCallback((locked: boolean) => {
    finalizationLock.current = locked;
  }, []);

  const setTemplateType = useCallback((templateType: TicketTemplateType) => {
    if (finalizationLock.current) return;
    setDraft((current) => ({ ...current, templateType }));
  }, []);

  const setTitle = useCallback((title: string) => {
    if (finalizationLock.current) return;
    setDraft((current) => ({ ...current, title }));
  }, []);

  const setCaption = useCallback((caption: string) => {
    if (finalizationLock.current) return;
    setDraft((current) => ({ ...current, caption }));
  }, []);

  const setBackNote = useCallback((backNote: string) => {
    if (finalizationLock.current) return;
    setDraft((current) => ({ ...current, backNote }));
  }, []);

  const setLocationName = useCallback((locationName: string) => {
    if (finalizationLock.current) return;
    setDraft((current) => ({ ...current, locationName }));
  }, []);

  const setMomentAt = useCallback((momentAt: string) => {
    if (finalizationLock.current) return;
    setDraft((current) => ({ ...current, momentAt }));
  }, []);

  const setPhoto = useCallback((nextPhoto: PhotoDraft) => {
    const previousUri = activePhotoUriRef.current;
    if (finalizationLock.current) {
      if (nextPhoto.uri !== previousUri) void deleteDraftImage(nextPhoto.uri);
      return;
    }
    activePhotoUriRef.current = nextPhoto.uri;
    setDraft((current) => ({ ...current, photo: nextPhoto }));

    if (previousUri && previousUri !== nextPhoto.uri) {
      void deleteDraftImage(previousUri);
    }
  }, []);

  const resetDraft = useCallback(() => {
    if (finalizationLock.current) return;
    const previousUri = activePhotoUriRef.current;
    activePhotoUriRef.current = null;
    setDraft(createEmptyDraft());

    if (previousUri) {
      void deleteDraftImage(previousUri);
    }
  }, []);

  const actions = useMemo<TicketDraftActions>(
    () => ({
      setTemplateType,
      setTitle,
      setCaption,
      setFinalizationLock,
      setBackNote,
      setLocationName,
      setMomentAt,
      setPhoto,
      resetDraft,
    }),
    [
      resetDraft,
      setBackNote,
      setCaption,
      setFinalizationLock,
      setLocationName,
      setMomentAt,
      setPhoto,
      setTemplateType,
      setTitle,
    ]
  );

  return (
    <TicketDraftActionsContext.Provider value={actions}>
      <TicketDraftStateContext.Provider value={draft}>
        {children}
      </TicketDraftStateContext.Provider>
    </TicketDraftActionsContext.Provider>
  );
}

/**
 * Subscribe only to stable draft mutation callbacks without re-rendering when
 * draft text or photo fields change (e.g. ArchiveScreen, CameraScreen).
 */
export function useTicketDraftActions(): TicketDraftActions {
  const actions = useContext(TicketDraftActionsContext);
  if (!actions) {
    throw new Error('useTicketDraftActions must be used within a <TicketDraftProvider>');
  }
  return actions;
}

export function useTicketDraft(): TicketDraftContextValue {
  const draft = useContext(TicketDraftStateContext);
  const actions = useContext(TicketDraftActionsContext);
  if (!draft || !actions) {
    throw new Error('useTicketDraft must be used within a <TicketDraftProvider>');
  }
  return useMemo(() => ({ draft, ...actions }), [actions, draft]);
}
