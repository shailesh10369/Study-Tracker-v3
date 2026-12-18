# Start Study Tracker

## Windows

1. Extract the whole ZIP into a new folder. Keep your previous folder and backups.
2. Install Node.js 22.13+, 24.x or 26.x with npm. Use a recent Chrome or Edge browser.
3. Double-click **Start-Study-Tracker.bat**. The first launch downloads packages with npm. The script builds the app, opens [Study Tracker](http://127.0.0.1:3000/) and leaves the local server running. Close it with Ctrl+C.
4. Choose your name in **Settings → Account**. Set your daily goal, library hours and exam dates in **Study & alerts**. Open **Study Plan** to adjust today's activities or the weekly templates.

If another BankPrep server already uses port 3000, close it before launching. If a folder contains dependencies from an older version, run `npm ci` in that folder first.

Read [the Study Tracker guide](docs/STUDY-TRACKER.md) for the schedule editor, Glossy finish, clock controls, maths walkthroughs and games.

## Explore the update

- Use the sun or moon button for light and dark modes. Open the palette to choose a color or change the **Glossy finish**.
- Select **Settings → Study & alerts**, tick a target exam and tap the calendar to choose or clear its date.
- In **Focus Timer**, use the three clock icons for Ring, Minimal or Flip. Tap the digits to start, pause or resume the selected activity.
- Open **Maths + Calculation → Fractions & percentages**. Choose a denominator or a common fraction. Use **Test yourself** to practise recall.

## Try a new schedule or game

- Under **Study Plan → Weekly**, edit **Bank exam**, duplicate it or choose **New template**. Use **Add activity** to add your own subjects. **Make default** applies to new dates. To change an existing untouched date, use **One-day override**.
- Under **Maths + Calculation → Speed drill**, pick **Orbit guard** or **Neon rally**. Choose **Start round** to play on the page or **Start full screen**. Type your answer and press Enter.
- See the [step-by-step guide](README.md#new-in-31) for copying days, archiving templates and playing the games.

## Where your work goes

The packaged app opens a single profile on this device. Data lives in the browser, separate from the extracted folder. Reuse the same browser profile, address and port. In particular, localhost, 127.0.0.1 and a different port can each have different records. Avoid private browsing and shared computers. Use **Settings → Backup & data → Full backup (JSON)** regularly. Keep these files private.

**Already using Supabase?** Follow [the database upgrade guide](supabase/README.md) before switching. A configured build opens the sign-in screen. Local study plans, notes and mocks remain in the browser's local profile. Same-origin practice history and bookmarks can be merged after signing in. Account backups are owner-specific.

For just the maths workspace, open **Study-Tracker-Practice.html** directly. It has its own browser storage. The full app cannot access a separate file URL's storage.

## A short daily routine

- Press **Ctrl+K** or **⌘K** to go straight to a tool. Start in Maths + Calculation with your table range or the ten-minute Daily challenge.
- Use the timer button on today's session to link measured time. Open the status icon to mark completion, partial credit, lost time or rescheduling. Expand a row only for extra details.
- End your day in **Progress** or **Study Plan → Pending & revision**. Log a weekend mock through **Mock Tests** and use its checklist to review misses.

See the [README](README.md) for other platforms, offline use, known limits and deployment.
