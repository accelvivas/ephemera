import * as SecureStore from 'expo-secure-store';

import { logStorageError } from '@/database/errors';

const APP_LOCK_KEY = 'ephemera_app_lock_enabled';
const SCREEN_CAPTURE_KEY = 'ephemera_screen_capture_protected';

const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export interface SecurityPreferencesState {
  readonly appLockEnabled: boolean;
  readonly screenCaptureProtected: boolean;
  readonly secureStoreAvailable: boolean;
  readonly readError: boolean;
}

export async function loadSecurityPreferences(): Promise<SecurityPreferencesState> {
  try {
    const available = await SecureStore.isAvailableAsync();
    if (!available) {
      return {
        appLockEnabled: false,
        screenCaptureProtected: false,
        secureStoreAvailable: false,
        readError: false,
      };
    }

    const [lockRaw, captureRaw] = await Promise.all([
      SecureStore.getItemAsync(APP_LOCK_KEY, STORE_OPTIONS),
      SecureStore.getItemAsync(SCREEN_CAPTURE_KEY, STORE_OPTIONS),
    ]);

    return {
      appLockEnabled: lockRaw === 'true',
      screenCaptureProtected: captureRaw === 'true',
      secureStoreAvailable: true,
      readError: false,
    };
  } catch (error) {
    logStorageError('securityPreferences.load', error);
    return {
      appLockEnabled: false,
      screenCaptureProtected: false,
      secureStoreAvailable: false,
      readError: true,
    };
  }
}

export async function saveAppLockPreference(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(APP_LOCK_KEY, enabled ? 'true' : 'false', STORE_OPTIONS);
}

export async function saveScreenCapturePreference(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(SCREEN_CAPTURE_KEY, enabled ? 'true' : 'false', STORE_OPTIONS);
}
