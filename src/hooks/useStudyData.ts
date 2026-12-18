import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/useAuth';
import {
  fetchAllPlans,
  fetchDay,
  fetchMocks,
  fetchProfile,
  fetchRevisions,
  fetchSettings,
  fetchStudyStreak,
  fetchSubjectData,
  fetchTasksRange,
  fetchTemplates,
  fetchTimerState,
  queryKeys,
} from '@/lib/database';
import { isNetworkError } from '@/lib/errors';

export function useProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.profile(user?.id ?? 'none'),
    queryFn: () => fetchProfile(user!.id),
    enabled: Boolean(user),
    staleTime: 5 * 60_000,
  });
}

export function useSettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.settings(user?.id ?? 'none'),
    queryFn: () => fetchSettings(user!.id),
    enabled: Boolean(user),
    staleTime: 60_000,
  });
}

export function useSubjectData() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.subjects(user?.id ?? 'none'),
    queryFn: () => fetchSubjectData(user!.id),
    enabled: Boolean(user),
    staleTime: 30_000,
  });
}

export function useTemplates() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.templates(user?.id ?? 'none'),
    queryFn: () => fetchTemplates(user!.id),
    enabled: Boolean(user),
    staleTime: 30_000,
  });
}

export function useDay(date: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.day(user?.id ?? 'none', date),
    queryFn: () => fetchDay(user!.id, date),
    enabled: Boolean(user && date),
    staleTime: 15_000,
    retry: (failureCount, error) => !isNetworkError(error) && failureCount < 1,
  });
}

export function useMocks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.mocks(user?.id ?? 'none'),
    queryFn: () => fetchMocks(user!.id),
    enabled: Boolean(user),
    staleTime: 20_000,
  });
}

export function useRevisions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.revisions(user?.id ?? 'none'),
    queryFn: () => fetchRevisions(user!.id),
    enabled: Boolean(user),
    staleTime: 20_000,
  });
}

export function useTimerStateQuery() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.timer(user?.id ?? 'none'),
    queryFn: () => fetchTimerState(user!.id),
    enabled: Boolean(user),
    staleTime: 10_000,
    retry: (failureCount, error) => !isNetworkError(error) && failureCount < 1,
  });
}

export function useStudyStreak() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.streak(user?.id ?? 'none'),
    queryFn: fetchStudyStreak,
    enabled: Boolean(user),
    staleTime: 45_000,
  });
}

export function useAllPlans(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.plans(user?.id ?? 'none'),
    queryFn: () => fetchAllPlans(user!.id),
    enabled: Boolean(user) && enabled,
    staleTime: 30_000,
  });
}

export function useTasksRange(start: string, end: string, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.taskRange(user?.id ?? 'none', start, end),
    queryFn: () => fetchTasksRange(user!.id, start, end),
    enabled: Boolean(user) && enabled && Boolean(start && end),
    staleTime: 20_000,
  });
}
