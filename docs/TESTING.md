# Study Tracker verification

Run `npm run test:interactions` with the local preview on port 4173. A temporary Chrome profile checks the [subject cards](screenshots/subject-bento.png), [drag scrolling](screenshots/drag-timeline.png), saved order after reload, keyboard reordering, row completion, date validation, [time entry](screenshots/time-entry.png), [select menus](screenshots/topic-dropdown.png) and search expansion. The app uses React Bits AnimatedList with custom interactive rows, Magic Bento with study data and ShinyText for the section title.

The [interface checks](../scripts/test-refresh.mjs) cover the original task and theme controls, timer pause and resume, full screen, typeset fractions, recall mode and the React Bits section title. See the [timer](screenshots/timer-paused.png), [mobile timer](screenshots/timer-small.png), [maths](screenshots/math-typeset.png) and [mobile maths](screenshots/math-mobile.png) captures.

The previous update added the [Study Tracker browser suite](../scripts/test-studio.mjs) for calendar, appearance, direct task and timer clicks, settings, games, fractions and percentage steps. Also see [the guide](STUDY-TRACKER.md). Older database, timer and account tests below include the underlying 3.1 release checks.

16–17 December 2026 • Windows • Node 26.13.1 • npm 11.20.0 • Chrome via Playwright

## Automated evidence

| Check | Result |
| --- | --- |
| Dependencies | The earlier 3.1 release passed a fresh install. The Study Tracker build passed type checking, lint and production compilation with the updated lockfile. npm reported zero vulnerabilities. |
| TypeScript and ESLint | Passed in strict mode. No lint warnings. |
| Vitest | 221 passed in 13 test files. |
| Local PostgreSQL | PGlite executed the baseline and all three upgrade migrations. The study records and study weeks migrations also ran a second time. All database assertions passed. |
| Production build | Vite generated the app, manifest and service worker. Entry JS was about 356 kB, 108 kB gzip. This excludes vendor and feature chunks. The offline precache lists 122 entries totalling about 17.6 MiB. |
| Browser journeys | 192 layout checks across 16 app surfaces. No page errors, console warnings/errors or page-width failures were collected in the production browser run. |
| Weekly templates and arcade | 30 additional width checks across five widths. Verified creation, duplicate, short tap cancellation, hold to archive, day copy, default switch, reload, one-day override and dashboard navigation to a custom subject. Verified power grid coordinates, shield loss, correct hit, pause and resume, favourite, race victory and both full-screen launch paths. |
| Study Tracker | Direct row completion and reopen, calendar selection, glossy theme switch, Timetable editor, study hours, clock start/pause/resume, two tap games, scrolling, fractions and CP/SP all passed in a new local profile. |
| Standalone maths | Opened the HTML offline in Chrome. Checked nine tools at 320, 390, 768, 1024 and 1440 px for 45 additional width checks. Both arcade games accepted input and completed an offline round. |
| Planner and clock | Eleven viewport widths, single-day add/edit, calendar, weekly plan, partial status, distraction, lost minutes, timer presets, pause, reload, resume and finish passed. |
| Cross-tab countdown | Two tabs paused and resumed the same timer. After navigation away, it expired and produced exactly one 60-second history row. |
| Sign-in and reconnect | Intercepted Supabase contract on a reserved test domain. Failed login, successful login, invalid recovery link, session restoration, offline task and preference updates, one reconnect, explicit legacy import, duplicate suppression and logout passed. |

### Maths, notebooks and data integrity

- The formula suite checked all 116 examples across 26 topics against separately supplied answers, rendered formula and substitution TeX, rejected invalid inputs, and checked 361 quadratic root combinations.
- Generated answers were compared with independent prompt calculations for 15 modes × 6 levels × 40 samples. Tests covered exact and repeating fractions, tolerances, integer division, reverse practice, ranges, shortcuts, mastery spacing, comparable rounds, expiry, retry and survival.
- Browser interaction included the masked 17 × 8 cell, formula starring, a drill with four correct answers, one wrong and one skip, and the nine calculation tabs. Component tests checked keyboard navigation, delayed submissions and restored history.
- Notebook tests covered generated DI answers, weighted performance, CSV quoting, duplicate prevention, text notes, source links and spaced reviews. Browser tests created vocabulary offline, reloaded a completed task, checked that bookmarks persisted and verified JSON/CSV export and a JSON merge.
- A detailed three-section mock with 63 correct and 9 incorrect answers produced 60.75 marks out of 90 with quarter-mark penalties. A separate half-completed task retained 12 actual minutes. These were isolated test inputs, absent from the distributed app.
- Database checks included an existing customized template, repeat initialization, linked continuations, stale task updates, independent users, RLS, status history, timer idempotency, manual totals, backup ownership, merge/replace, overrides, schedule conflicts, protected holidays, mock stages, record tombstones and duplicate writes.

- Local database tests also generated a day from a custom language plan, switched back to a different week and confirmed the previously generated Spanish task remained intact. They checked that copying into occupied days rolls back and that archived templates survive backup and restore.

### Viewports and screenshots

Widths were **320, 360, 390, 412, 430, 768, 820, 1024, 1366, 1440 and 1920 px**. The main journey also tested 844 × 390 landscape. These checks measured document overflow while allowing internal table scrolling. Selected captures were visually inspected. Screenshots use fresh browser contexts, scripted test entries and the system clock.

| Area | Captures |
| --- | --- |
| Dashboard | [Desktop](screenshots/dashboard-desktop.png) · [Mobile](screenshots/dashboard-mobile.png) |
| Maths | [Calculation sheet](screenshots/maths-calculation-desktop.png) · [Matrix](screenshots/multiplication-matrix.png) · [Formulas](screenshots/formula-library.png) |
| Appearance and settings | [Calendar](screenshots/calendar-studio.png) · [Study preferences](screenshots/preferences-studio.png) · [Settings timetable](screenshots/settings-week.png) · [Pomodoro](screenshots/pomodoro.png) |
| Games section | [Game selection](screenshots/games.png) · [Crystal rush](screenshots/Crystal.png) · [Circuit check](screenshots/Circuit.png) · [Results](screenshots/arcade-results.png) |
| Learning | [Profit example](screenshots/profit.png) · [Fractions](screenshots/fractions.png) |
| Custom timetable | [Science week](screenshots/weekly-template.png) |
| Power charts | [Squares](screenshots/squares-columns.png) · [Cubes](screenshots/cubes-columns.png) |
| Games | [Picker](screenshots/arcade-picker.png) · [Orbit guard](screenshots/orbit-guard.png) · [Neon rally](screenshots/neon-rally.png) · [Mobile](screenshots/rally-mobile.png) |
| Drill | [Practice](screenshots/speed-drill.png) · [Results](screenshots/speed-drill-results.png) |
| Time and planning | [Focus timer](screenshots/timer-desktop.png) · [Study plan](screenshots/study-plan.png) |
| Review | [Mock analysis](screenshots/mock-tests.png) · [Progress](screenshots/progress.png) |
| Setup and account | [Setup](screenshots/setup-required.png) · [Login](screenshots/login.png) · [Invalid recovery](screenshots/reset-password-invalid.png) |

## Reproduce

Use an isolated extraction with no hosted project settings. Install Chrome locally. The scripts launch Chrome in their own contexts. Run the following in the project root.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run test:db
npm run practice
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Keep preview running. In a second terminal run the commands below. The browser suite refreshes the screenshots. The timer test takes just over a minute. The intercepted authentication script starts its own temporary server on loopback port 3984.

```sh
npm run test:browser
npm run test:studio
npm run test:arcade
npm run test:practice
npm run test:planner
npm run test:timer
npm run test:auth
```

## Boundaries

- Hosted checks were limited to a read-only schema inspection. No study rows were retrieved or modified. Real email flows, live sync and deployment remain untested. Policy tests used a local auth shim. Intercepted requests check client behaviour only.
- Chrome viewport emulation does not establish physical keyboard fit, iOS or Android installation, OS notification delivery, Safari or Firefox behavior, or complete assistive technology support.
- Vite discards two unrecognized purity annotations in Zod comments. It also reports browser-external Node filesystem symbols and dynamic evaluation inside the upstream PGlite dependency. The browser worker uses IndexedDB. The local and offline Chrome journeys passed with this build. Validate any restrictive hosting content security policy in staging.
- The optional external 21st CLI source review was blocked by automatic approval review. No source was submitted for that check.
