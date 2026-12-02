import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { logStorageError } from '@/database/errors';
import {
  loadSecurityPreferences,
  saveAppLockPreference,
  saveScreenCapturePreference,
} from '@/services/securityPreferences';

export type AppLockStatus =
  | 'initializing'
  | 'unlocked'
  | 'locked'
  | 'authenticating'
  | 'unavailable';

export interface SecurityToggleOutcome {
  readonly ok: boolean;
  readonly message?: string;
}

export interface AppSecurityContextValue {
  readonly lockStatus: AppLockStatus;
  readonly appLockEnabled: boolean;
  readonly screenCaptureProtected: boolean;
  readonly secureStoreAvailable: boolean;
  readonly deviceAuthAvailable: boolean;
  readonly isAppInactive: boolean;
  readonly authError: string | null;
  readonly unlock: () => Promise<boolean>;
  readonly lockNow: () => void;
  readonly setAppLockEnabled: (enabled: boolean) => Promise<SecurityToggleOutcome>;
  readonly setScreenCaptureProtected: (enabled: boolean) => Promise<SecurityToggleOutcome>;
  readonly runWithExternalActivityProtection: <T>(operation: () => Promise<T>) => Promise<T>;
}

const SCREEN_CAPTURE_KEY = 'ephemera-privacy-protection';

const AppSecurityContext = createContext<AppSecurityContextValue | null>(null);

async function checkDeviceAuthSupport(): Promise<boolean> {
  try {
    const [hasHardware, isEnrolled, enrolledLevel] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
    ]);
    return (
      (hasHardware && isEnrolled) ||
      enrolledLevel !== LocalAuthentication.SecurityLevel.NONE
    );
  } catch (error) {
    logStorageError('appSecurity.checkSupport', error);
    return false;
  }
}

export function AppSecurityProvider({ children }: PropsWithChildren) {
  const [lockStatus, setLockStatus] = useState<AppLockStatus>('initializing');
  const [appLockEnabled, setAppLockEnabledState] = useState(false);
  const [screenCaptureProtected, setScreenCaptureProtectedState] = useState(false);
  const [secureStoreAvailable, setSecureStoreAvailable] = useState(true);
  const [deviceAuthAvailable, setDeviceAuthAvailable] = useState(false);
  const [isAppInactive, setIsAppInactive] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const appLockEnabledRef = useRef(false);
  const isAuthenticatingRef = useRef(false);
  const externalActivityCountRef = useRef(0);
  const lastAppStateRef = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus | null | undefined) ?? 'active'
  );

  useEffect(() => {
    appLockEnabledRef.current = appLockEnabled;
  }, [appLockEnabled]);

  // Load persisted security preferences & device capabilities on cold launch
  useEffect(() => {
    let active = true;
    void Promise.all([loadSecurityPreferences(), checkDeviceAuthSupport()]).then(
      ([prefs, authSupported]) => {
        if (!active) return;
        setSecureStoreAvailable(prefs.secureStoreAvailable);
        setDeviceAuthAvailable(authSupported);
        setAppLockEnabledState(prefs.appLockEnabled);
        appLockEnabledRef.current = prefs.appLockEnabled;
        setScreenCaptureProtectedState(prefs.screenCaptureProtected);
        setLockStatus(prefs.appLockEnabled ? 'locked' : 'unlocked');
      }
    );
    return () => {
      active = false;
    };
  }, []);

  // Synchronize native screen-capture & app-switcher protection when toggled
  useEffect(() => {
    let cancelled = false;

    async function syncScreenCapture() {
      try {
        const available = await ScreenCapture.isAvailableAsync();
        if (!available || cancelled) return;

        if (screenCaptureProtected) {
          await ScreenCapture.preventScreenCaptureAsync(SCREEN_CAPTURE_KEY);
          if (Platform.OS === 'ios') {
            await ScreenCapture.enableAppSwitcherProtectionAsync(0.85);
          }
        } else {
          await ScreenCapture.allowScreenCaptureAsync(SCREEN_CAPTURE_KEY);
          if (Platform.OS === 'ios') {
            await ScreenCapture.disableAppSwitcherProtectionAsync();
          }
        }
      } catch (error) {
        logStorageError('appSecurity.screenCapture', error);
      }
    }

    void syncScreenCapture();
    return () => {
      cancelled = true;
    };
  }, [screenCaptureProtected]);

  // Lifecycle listener for app-switcher privacy mask and automatic background relocking
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const previous = lastAppStateRef.current;
      lastAppStateRef.current = nextState;

      if (nextState === 'active') {
        setIsAppInactive(false);
        return;
      }

      // Ignore transient inactive states caused by the system auth prompt itself
      if (isAuthenticatingRef.current) {
        return;
      }

      setIsAppInactive(true);

      // Relock when genuinely backgrounded (unless temporarily inside an app-initiated picker/share)
      if (
        nextState === 'background' &&
        previous !== 'background' &&
        appLockEnabledRef.current &&
        externalActivityCountRef.current === 0
      ) {
        setAuthError(null);
        setLockStatus('locked');
      }
    });

    return () => subscription.remove();
  }, []);

  const promptSystemAuth = useCallback(
    async (promptMessage: string): Promise<{ success: boolean; error?: string }> => {
      if (isAuthenticatingRef.current) {
        return { success: false };
      }

      isAuthenticatingRef.current = true;
      try {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage,
          cancelLabel: 'Cancel',
          disableDeviceFallback: false,
        });
        if (result.success) {
          return { success: true };
        }
        return {
          success: false,
          error:
            result.error === 'user_cancel' || result.error === 'system_cancel'
              ? 'Authentication canceled.'
              : 'Authentication did not succeed. Please try again.',
        };
      } catch (error) {
        logStorageError('appSecurity.authenticate', error);
        return {
          success: false,
          error: 'Device authentication is currently unavailable.',
        };
      } finally {
        // Brief release delay so AppState returning to 'active' after system prompt never relocks
        setTimeout(() => {
          isAuthenticatingRef.current = false;
        }, 250);
      }
    },
    []
  );

  const unlock = useCallback(async (): Promise<boolean> => {
    if (!appLockEnabledRef.current) {
      setLockStatus('unlocked');
      setAuthError(null);
      return true;
    }

    const supported = await checkDeviceAuthSupport();
    setDeviceAuthAvailable(supported);
    if (!supported) {
      setAuthError(
        'Device biometrics or screen lock are not configured. Re-enable a device screen lock in Android Settings to unlock.'
      );
      setLockStatus('locked');
      return false;
    }

    setAuthError(null);
    setLockStatus('authenticating');

    const outcome = await promptSystemAuth('Unlock ephemera');
    if (outcome.success) {
      setLockStatus('unlocked');
      setAuthError(null);
      return true;
    }

    setLockStatus('locked');
    setAuthError(outcome.error ?? 'Authentication required to view your archive.');
    return false;
  }, [promptSystemAuth]);

  const lockNow = useCallback(() => {
    if (!appLockEnabledRef.current) return;
    setAuthError(null);
    setLockStatus('locked');
  }, []);

  const setAppLockEnabled = useCallback(
    async (nextEnabled: boolean): Promise<SecurityToggleOutcome> => {
      if (nextEnabled === appLockEnabledRef.current) {
        return { ok: true };
      }

      if (!secureStoreAvailable) {
        return {
          ok: false,
          message: 'Secure preference storage is unavailable on this device.',
        };
      }

      const supported = await checkDeviceAuthSupport();
      setDeviceAuthAvailable(supported);

      if (nextEnabled && !supported) {
        return {
          ok: false,
          message:
            'No device screen lock or biometrics are enrolled. Configure one in your device Settings first.',
        };
      }

      const authOutcome = await promptSystemAuth(
        nextEnabled ? 'Authenticate to enable App Lock' : 'Authenticate to disable App Lock'
      );

      if (!authOutcome.success) {
        return {
          ok: false,
          message: authOutcome.error ?? 'Authentication is required to change App Lock.',
        };
      }

      try {
        await saveAppLockPreference(nextEnabled);
        appLockEnabledRef.current = nextEnabled;
        setAppLockEnabledState(nextEnabled);
        setLockStatus('unlocked');
        setAuthError(null);
        return { ok: true };
      } catch (error) {
        logStorageError('appSecurity.saveAppLock', error);
        return {
          ok: false,
          message: 'Unable to save App Lock preference.',
        };
      }
    },
    [promptSystemAuth, secureStoreAvailable]
  );

  const setScreenCaptureProtected = useCallback(
    async (nextEnabled: boolean): Promise<SecurityToggleOutcome> => {
      try {
        if (secureStoreAvailable) {
          await saveScreenCapturePreference(nextEnabled);
        }
        setScreenCaptureProtectedState(nextEnabled);
        return { ok: true };
      } catch (error) {
        logStorageError('appSecurity.saveScreenCapture', error);
        return {
          ok: false,
          message: 'Unable to update screen-capture protection.',
        };
      }
    },
    [secureStoreAvailable]
  );

  const runWithExternalActivityProtection = useCallback(
    async <T,>(operation: () => Promise<T>): Promise<T> => {
      externalActivityCountRef.current += 1;
      try {
        return await operation();
      } finally {
        setTimeout(() => {
          externalActivityCountRef.current = Math.max(0, externalActivityCountRef.current - 1);
        }, 1200);
      }
    },
    []
  );

  const value = useMemo<AppSecurityContextValue>(
    () => ({
      lockStatus,
      appLockEnabled,
      screenCaptureProtected,
      secureStoreAvailable,
      deviceAuthAvailable,
      isAppInactive,
      authError,
      unlock,
      lockNow,
      setAppLockEnabled,
      setScreenCaptureProtected,
      runWithExternalActivityProtection,
    }),
    [
      appLockEnabled,
      authError,
      deviceAuthAvailable,
      isAppInactive,
      lockNow,
      lockStatus,
      runWithExternalActivityProtection,
      screenCaptureProtected,
      secureStoreAvailable,
      setAppLockEnabled,
      setScreenCaptureProtected,
      unlock,
    ]
  );

  return <AppSecurityContext.Provider value={value}>{children}</AppSecurityContext.Provider>;
}

export function useAppSecurity(): AppSecurityContextValue {
  const ctx = useContext(AppSecurityContext);
  if (!ctx) {
    throw new Error('useAppSecurity must be used within AppSecurityProvider.');
  }
  return ctx;
}
