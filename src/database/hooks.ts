import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef, useState } from 'react';

import { getUserFacingStorageMessage, logStorageError } from '@/database/errors';
import {
  countTickets,
  filterTickets,
  getAllTickets,
  getTicketById,
  searchTickets,
} from '@/database/ticketRepository';
import {
  deleteSavedTicket,
  getTicketImageUri,
  saveValidatedTicket,
  updateSavedTicketMetadata,
} from '@/services/ticketPersistence';
import type { SaveValidatedTicketInput, TicketFilter, UpdateTicketInput } from '@/types/ticket';

export interface TicketCountState {
  readonly count: number;
  readonly error: string | null;
  readonly isLoaded: boolean;
  readonly refresh: () => Promise<void>;
}

/**
 * Reads the persisted ticket count from SQLite and refreshes when the screen regains focus.
 */
export function useTicketCount(filter: TicketFilter = 'all'): TicketCountState {
  const db = useSQLiteContext();
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const requestIdRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    try {
      const nextCount = await countTickets(db, filter);
      if (requestIdRef.current === requestId) {
        setCount(nextCount);
        setError(null);
        setIsLoaded(true);
      }
    } catch (err) {
      logStorageError('useTicketCount', err);
      if (requestIdRef.current === requestId) {
        setError(getUserFacingStorageMessage(err));
        setIsLoaded(true);
      }
    }
  }, [db, filter]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  return {
    count,
    error,
    isLoaded,
    refresh,
  };
}

/**
 * Exposes ticket repository and persistence operations bound to the active SQLiteProvider instance.
 */
export function useTicketPersistence() {
  const db = useSQLiteContext();

  return useMemo(
    () => ({
      saveTicket: (input: SaveValidatedTicketInput) => saveValidatedTicket(db, input),
      deleteTicket: (id: string) => deleteSavedTicket(db, id),
      getTicketById: (id: string) => getTicketById(db, id),
      getAllTickets: () => getAllTickets(db),
      updateTicket: (id: string, updates: UpdateTicketInput) =>
        updateSavedTicketMetadata(db, id, updates),
      filterTickets: (filter: TicketFilter) => filterTickets(db, filter),
      searchTickets: (query: string, filter: TicketFilter = 'all') =>
        searchTickets(db, query, filter),
      countTickets: (filter: TicketFilter = 'all') => countTickets(db, filter),
      getTicketImageUri,
    }),
    [db]
  );
}
