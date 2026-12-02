import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { getArchiveCollection } from '@/database/ticketRepository';
import type { TicketFilter } from '@/types/ticket';

type Collection = Awaited<ReturnType<typeof getArchiveCollection>>;
type Request = {
  readonly query: string;
  readonly filter: TicketFilter;
  readonly revision: number;
  readonly collection?: Collection;
  readonly status: 'loading' | 'ready' | 'error';
};

export function useArchiveCollection(input: string, filter: TicketFilter) {
  const db = useSQLiteContext();
  const query = input.trim();
  const [debounced, setDebounced] = useState('');
  const [request, setRequest] = useState<Request>();
  const [revision, setRevision] = useState(0);
  const [total, setTotal] = useState<number>();
  const effectiveQuery = query ? debounced : '';

  useEffect(() => {
    if (query === effectiveQuery) return;
    const timer = setTimeout(() => setDebounced(query), 180);
    return () => clearTimeout(timer);
  }, [effectiveQuery, query]);

  useFocusEffect(useCallback(() => {
    if (query !== effectiveQuery) return;
    let active = true;
    setRequest((previous) => ({
      query, filter, revision, status: 'loading',
      collection: previous?.query === query && previous.filter === filter
        ? previous.collection : undefined,
    }));
    void getArchiveCollection(db, query, filter).then((collection) => {
      if (!active) return;
      setTotal(collection.total);
      setRequest({ query, filter, revision, status: 'ready', collection });
    }).catch(() => {
      if (!active) return;
      setRequest((previous) => ({ query, filter, revision, status: 'error', collection: previous?.collection }));
    });
    return () => { active = false; };
  }, [db, effectiveQuery, filter, query, revision]));

  const current = request?.query === query && request.filter === filter ? request : undefined;
  const status = query === effectiveQuery && current?.revision === revision ? current.status : 'loading';
  const refresh = useCallback(() => {
    if (status !== 'loading') setRevision((value) => value + 1);
  }, [status]);

  return {
    tickets: current?.collection?.tickets,
    status,
    total,
    refresh,
  };
}
