import { useLocalSearchParams } from 'expo-router';

import { UnavailableState } from '@/components/ui/unavailable-state';
import { getValidTicketId } from '@/navigation/route-params';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';

export default function StubDetailScreen() {
  const { id: routeId } = useLocalSearchParams<{ id?: string | string[] }>();
  const id = getValidTicketId(routeId);
  const { goBack, goToArchive } = useArchiveNavigation();

  return (
    <UnavailableState
      detail={id ? `REFERENCE / ${id.toUpperCase()}` : 'REFERENCE / INVALID'}
      eyebrow="STUB DETAIL / UNAVAILABLE"
      message={
        id
          ? 'Saved ticket details become available after local persistence is introduced.'
          : 'This ticket reference is missing or invalid, so no record can be opened.'
      }
      onBack={goBack}
      onReturnHome={goToArchive}
      title={id ? 'This stub is not stored yet.' : 'Invalid ticket reference.'}
    />
  );
}
