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
import type { PhotoDraft, TicketDraft, TicketTemplateType } from '@/types/ticket';

function createEmptyDraft(): TicketDraft {
  return {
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

interface TicketDraftContextValue {
  readonly draft: TicketDraft;
  readonly setTemplateType: (templateType: TicketTemplateType) => void;
  readonly setTitle: (title: string) => void;
  readonly setCaption: (caption: string) => void;
  readonly setBackNote: (backNote: string) => void;
  readonly setLocationName: (locationName: string) => void;
  readonly setMomentAt: (momentAt: string) => void;
  readonly setPhoto: (photo: PhotoDraft) => void;
  readonly resetDraft: () => void;
}

const TicketDraftContext = createContext<TicketDraftContextValue | null>(null);

export function TicketDraftProvider({ children }: PropsWithChildren) {
  const [draft, setDraft] = useState<TicketDraft>(() => createEmptyDraft());
  const activePhotoUriRef = useRef<string | null>(null);

  const setTemplateType = useCallback((templateType: TicketTemplateType) => {
    setDraft((current) => ({ ...current, templateType }));
  }, []);

  const setTitle = useCallback((title: string) => {
    setDraft((current) => ({ ...current, title }));
  }, []);

  const setCaption = useCallback((caption: string) => {
    setDraft((current) => ({ ...current, caption }));
  }, []);

  const setBackNote = useCallback((backNote: string) => {
    setDraft((current) => ({ ...current, backNote }));
  }, []);

  const setLocationName = useCallback((locationName: string) => {
    setDraft((current) => ({ ...current, locationName }));
  }, []);

  const setMomentAt = useCallback((momentAt: string) => {
    setDraft((current) => ({ ...current, momentAt }));
  }, []);

  const setPhoto = useCallback((nextPhoto: PhotoDraft) => {
    const previousUri = activePhotoUriRef.current;
    activePhotoUriRef.current = nextPhoto.uri;
    setDraft((current) => ({ ...current, photo: nextPhoto }));

    if (previousUri && previousUri !== nextPhoto.uri) {
      void deleteDraftImage(previousUri);
    }
  }, []);

  const resetDraft = useCallback(() => {
    const previousUri = activePhotoUriRef.current;
    activePhotoUriRef.current = null;
    setDraft(createEmptyDraft());

    if (previousUri) {
      void deleteDraftImage(previousUri);
    }
  }, []);

  const value = useMemo<TicketDraftContextValue>(
    () => ({
      draft,
      setTemplateType,
      setTitle,
      setCaption,
      setBackNote,
      setLocationName,
      setMomentAt,
      setPhoto,
      resetDraft,
    }),
    [
      draft,
      resetDraft,
      setBackNote,
      setCaption,
      setLocationName,
      setMomentAt,
      setPhoto,
      setTemplateType,
      setTitle,
    ]
  );

  return <TicketDraftContext.Provider value={value}>{children}</TicketDraftContext.Provider>;
}

export function useTicketDraft(): TicketDraftContextValue {
  const context = useContext(TicketDraftContext);
  if (!context) {
    throw new Error('useTicketDraft must be used within a <TicketDraftProvider>');
  }
  return context;
}
