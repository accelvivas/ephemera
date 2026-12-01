import { useRouter } from 'expo-router';
import { useCallback } from 'react';

export function useArchiveNavigation() {
  const router = useRouter();

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.navigate('/');
  }, [router]);

  const goToArchive = useCallback(() => {
    router.navigate('/');
  }, [router]);

  return { goBack, goToArchive };
}
