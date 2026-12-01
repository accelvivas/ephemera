import { UnavailableState } from '@/components/ui/unavailable-state';
import { useArchiveNavigation } from '@/navigation/use-archive-navigation';

export default function SealScreen() {
  const { goBack, goToArchive } = useArchiveNavigation();

  return (
    <UnavailableState
      detail="DRAFT STATUS / NOT AVAILABLE"
      eyebrow="SEAL / GUARDED"
      message="There is no valid ticket draft to seal. The tear interaction and draft validation arrive in a later phase."
      onBack={goBack}
      onReturnHome={goToArchive}
      title="Nothing is ready to seal."
    />
  );
}
