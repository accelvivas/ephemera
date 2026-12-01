import { UnavailableState } from '@/components/ui/unavailable-state';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';

export default function NotFoundScreen() {
  const { goBack, goToArchive } = useArchiveNavigation();

  return (
    <UnavailableState
      detail="ROUTE / NOT FOUND"
      eyebrow="ARCHIVE NAVIGATION"
      message="This address does not match an available Ephemera screen or ticket reference."
      onBack={goBack}
      onReturnHome={goToArchive}
      title="This page is not in the archive."
    />
  );
}
