import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { Component, useCallback, useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/ui/app-screen';
import { AppText } from '@/components/ui/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { DATABASE_NAME } from '@/database/constants';
import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import { initializeDatabase } from '@/database/migrations';
import { ensureStorageDirectories } from '@/services/imageStorage';
import { colors, spacing } from '@/theme/tokens';

async function initializeEphemeraStorage(db: SQLiteDatabase): Promise<void> {
  await initializeDatabase(db);
  ensureStorageDirectories();
}

interface DatabaseErrorBoundaryProps {
  children: ReactNode;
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

export function DatabaseProvider({ children }: PropsWithChildren) {
  const [attempt, setAttempt] = useState(0);

  const handleRetry = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  return (
    <DatabaseErrorBoundary key={attempt} onRetry={handleRetry}>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={initializeEphemeraStorage}>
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
