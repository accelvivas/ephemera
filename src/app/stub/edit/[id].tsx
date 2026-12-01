import { useLocalSearchParams } from 'expo-router';

import { UnavailableState } from '@/components/ui/unavailable-state';
import { getValidTicketId } from '@/navigation/route-params';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';

export default function EditStubScreen() {
  const { id: routeId } = useLocalSearchParams<{ id?: string | string[] }>();
  const id = getValidTicketId(routeId);
  const { goBack, goToArchive } = useArchiveNavigation();

  return (
    <UnavailableState
      detail={id ? `REFERENCE / ${id.toUpperCase()}` : 'REFERENCE / INVALID'}
      eyebrow="EDIT STUB / UNAVAILABLE"
      message={
        id
          ? 'Editing requires a saved local ticket. No ticket records exist in this phase.'
          : 'This ticket reference is missing or invalid, so the editor cannot be opened.'
      }
      onBack={goBack}
      onReturnHome={goToArchive}
      title={id ? 'There is nothing to edit yet.' : 'Invalid ticket reference.'}
    />
  );
}
