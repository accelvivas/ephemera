import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { DATABASE_NAME } from '@/database/constants';
import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import { initializeDatabase } from '@/database/migrations';
import { pruneThermalArchivePhotoCache } from '@/services/archivePhoto';
import { ensureStorageDirectories, pruneStaleDraftImages } from '@/services/imageStorage';
import { cleanupStaleExportFiles } from '@/services/ticketExportStorage';
import {
  recoverDeleteImageIntents,
  recoverSealImageIntents,
} from '@/services/ticketPersistence';
import { colors, spacing } from '@/theme/tokens';

export type DatabaseInitStatus = 'loading' | 'ready' | 'error';

const DEFERRED_MAINTENANCE_DELAY_MS = 1500;

async function initializeEphemeraStorage(db: SQLiteDatabase): Promise<void> {
  await initializeDatabase(db);
  ensureStorageDirectories();
  await recoverSealImageIntents(db);
  await recoverDeleteImageIntents(db);
}

function runDeferredStorageMaintenance(): void {
  try {
    cleanupStaleExportFiles(new Set());
  } catch {
    // Best-effort cleanup of stale export files.
  }
  pruneThermalArchivePhotoCache();
  pruneStaleDraftImages();
}

interface DatabaseErrorBoundaryProps {
  children: ReactNode;
  onError?: () => void;
  onRetry: () => void;
}

interface DatabaseErrorBoundaryState {
  error: Error | null;
}

class DatabaseErrorBoundary extends Component<
  DatabaseErrorBoundaryProps,
  DatabaseErrorBoundaryState
> {
  state: DatabaseErrorBoundaryState = {
    error: null,
  };

  static getDerivedStateFromError(error: Error): DatabaseErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error): void {
    logStorageError('DatabaseProvider', error);
    this.props.onError?.();
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
    this.props.onRetry();
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <AppScreen>
          <View style={styles.errorContainer}>
            <AppText color={colors.accent} variant="metadata">
              LOCAL ARCHIVE / UNAVAILABLE
            </AppText>
            <AppText accessibilityRole="header" style={styles.title} variant="pageHeading">
              Unable to open storage.
            </AppText>
            <AppText color={colors.textSecondary} style={styles.message} variant="body">
              {getUserFacingStorageMessage(this.state.error)}
            </AppText>
          </View>
          <PrimaryButton label="Retry" onPress={this.handleRetry} />
        </AppScreen>
      );
    }

    return this.props.children;
  }
}

interface DatabaseProviderProps extends PropsWithChildren {
  readonly onStatusChange?: (status: DatabaseInitStatus) => void;
}

export function DatabaseProvider({ children, onStatusChange }: DatabaseProviderProps) {
  const [attempt, setAttempt] = useState(0);
  const maintenanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearMaintenanceTimer = useCallback(() => {
    if (maintenanceTimerRef.current !== null) {
      clearTimeout(maintenanceTimerRef.current);
      maintenanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearMaintenanceTimer, [clearMaintenanceTimer]);

  const handleInit = useCallback(
    async (db: SQLiteDatabase) => {
      await initializeEphemeraStorage(db);
      onStatusChange?.('ready');
      clearMaintenanceTimer();
      maintenanceTimerRef.current = setTimeout(() => {
        maintenanceTimerRef.current = null;
        runDeferredStorageMaintenance();
      }, DEFERRED_MAINTENANCE_DELAY_MS);
    },
    [clearMaintenanceTimer, onStatusChange]
  );

  const handleError = useCallback(() => {
    clearMaintenanceTimer();
    onStatusChange?.('error');
  }, [clearMaintenanceTimer, onStatusChange]);

  const handleRetry = useCallback(() => {
    clearMaintenanceTimer();
    onStatusChange?.('loading');
    setAttempt((current) => current + 1);
  }, [clearMaintenanceTimer, onStatusChange]);

  return (
    <DatabaseErrorBoundary key={attempt} onError={handleError} onRetry={handleRetry}>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={handleInit}>
        {children}
      </SQLiteProvider>
    </DatabaseErrorBoundary>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: spacing.xxxl,
  },
  title: {
    marginTop: spacing.xs,
  },
  message: {
    maxWidth: 420,
    marginTop: spacing.sm,
  },
});
