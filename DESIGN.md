# Study Tracker design notes

[Current feature and reference guide](docs/STUDY-TRACKER.md)

## Motion and feedback

| Interaction | Where to try it |
| --- | --- |
| Toggle squash | Switch rest day on or off in Weekly. |
| Hold to confirm | Hold the archive control for an inactive personal template for 850 ms. Releasing early cancels it. |
| Magnetic button | Move a pointer across Start round. |
| Tap pill glide | Change the selected tab in a pill group. |
| Skeleton handoff | Watch the dashboard or week appear after its data loads. |
| Button to progress | Save a change and watch the pending button. |
| Origin-aware menu | Open Manage templates. The popover expands from the trigger. |
| Search expand | Hover over or focus the desktop search control. |
| Velocity tilt | Move the pointer over a game card. |
| Liquid heart | Save or remove a favourite on the round results screen. |

The games use original layered SVG and CSS artwork. The standard drill remains available. The power grids use ten rows so each column can be read from top to bottom.

## Daily workflow

The dashboard starts with the learner's day in IST. A ring shows fractional completion. The adjacent action changes with the schedule and the labelled totals distinguish plans from recorded time. Subject tiles lead directly to the five study areas. The chronological list leaves editing fields closed until needed. The compact timer remains usable alongside the list on larger screens.

The desktop sidebar groups study views and subjects. A status dot sits with the profile and the header control exposes sync details. On narrow displays a persistent six-item bottom bar and a subject drawer keep primary navigation reachable. Horizontal scrolling stays inside dense mathematical tables or tab strips. The calculation workspace appears before topic tracking.

## Visual language and interaction

The Study Tracker mark, mountain scene and restrained blue highlights form the main identity. The local illustration is reproducible from `scripts/landscape.mjs`. Manrope handles prose, Space Grotesk distinguishes headings and Geist Mono aligns numbers. KaTeX renders trusted equations. Surfaces, line colours and text tokens respond to light, dark or system appearance and seven selectable accents.

A moving active indicator, progress rings, clock transitions, answer feedback and score reveals communicate state changes. Time-sensitive actions remain available during transitions. Full, Reduced and Off settings supplement the operating system motion preference. Focus visibility, keyboard navigation, button labels and focus-managed dialogs support non-pointer use. Device testing remains important for virtual keyboards and screen readers.

## Controls and timing

The round task status icon opens the status menu. The row toggles completion. The sun and moon button changes appearance. The palette retains the Glossy finish preference. The section title adapts React Bits ShinyText with a short entry sweep, cursor tracking and a static reduced-motion fallback. See the [license](public/REACT-BITS-LICENSE.txt).

Outfit supplies tabular timer digits. The arc shows the remaining time, while the percentage shows elapsed progress. The minimal and flip displays use a horizontal progress bar. Flip tiles hinge on a central seam. Reduced motion suppresses digit rotation. See the [user guide](docs/STUDY-TRACKER.md) for the fraction exercises and timer controls.

## Reference trail

The 21st.dev search covered dashboard layouts, study tools, navigation, statistics, command menus, progress indicators, motion, calendars, tables and settings. The [Instructor Course Dashboard](https://21st.dev/@wrapcoders/components/instructor-course-dashboard) informed the grouping of high-priority actions. The [learning streak reference](https://21st.dev/@codeandchill/components/ardeo-streak) informed the compact streak treatment. Multiplication, drill scoring and revision needed custom interactions, which were implemented in this project.

The team reviewed [Motion layout patterns](https://motion.dev/docs/react-layout-animations), [Radix primitives](https://www.radix-ui.com/primitives/docs/overview/releases) and [Lucide React](https://lucide.dev/guide/react/getting-started) for transitions, dialogs and consistent line icons. Visual references also included [Aceternity UI](https://ui.aceternity.com/explore), [Magic UI](https://magicui.design/), [shadcn/ui](https://ui.shadcn.com/), [React Bits](https://reactbits.dev/) and [Cult UI](https://www.cult-ui.com/). BankPrep uses its own components and installed dependencies. No premium template or external code-generation dependency is required.

Automated approval review blocked the optional 21st CLI source check because it could transmit private files. Visual checks used local Chrome screenshots. See [the testing report](docs/TESTING.md).
