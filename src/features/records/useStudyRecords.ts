import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { readEntries, saveEntry, type Kind, type Item } from './store';

export function useEntries(id: string) {
  const query = useQuery({
    queryKey: ['records', id],
    queryFn: () => readEntries(id),
    staleTime: Infinity,
    enabled: !!id,
    networkMode: 'always',
  });
  return query;
}
export function useStudyRecords<T extends Item>(id: string, kind: Kind) {
  const { data, isLoading, error } = useEntries(id);
  const rows = useMemo(
    () => (data ?? []).filter((e) => e.kind === kind && e.payload).map((e) => e.payload as T),
    [data, kind],
  );
  return {
    rows,
    isLoading,
    error,
    save: (row: T) => saveEntry(id, kind, row.id, row),
    remove: (key: string) => saveEntry(id, kind, key, null),
  };
}
