export class AppError extends Error {
  code?: string;
  hint?: string;
  userMessage: string;

  constructor(userMessage: string, options: { code?: string; hint?: string; cause?: unknown } = {}) {
    super(userMessage);
    this.name = 'AppError';
    this.userMessage = userMessage;
    this.code = options.code;
    this.hint = options.hint;
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  version_conflict: 'This task changed on another device. Refresh and try again.',
  timer_already_active: 'A focus timer is already active. Finish or reset it first.',
  timer_not_active: 'There is no active timer to finish.',
  timer_not_running: 'The timer is not running.',
  timer_not_paused: 'The timer is not paused.',
  timer_task_required: 'Choose a study activity before starting the timer.',
  task_not_found: 'This task no longer exists. Refresh the page.',
  mock_not_found: 'This mock test no longer exists. Refresh the page.',
  plan_has_progress: 'This day already has recorded progress, so its timetable cannot be replaced.',
  target_is_rest_day: 'The selected date is a rest day. Choose a study day or clear the rest day first.',
  target_date_must_be_later: 'Choose a date after the original task date.',
  task_already_completed: 'A completed task cannot be moved.',
  duplicate_mock: 'A mock with the same name and date already exists.',
  timetable_overlap: 'This activity overlaps another activity in the same timetable.',
  backup_owner_mismatch: 'This backup belongs to a different account and cannot be imported here.',
  correct_plus_incorrect_must_equal_attempted: 'Correct plus incorrect answers must equal attempted questions.',
  attempted_exceeds_total: 'Attempted questions cannot be more than total questions.',
  section_counts_negative: 'Question counts cannot be negative.',
  partial_requires_percentage: 'Choose a completion percentage between 1% and 99%.',
  completion_requires_completed_status: '100% completion needs the Fully completed status.',
  invalid_completed: 'Completed tasks must have 100% completion.',
  not_authenticated: 'Your session has ended. Please sign in again.',
  invalid_credentials: 'The email or password is not correct.',
  email_not_confirmed: 'Check your email and confirm your address before signing in.',
  user_already_exists: 'Try signing in or choose Forgot password to recover your account.',
  weak_password: 'Use a stronger password with at least 6 characters.',
  over_email_send_rate_limit: 'Email limit reached. Check your inbox and spam folder for the latest link. If needed, try again in an hour.',
  over_request_rate_limit: 'Too many attempts. Wait a minute and try again.',
  invalid_daily_plan: 'The task is not linked to a valid daily plan.',
  task_date_must_match_plan: 'The task date must match its daily plan.',
  invalid_original_task: 'The linked original task is not valid.',
  example: 'Something went wrong.',
};

function mapMessage(message: string | undefined, code?: string, hint?: string): string {
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  const raw = (message ?? '').trim();
  if (raw) {
    const key = Object.keys(ERROR_MESSAGES).find((k) => raw === k || raw.includes(k));
    if (key) return ERROR_MESSAGES[key];
    // PostgREST check constraint errors have readable detail in the message.
    if (hint) return hint;
    if (/failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(raw)) {
      return 'You appear to be offline. Check your connection.';
    }
    return raw.replace(/^ERROR:\s*/i, '');
  }
  return 'Something went wrong. Please try again.';
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error && typeof error === 'object') {
    const e = error as { code?: unknown; message?: unknown; hint?: unknown; details?: unknown; name?: unknown };
    const code = typeof e.code === 'string' && e.code ? e.code : undefined;
    const message = typeof e.message === 'string' ? e.message : undefined;
    const hint = typeof e.hint === 'string' ? e.hint : undefined;
    const userMessage = mapMessage(message, code, hint);
    return new AppError(userMessage, { code, hint, cause: error });
  }
  if (typeof error === 'string') return new AppError(mapMessage(error), { cause: error });
  return new AppError('Something went wrong. Please try again.', { cause: error });
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof AppError) {
    if (error.code && error.code !== 'NETWORK') return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const e = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    status?: unknown;
    cause?: unknown;
  } | null;
  if (!e) return false;
  if (typeof e.code === 'string' && e.code && e.code !== 'NETWORK') return false;
  if (e.name === 'AuthRetryableFetchError' || e.name === 'TypeError') return true;
  const message = typeof e.message === 'string' ? e.message : '';
  if (
    /failed to fetch|networkerror|load failed|fetch failed|network request failed|network connection|timed out|offline/i.test(
      message,
    )
  ) {
    return true;
  }
  if (typeof e.status === 'number' && e.status >= 500 && e.status < 600) return false;
  if (e.cause) return isNetworkError(e.cause);
  return false;
}

export function errorMessage(error: unknown): string {
  return toAppError(error).userMessage;
}
