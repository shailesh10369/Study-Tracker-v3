# Study Tracker architecture

## Weekly plans and arcade rounds

A week groups seven timetable rows by owner and plan name. A case-insensitive unique index covers each weekday within that group. A partial unique index limits active rows to one per owner and weekday. The owner-scoped week and day-copy functions serialize operations with an advisory transaction lock. Copies use new item IDs. Existing generated days retain their own tasks. A one-day override uses the guarded schedule replacement function.

All four arcade games share the calculation question generator, answer checker, review queue and practice history. `src/features/subjects/arcade.ts` computes targets, time limits and outcomes. The drill measures elapsed time from timestamps and shifts both clocks on resume. Rendering the ship, laser or cars does not drive answer timing. Existing rounds without a game setting use Classic.

## Application

The existing React 18, TypeScript and Vite app uses hash routing. TanStack Query coordinates reads and invalidation. Feature folders contain state, models and tests. The shell mounts the timer runner, reminders, sync provider and authenticated workspace above individual routes. A timer can finish after navigation. Login, subjects, mock tools, plan, progress, formula rendering, calculators and backup validation are split into separate chunks.

| Path | Responsibility |
| --- | --- |
| `src/App.tsx`, `src/components/layout` | Route protection, load and error states, navigation, keyboard search, theme and settings |
| `src/lib/database.ts`, `src/hooks/useStudyData.ts` | Query keys, app reads, cached results, RPC calls and backup boundary |
| `src/lib/local.worker.ts`, `localDatabase.ts` | Local PostgreSQL worker and the restricted set of client operations used by the app |
| `src/features/tasks`, `src/features/study-plan` | Status updates, undo, optional details, overlap and schedule rules |
| `src/features/timer`, `src/lib/timer-client.ts` | Timestamp display, active timer identity, event persistence and cross-tab coordination |
| `src/features/subjects`, `src/components/subjects` | Calculation data, formula solvers, mental methods, drill generation, adaptive selection, answer history and revision tools |
| `src/features/notebooks` | DI data and grading, reasoning logs, vocabulary, grammar and awareness cards |
| `src/features/records` | IndexedDB records, account sync, practice bridge, settings and restore validation |
| `src/lib/calculations.ts`, `insights.ts`, `date-utils.ts` | Metrics, threshold-based insights and IST calendar helpers |
| `src/lib/offline.ts`, `src/features/sync` | Cached core reads, pending operations, retry, record state and reconnect |
| `supabase/migrations` | Authoritative ordered SQL for local initialization and hosted installation |

## Persistence modes

**Local.** With no valid URL/key pair, a single synthetic device identity selects an IndexedDB-backed PostgreSQL instance. PGlite runs in a module worker and coordinates database access between tabs. A migration ledger records the applied SQL filenames. On first run, a local auth shim supplies the device identity, then the worker runs the bundled migrations. Subsequent upgrades need new migration files. The adapter binds values and accepts a restricted set of identifier names. This mode trusts anyone with access to the browser profile.

**Hosted.** A configured client uses Supabase Auth with PKCE, persistent sessions and token refresh. The original profiles, settings, subjects, topics, templates, overrides, daily plans, tasks, status history, study sessions, timer, mocks, sections and revisions remain relational. Row security and RPC ownership checks enforce account scope. Realtime invalidation is used for selected core changes. Study records refresh on sign-in, reconnect and focus. They are not a continuous remote subscription.

**Core writes.** The task editor applies optimistic patches and preserves untouched fields. Version checks reject stale edits, while operation IDs make retries safe. The core IndexedDB database retains its 2.0 name for compatibility. Offline updates, reschedules and timer finishes use its outbox. Review pending changes before logout. Online-only operations include creating uncached plans and starting a new hosted timer.

**Extended records.** The device store is keyed by owner, kind and key. Each record carries an operation UUID, last accepted version and dirty/conflict flags. Notebook cards, practice sets and rounds are separate records. Preferences, stars, recent formulas and maths preferences are singleton records per account. An explicit tombstone preserves deletions. Sync reads pages ordered by timestamp and ID, re-reads the timestamp boundary and checks the session before each RPC. Local changes that conflict are retained for a device/account choice. Preferences and starred lists resolve as whole records. BroadcastChannel and available Web Locks coordinate tabs.

**Practice.** The calculation UI also runs as a single HTML file. Its per-profile browser cache holds the latest 100 rounds for fast revision. In the full app, new rounds are archived individually in IndexedDB. Progress deduplicates by round timestamp. Signed-in 3.0 caches are separate from the original 2.0 keys. Only the confirmed import reads the old rounds and stars into the account. The standalone file has no cloud connection.

**Backups.** The database RPC exports the compatible core envelope. The client appends non-deleted study records for the active owner. Restore validates the wrapper and extended records, then imports core tables and merges device entries. The core transaction and IndexedDB writes are separate. Keep the original export until verification. Replace is an explicit user action and does not purge unmatched notebook records.

## Measurement rules

- A non-break session contributes its saved percentage divided by 100. Overall completion is the mean of these fractions. Elapsed completion limits the denominator to ended blocks. Future sessions never count as missed. Only elapsed not-done, skipped, slept or distracted statuses are misses. Earlier partial credit can survive a later interruption.
- Actual minutes are each task's recorded total. The timer accumulates measured seconds. A manual edit is the total including time measured so far. Study time excludes breaks and never adds a second copy of timer history, drill duration, practice logs or mock durations. Unlinked timer history is separate. Time-by-hour groups by scheduled start in IST. Lost minutes are tracked separately.
- A productive day has academic progress or recorded minutes. Consistency divides productive days by days containing academic sessions in the selected window. The streak skips rest days and an unstudied current day. A missed past study day breaks it. Streaks and the rolling heatmap have their own windows.
- Drill accuracy divides correct answers by correct plus incorrect. Pace is attempted answers per elapsed minute. Mean response time excludes skipped answers. Comparisons require matching settings. Adaptive weights increase with misses, time spent and review due date. Correct runs extend intervals to 1, 3, 7, 14 and 30 days. Recent facts are avoided when alternatives exist. The ten-minute challenge mixes targeted and fresh questions.
- The weak-topic list requires at least five attempts and less than 85% accuracy. Time comparisons require at least eight responses in each group and a difference of at least 30% and one second. Repeated misses require three separate dates, at least two misses and a missed fraction of at least half. Suggestions use local rules.
- Practice logs, drill attempts, mock attempts and task question counts are separate sources that can describe the same work. Detailed mock scores use user-entered marks and penalties. Score percentage divides obtained marks by maximum marks. Accuracy excludes blank questions. Mock targets and changes are measured in percentage points.

## Offline and updates

Vite PWA generates a production service worker with prompt-based updates. Static HTML, fonts, images, route chunks, WebAssembly and database assets are precached. The worker has no runtime cache for authenticated API responses. Previously initialized signed-in sessions can open cached data offline. Browser eviction or clearing site data can remove device-only changes. Session reminders run while the app is open, with quiet-hour checks and deduplication. Timer UI derives elapsed seconds from stored timestamps and writes only meaningful events.
