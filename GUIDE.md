# Study Tracker

[What changed and how to use the new controls](docs/STUDY-TRACKER.md) · [Games](docs/screenshots/games.png) · [Pomodoro](docs/screenshots/pomodoro.png)

Build a study week for any subject, practise maths in four arcade games or follow the built-in banking exam plan. It runs in your browser and optionally uses a Supabase account across devices. There is no paid AI dependency.

[Windows quick start](START-HERE.md) · [Database migrations](supabase/README.md) · [Architecture](ARCHITECTURE.md) · [Design](DESIGN.md) · [Verification and screenshots](docs/TESTING.md)

![BankPrep dashboard in a clean local profile](docs/screenshots/dashboard-desktop.png)

## New in 3.1

### Build a weekly timetable

1. Open **Study Plan → Weekly**. Select **Bank exam** to edit the existing timetable. Use **Duplicate** to experiment with a separate copy or **New template** for seven blank days.
2. Pick a day and choose **Add activity**. Select a subject or create one, then set your start and end times. Add breaks separately. **Copy day** copies a filled day to one or more empty days. Edit each copy independently.
3. Select **Make default → Use this week** to generate new dates from this week. Dates already in your planner keep their activities and results. For a single untouched date, choose a date and weekday under **One-day override** and confirm **Apply template to this date**.
4. Use **Manage templates** to rename a personal template, hold to archive an inactive one, or restore it. The bank template stays available. Subjects and their topic progress are shared across your own weeks. Edit topics in **Study Plan → Subjects**.

[See a custom week](docs/screenshots/weekly-template.png)

### Practise maths

- **Squares** and **Cubes** read down each column in groups of ten. Swipe sideways on small screens.
- Open **Maths + Calculation → Speed drill**. Choose Classic, **Crystal rush**, **Circuit check**, **Orbit guard** or **Neon rally**, then **Start round** or **Start full screen**. You can move between inline and full-screen play mid-round. On browsers without native full screen, the game fills the app window.
- Enter an answer and press **Enter** or tap the action button. In Orbit guard, a correct answer fires at the falling question. Each miss, skip or timeout costs a shield. In Neon rally, correct answers boost the car. Reach the displayed target before the rival. Survival ends on the first miss.
- Pause and resume during a game. After the round, check mistakes and save favourite settings with the heart. Games also work in the standalone maths file.

[Game picker](docs/screenshots/arcade-picker.png) · [Orbit guard](docs/screenshots/orbit-guard.png) · [Neon rally](docs/screenshots/neon-rally.png)

## Run from source

Use Node.js 22.13+, 24.x or 26.x with npm. From the extracted folder, run the following commands.

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Development uses [port 3000](http://127.0.0.1:3000). To use the production service worker, stop the dev server, build, and serve the output.

```sh
npm run typecheck
npm run lint
npm test
npm run test:db
npm run build
npm run preview -- --host 127.0.0.1
```

Preview defaults to [port 4173](http://127.0.0.1:4173). The Windows launcher builds and serves production at port 3000 to preserve the usual Windows address. Use a consistent origin for day-to-day study. Serving `dist` requires HTTP on loopback or HTTPS elsewhere. Opening `dist/index.html` as a file cannot start the full app. `npm run practice` regenerates the self-contained `Study-Tracker-Practice.html`.

## Using the app

| Area | What to do |
| --- | --- |
| Dashboard | Check today's completion, planned and recorded minutes, current and next session, streak and subject shortcuts. The live clock and date boundaries use Asia/Kolkata. The status button handles quick updates. Use row details for manual totals and notes. |
| Maths + Calculation | Select a multiplication range, mask answers and navigate with arrow keys. Practise powers in either direction, estimate roots, convert fractions, explore 16 mental methods and use 116 formulas across 26 topics. Change example inputs and check the stated conditions. |
| Speed drill | Choose a timer or question count, daily, survival, accuracy or mistake practice. Enter submits. Escape requests exit during a round. Skips stay separate from accuracy. Review the entered answer, expected result, time and working. Save a favourite and revisit weak questions. |
| Focus Timer | Pick a task and use stopwatch, Pomodoro or countdown. Change the display style, pause or resume. Check history after completion. Unlinked sessions remain in timer history. |
| Study Plan | Edit one date, manage recurring weekday or weekend templates, view the calendar, set rest days or holidays, and reschedule partial or pending work. The Bank exam weekday default runs from 12:30 to 20:00 IST with a walking break. Weekends include a Guidely mock and review. |
| Subject practice | Log DI or reasoning sets, use generated DI practice, import vocabulary CSV with Word, Meaning and optionally Example, collect grammar mistakes, and save dated awareness notes with source links. Review cards as they become due. |
| Mock Tests | Enter results from an external platform. Use quick entry or detailed sections, set marks and penalties for the actual exam pattern, review normalized scores and complete the analysis checklist. |
| Progress | Filter the period, compare planned and actual study, review lost time and drill performance, and inspect activity and weak topics. See [metric definitions](ARCHITECTURE.md#measurement-rules). |
| Settings | Account name, study preferences, reminders, appearance, timer defaults, account-specific backups, storage use and legacy migration. |

## Configuration and deployment

Local builds default to **local mode**. The [Cloudflare Pages site](https://studytrackerapp.pages.dev/) connects to Supabase. Leave the Supabase fields absent for a local profile. To use an account, first follow [supabase/README.md](supabase/README.md), then copy `.env.example` to `.env.local` and replace its example values. Restart development or rebuild production after any change.

| Name | Meaning |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL. Supply it together with one browser key. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Preferred public client key. |
| `VITE_SUPABASE_ANON_KEY` | Legacy public anon key fallback when the publishable key is blank. |
| `VITE_BASE_PATH` | Optional process environment variable for Vite. Defaults to `/`. Set to `/repo-name/` for project hosting. The Pages workflow computes it automatically. |

Vite embeds frontend values in the bundle. Keep service roles, secret API keys, database passwords and connection strings outside this app. Treat local storage, private backups and any screenshots of real results as personal data.

### Cloudflare Pages

For the production site, supply the public Supabase values in `.env.cloudflare.local`. Run `npm run build:cloudflare`, then `npx wrangler pages deploy dist-cloudflare --project-name=studytrackerapp --branch=main`. This project uses Direct Upload, so pushing to GitHub alone does not publish a build. For a separate deployment, follow the [setup instructions](README.md) with your own project name.

### Other static hosting

1. Rehearse the database upgrade separately if using cloud mode. Configure authentication site and redirect URLs for the exact public origin and base path, including the login and recovery routes.
2. Set the public build variables, run the checks above and build in a clean folder. For subpath hosting in PowerShell, set `$env:VITE_BASE_PATH = '/repo-name/'` before the build.
3. Publish only the contents of `dist/` through your chosen HTTPS host after approval. Serve WebAssembly with the appropriate MIME type, allow workers, revalidate the index and service worker, and use long caching for hashed assets. Routes use URL fragments.
4. Alternatively, the supplied GitHub Actions workflow builds and publishes Pages only on manual dispatch when enabled. Set Pages to GitHub Actions and use repository Actions secrets with the public variable names above. Review the workflow before pushing. Missing credentials produce local browser mode.
5. Verify sign-in, password recovery, two-user isolation and reconnect on staging. Install from the browser menu where supported. Let the first production load finish while online. Save open work before accepting an update.

## Backups, migration and limitations

- Use **Settings → Backup & data** to export JSON or task and mock CSV files. JSON is the restore format. The compatible envelope retains the BankPrep 2.0 identifier. Merge is the safer default. Replace rewrites core data and resets the timer after confirmation. Notebook and practice records upsert by ID. Sync before exporting from an account. The import limit is 25 MiB.
- Choose **Import local practice** to merge the current browser's eligible 2.0 rounds and starred formulas into the signed-in account. Round timestamps and formula names prevent duplicates. Use **Migration** for supported older task exports. The app cannot read another browser, origin, standalone file or device without an export.
- Local mode uses IndexedDB and WebAssembly in a single browser profile. It has no login barrier. Clearing site data can erase that profile and pending changes. Keep a backup. The initial offline bundle includes the local database engine and is about 17 MiB before transport compression.
- Hosted mode needs a connection for first login, new server data, account operations, schedule/template changes and most timer controls. Previously loaded plans, task updates, queued finishes, notebooks and maths can work offline. Reconnect with the same account to sync. Resolve conflicts before switching devices.
- Enable notifications with a user action in Preferences and choose categories in Study & alerts. The app uses in-app messages while visible and can request browser notifications while hidden. OS permissions, quiet hours and browser suspension affect delivery. There is no closed-app push service.
- Mock results and current affairs are supplied by the learner. There is no external test login, automatic Guidely scraping or live news feed. The optional learning suggestions use this profile's data.
- Hosted migration, real email recovery, cross-device Realtime, physical mobile installation and OS notification delivery require deployment-specific validation. See the [testing report](docs/TESTING.md) for evidence and boundaries.
