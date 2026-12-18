import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/useAuth';
import { useSync } from '@/features/sync/useSync';
import { useToast } from '@/components/ui/useToast';
import {
  applyTaskUpdate,
  queryKeys,
  rescheduleTask as rescheduleTaskRpc,
  type RescheduleResult,
} from '@/lib/database';
import { isNetworkError, toAppError } from '@/lib/errors';
import { supabaseConfig } from '@/lib/supabase';
import { cacheSet, enqueueOutbox, isOnline, newOperationId, optimisticTask, setSyncMeta } from '@/lib/offline';
import type { DayData, Task, TaskPatch } from '@/types/database.types';

export interface UpdateTaskVariables {
  task: Task;
  patch: TaskPatch;
  operationId?: string;
}

export interface UpdateTaskResult {
  queued: boolean;
  task: Task;
}

export interface RescheduleVariables {
  task: Task;
  targetDate: string;
  operationId?: string;
}

export interface RescheduleActionResult {
  queued: boolean;
  original: Task;
  continuation: Task | null;
}

function applyOptimistic(day: DayData, task: Task, patch: TaskPatch): DayData {
  const updated = optimisticTask(task, patch);
  let tasks = day.tasks.map((t) => (t.id === updated.id ? updated : t));
  // The same Maths topic is shared by concept learning and question practice.
  if (patch.topic_id !== undefined && updated.topic_key) {
    tasks = tasks.map((t) =>
      t.daily_plan_id === updated.daily_plan_id && t.topic_key === updated.topic_key && t.id !== updated.id
        ? { ...t, topic_id: updated.topic_id, version: t.version + 1, updated_at: updated.updated_at }
        : t,
    );
  }
  return { ...day, tasks };
}

function normalizeTask(task: Task): Task {
  return {
    ...task,
    completion_percentage: Number(task.completion_percentage),
    planned_minutes: Number(task.planned_minutes),
    actual_minutes: Number(task.actual_minutes),
    attempted_questions: Number(task.attempted_questions ?? 0),
    correct_answers: Number(task.correct_answers ?? 0),
    incorrect_answers: Number(task.incorrect_answers ?? 0),
    version: Number(task.version),
  };
}

/**
 * Task updates save optimistically. Online changes go straight to the
 * idempotent database function. If the network is unavailable, the same
 * operation is queued in IndexedDB and replayed later with its unique id.
 */
export function useTaskActions() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const sync = useSync();
  const { toast } = useToast();

  const updateMutation = useMutation<UpdateTaskResult, unknown, UpdateTaskVariables, { previous?: DayData }>({
    networkMode: 'always',
    mutationFn: async ({ task, patch, operationId }) => {
      const opId = operationId ?? newOperationId();
      if (supabaseConfig.configured && !isOnline()) {
        await enqueueOutbox(userId, {
          id: opId,
          kind: 'task_update',
          taskId: task.id,
          patch,
          expectedVersion: task.version,
        });
        return { queued: true, task: optimisticTask(task, patch) };
      }
      try {
        const updated = normalizeTask(await applyTaskUpdate(task.id, patch, task.version, opId));
        await setSyncMeta(userId, { lastSyncedAt: new Date().toISOString() });
        return { queued: false, task: updated };
      } catch (error) {
        if (supabaseConfig.configured && isNetworkError(error)) {
          await enqueueOutbox(userId, {
            id: opId,
            kind: 'task_update',
            taskId: task.id,
            patch,
            expectedVersion: task.version,
          });
          return { queued: true, task: optimisticTask(task, patch) };
        }
        throw error;
      }
    },
    onMutate: async ({ task, patch }) => {
      const key = queryKeys.day(userId, task.scheduled_date);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DayData>(key);
      if (previous) {
        const next = applyOptimistic(previous, task, patch);
        queryClient.setQueryData(key, next);
        void cacheSet(userId, `day:${task.scheduled_date}`, next);
      }
      return { previous };
    },
    onError: (error, { task }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.day(userId, task.scheduled_date), context.previous);
        void cacheSet(userId, `day:${task.scheduled_date}`, context.previous);
      }
      void sync.refreshState();
      toast({
        variant: 'error',
        title: 'Could not save this change',
        description: toAppError(error).userMessage,
      });
    },
    onSuccess: async (result, { task }) => {
      const key = queryKeys.day(userId, task.scheduled_date);
      if (result.queued) {
        // Keep the optimistic day in memory and in the offline cache. The
        // outbox event refreshes the sync indicator.
        toast({
          variant: 'info',
          title: 'Saved on this device',
          description: 'You are offline. This change will sync automatically when you reconnect.',
        });
        return;
      }
      const current = queryClient.getQueryData<DayData>(key);
      if (current) {
        const merged = {
          ...current,
          tasks: current.tasks.map((t) => (t.id === result.task.id ? result.task : t)),
        };
        queryClient.setQueryData(key, merged);
        void cacheSet(userId, `day:${task.scheduled_date}`, merged);
      }
      void sync.refreshState();
      void queryClient.invalidateQueries({ queryKey: queryKeys.streak(userId) });
      void queryClient.invalidateQueries({ queryKey: ['task-range', userId] });
      // Refresh so shared topics and any other client changes are reflected.
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const rescheduleMutation = useMutation<
    RescheduleActionResult,
    unknown,
    RescheduleVariables,
    { previous?: DayData }
  >({
    networkMode: 'always',
    mutationFn: async ({ task, targetDate, operationId }) => {
      const opId = operationId ?? newOperationId();
      if (supabaseConfig.configured && !isOnline()) {
        await enqueueOutbox(userId, {
          id: opId,
          kind: 'reschedule_task',
          taskId: task.id,
          targetDate,
        });
        return { queued: true, original: optimisticTask(task, { status: 'rescheduled' }), continuation: null };
      }
      try {
        const result: RescheduleResult = await rescheduleTaskRpc(task.id, targetDate, opId);
        await setSyncMeta(userId, { lastSyncedAt: new Date().toISOString() });
        return {
          queued: false,
          original: normalizeTask(result.original),
          continuation: result.continuation ? normalizeTask(result.continuation) : null,
        };
      } catch (error) {
        if (supabaseConfig.configured && isNetworkError(error)) {
          await enqueueOutbox(userId, {
            id: opId,
            kind: 'reschedule_task',
            taskId: task.id,
            targetDate,
          });
          return { queued: true, original: optimisticTask(task, { status: 'rescheduled' }), continuation: null };
        }
        throw error;
      }
    },
    onMutate: async ({ task }) => {
      const key = queryKeys.day(userId, task.scheduled_date);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DayData>(key);
      if (previous) {
        const next = applyOptimistic(previous, task, { status: 'rescheduled' });
        queryClient.setQueryData(key, next);
        void cacheSet(userId, `day:${task.scheduled_date}`, next);
      }
      return { previous };
    },
    onError: (error, { task }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.day(userId, task.scheduled_date), context.previous);
        void cacheSet(userId, `day:${task.scheduled_date}`, context.previous);
      }
      toast({
        variant: 'error',
        title: 'Could not move this task',
        description: toAppError(error).userMessage,
      });
    },
    onSuccess: async (result, { task, targetDate }) => {
      if (result.queued) {
        toast({
          variant: 'info',
          title: 'Move queued on this device',
          description: 'The linked task will appear after your connection returns.',
        });
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.day(userId, task.scheduled_date) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.day(userId, targetDate) }),
        queryClient.invalidateQueries({ queryKey: ['task-range', userId] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.streak(userId) }),
      ]);
      void sync.refreshState();
    },
  });

  return {
    updateTask: updateMutation.mutateAsync,
    rescheduleTask: rescheduleMutation.mutateAsync,
    isUpdating: updateMutation.isPending || rescheduleMutation.isPending,
  };
}
