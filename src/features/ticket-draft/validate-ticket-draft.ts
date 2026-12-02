import { isPreparedDraftImage } from '@/services/imageStorage';
import { isTicketTemplateType, TICKET_CONSTRAINTS, type TicketDraft } from '@/types/ticket';
import { isValidMomentTimestamp } from '@/utils/moment-timestamp';

export function validateTicketDraft(draft: TicketDraft) {
  const title = draft.title.trim();
  const caption = draft.caption.trim();
  const backNote = draft.backNote.trim();
  const locationName = draft.locationName.trim();

  let detailsError: string | null = null;
  if (caption.length > TICKET_CONSTRAINTS.captionMaxLength) {
    detailsError = `Caption must be ${TICKET_CONSTRAINTS.captionMaxLength} characters or fewer.`;
  } else if (backNote.length > TICKET_CONSTRAINTS.backNoteMaxLength) {
    detailsError = `Back note must be ${TICKET_CONSTRAINTS.backNoteMaxLength} characters or fewer.`;
  } else if (locationName.length > TICKET_CONSTRAINTS.locationNameMaxLength) {
    detailsError = `Location must be ${TICKET_CONSTRAINTS.locationNameMaxLength} characters or fewer.`;
  } else if (!isValidMomentTimestamp(draft.momentAt)) {
    detailsError = 'Choose a valid moment date and time.';
  }

  return {
    title: !title ? 'Enter a moment title.' : title.length > TICKET_CONSTRAINTS.titleMaxLength
      ? `Maximum ${TICKET_CONSTRAINTS.titleMaxLength} characters.` : null,
    photo: !draft.photo ? 'Add a photo to continue.' : !isPreparedDraftImage(draft.photo.uri)
      ? 'Your photo is unavailable. Select it again.' : null,
    template: isTicketTemplateType(draft.templateType) ? null : 'Select a supported ticket form.',
    details: detailsError,
  };
}
