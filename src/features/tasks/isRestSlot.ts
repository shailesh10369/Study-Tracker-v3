import type { Task } from '@/types/database.types';

// Walk stays checkable without adding its minutes to academic progress.
export function isRestSlot(task: Pick<Task, 'is_break' | 'activity_name'>) {
  return task.is_break && task.activity_name.trim().toLowerCase() !== 'walk';
}
