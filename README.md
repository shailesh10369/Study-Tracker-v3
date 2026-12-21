# 📚 Study Tracker v3 - Study Planner & Focus Timer

**Study Tracker** helps you plan your week, track the time you actually spend studying and see which topics need another round of practice. Start with the **Bank exam** timetable or build your own from scratch.

---

## 🚀 Live Demo

🔗 **[Open Study Tracker](https://studytrackerapp.pages.dev/)**

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-0F172A?style=for-the-badge&logo=tailwindcss" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-181818?style=for-the-badge&logo=supabase" />
  <img alt="Cloudflare" src="https://img.shields.io/badge/Cloudflare-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" />
</p>

![Study Tracker dashboard with today's plan, subject progress and focus timer](docs/screenshots/subject-bento.png)

---

## 📖 How to Use

### 1️⃣ Plan your week
Open **Study Plan → Weekly**. Duplicate the bank exam template or choose **New template**. Add subjects, study sessions and breaks. Use **Copy day** for days that follow the same routine. Choose **Edit timetable** on the dashboard to change recurring sessions, or use the pencil on a session to change one date. Set a different topic for each weekday under **Weekly topics**.

### 2️⃣ Start a focus session
Select the timer icon beside a task. Choose **Pomodoro**, **Countdown** or **Stopwatch**. You can also start a timer without a task. Standalone timers stay on this device and do not add minutes to your study history. Tap the clock to pause or resume. When you finish, check your study time against the plan.

### 3️⃣ Update your timeline
Tap a task or its status icon to choose how it went. Choose **Completed**, **In progress**, **Slept** or another status. Drag the dotted handle to reorder sessions.

### 4️⃣ Practise and review
Open **Games** for a quick maths round or log a mock test. Review the questions you missed, then open **Progress** to compare planned and recorded study time by day. Pick **Magic Bento** in the header theme picker for graphite cards and silver highlights.

---

## ✨ Features

- 🗓️ **Custom timetables** — Save multiple weekly templates and change a single date without rewriting the whole week.
- ⏱️ **Focus timer** — Link sessions to tasks and track study time separately from breaks.
- 🧮 **Maths reference** — Explore divisibility tests, square and cube shortcuts, tables, roots and fractions with worked examples.
- 🎮 **Maths arcade** — Shoot falling problems in Orbit Guard, race a rival in Neon Rally or try Crystal Rush and Circuit Check.
- 📊 **Mock tests** — Compare section scores, accuracy and unanswered questions.
- 📱 **Installable web app** — Revisit a loaded plan offline and sync queued task updates when you reconnect.

| ⏳ Focus Timer | 🕹️ Maths Games |
|:---:|:---:|
| ![Paused focus session](docs/screenshots/timer-paused.png) | ![Maths arcade game selection](docs/screenshots/games.png) |

[Weekly timetable](docs/screenshots/weekly-template.png) · [Formula library](docs/screenshots/formula-library.png) · [Progress report](docs/screenshots/progress.png)

---

## 💾 Where is my data saved?

The **live website** uses Supabase. Sign in with the same account on your phone and computer to access your study plan.

A **local installation** runs in your browser using PGlite and IndexedDB when Supabase settings are absent. Local profiles stay in that browser. Export a backup before clearing site data or moving to another device.

## 🛠️ Run Locally

Install Node.js 22.13+ and npm, then run

```bash
git clone https://github.com/shailesh10369/Study-Tracker-v3.git
cd Study-Tracker-v3
npm ci
npm run dev -- --host 127.0.0.1
```

Open [Study Tracker on localhost](http://127.0.0.1:3000). For a production build, run `npm run build`.

<details>
<summary><strong>☁️ Deploy your own copy on Cloudflare</strong></summary>

1. Create a separate Supabase project and follow the [database setup guide](supabase/README.md).
2. Copy `.env.example` to `.env.cloudflare.local`. Enter your project URL and publishable key. Keep service keys and database passwords out of frontend builds.
3. Create a Cloudflare Pages Direct Upload project with `main` as the production branch. Replace `your-project-name` with your own project name and run these commands from the repository root.

```bash
npm run build:cloudflare
npx wrangler pages deploy dist-cloudflare --project-name=your-project-name --branch=main
```

4. In Supabase **Authentication → URL Configuration**, set your production site URL and allow the exact `/api/confirm/`, `/#/login` and `/#/reset-password` URLs on that domain. See [authentication email setup](supabase/templates/README.md) for the optional branded templates.

</details>

📖 [User guide](GUIDE.md) · [Architecture](ARCHITECTURE.md) · [Testing](docs/TESTING.md) · [React Bits license](public/REACT-BITS-LICENSE.txt) · [Font licenses](public/FONT-LICENSES.txt)

---

## 👨‍💻 Author

**Shailesh Vijaykar** · [@shailesh10369](https://github.com/shailesh10369)

<p align="center">⭐ If Study Tracker helps you stay consistent, give this project a star!</p>
<p align="center"><i>One topic. One session. One day at a time.</i></p>
