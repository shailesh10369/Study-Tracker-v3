# BankPrep 3.1 database upgrade

## Account deletion

Deploy the [delete-account Edge Function](functions/delete-account/index.ts) with this version of the frontend. It validates the bearer session with Auth, requires the owner's current password and the exact word `DELETE`, and derives the deletion target solely from the authenticated user. The function handles its own JWT validation for asymmetric signing keys. Admin credentials stay in the Edge runtime.

The Auth hard delete cascades through `profiles` and `study_records` to the user's study tables. Test this locally with `npm run test:db` and exercise the confirmation UI with `npm run test:auth`. Both use synthetic users. The app clears the account's offline stores in the current browser. Backups, platform retention and copies on other devices have separate lifecycles.

[Authentication email templates and setup](templates/README.md)

No hosted migrations run during installation, application startup or the tests. With no public cloud configuration, the bundled migrations run inside the local browser database only.

## Preflight on 17 December 2026

A read-only metadata check found the 15 expected public tables with row-level security enabled. The original task status enum, mock stage constraint and save function matched the 2.0 upgrade assumptions. The new task columns and study_records table were absent. The hosted migration history was empty even though the baseline tables exist. Use the existing 2.0 path. Do not apply the baseline a second time.

## Choose one installation path

First export the existing profile and make a database backup. Test the upgrade on a staging copy. Inspect any custom functions or constraints that differ from the shipped 2.0 baseline. Wait for authorization before changing production.

| Database state | Apply in this order |
| --- | --- |
| Existing BankPrep 2.0 with the original tables and functions | [0002_planning.sql](migrations/0002_planning.sql), [0003_study_records.sql](migrations/0003_study_records.sql), then [20261217123646_study_weeks.sql](migrations/20261217123646_study_weeks.sql) |
| BankPrep 3.0 with 0002 and 0003 installed | [20261217123646_study_weeks.sql](migrations/20261217123646_study_weeks.sql) |
| Empty Supabase project | [0001_initial_schema.sql](migrations/0001_initial_schema.sql), 0002, 0003 and [20261217123646_study_weeks.sql](migrations/20261217123646_study_weeks.sql) |
| Already upgraded | Check migration history and apply only missing versions |

Use a project administrator's SQL editor or your established migration runner. Execute one complete file per transaction and check the result before continuing. Commit 0002 before using the extended status enum. Stop on a mismatch. Keep the backup and investigate schema drift. Never reset an existing project to apply this upgrade.

The old `schema.sql` is byte-identical to migration 0001. The `_parts` directory is its original source. Those files represent the historical baseline. Reapplying them after 0002 can revert functions. Neither `seed.sql` nor `example-queries.sql` is part of a normal upgrade.

## Changes and checks

- **0002** adds distracted and rescheduled statuses, lost minutes and measured seconds. It backfills linked timer measurements while retaining existing actual totals. New template defaults apply to unpopulated templates. It updates task, schedule, holiday, backup and guarded timer functions. Check an existing customised schedule, a partial session, a single-date edit and a stale timer finish on staging.
- **0003** creates owner-scoped `study_records` with unique owner/kind/key, indexed update times, versions and operation UUIDs. A null payload records deletion. The read policy checks the signed-in owner. The write RPC derives the owner from the session. The migration also extends the mock-stage constraint and the existing mock save function. Check both new stages and ensure a second account cannot read the first account's rows.
- **20261217123646** groups existing weekday rows under Bank exam, preserving their IDs and activities. It adds named weeks, archiving, one active week per user, and the authenticated `manage_study_week` and `copy_study_day` functions. It updates initialization and backup import in place. Verify the installed function definitions against the baseline before upgrading. Test creating a custom subject, switching defaults, preserving a previously generated date, and restoring a multi-week backup.
- The local schema harness runs with `npm run test:db` against an in-memory database and test identities. It cannot check project-specific Supabase configuration or email delivery.

## Connect the frontend

1. Enable email authentication and configure the application's exact site URL and redirect allow list for login and password reset. Include the deployment base path. The app builds return URLs ending in `#/login` and `#/reset-password`.
2. Supply `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in a private local environment file or the build environment. A legacy anon key is supported as a fallback. Use only a public browser key.
3. Rebuild and sign in. Verify the profile, timetable and historical records. Confirm the tasks, timer_state and mock_tests Realtime publication settings on the project. Test two separate accounts, reload, offline edits, reconnect and logout.
4. If desired, select **Settings → Backup & data → Import local practice** in the original browser on the same origin. Check the email in the confirmation. Importing again skips matching round timestamps and unions formula names. Full backup imports are account-specific.

Keep the existing hosted database untouched until the staging results, backup and deployment are approved.
