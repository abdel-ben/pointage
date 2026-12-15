# Pointage chantier

Attendance and daily pay tracking (in MAD) for a building-site team, made for phones and installable (PWA).
**React** (Vite) front end hosted on **GitHub Pages**; sign-in and data on **Supabase** (free tier).
The app's interface is in French.

## What it does
- One week at a time. For each worker and each day: **Journée** (full day), **½ journée** (half day) or **Absent**.
- **Projects** (building sites): the home page lists the projects (team size, present today, amount still owed). Opening a project shows the attendance of its workers. A worker can be attached to several projects, but each day of a worker belongs to one project. Totals can be filtered by project.
- A daily rate per worker. A half day counts for half.
- Each day can be marked **paid**, or the whole week at once from the worker's dialog.
- Totals per worker: owed, paid, remaining (this week and all weeks).
- CSV export of the week and a JSON backup of all data.
- **Historique** (history) tab: every action (workers, attendance, payments) with date and time, filterable by worker.
- When a rate changes, unpaid days follow the new rate; paid days keep the old one.

## Setup (once)

### 1. Supabase
1. Create an account and a project on https://supabase.com (free tier).
2. **SQL Editor**: paste `sql/schema.sql`, then **Run**.
   It creates four related tables, `workers` (name, daily rate), `projects` (building sites), `project_workers` (which workers are on which project) and `attendance` (worker, project, day, status full / half / absent, paid, rate of the day), plus a `worker_totals` view (days, owed, paid). Each user only sees their own rows.
   Then paste `sql/history.sql` and **Run**: the database itself logs every insert, update or delete of a worker or an attendance day (`history` table, read-only for the app).
3. **Authentication > Users > Add user**: create your account (email + password), ticking "Auto confirm".
4. **Authentication > Sign In / Providers**: turn off "Allow new users to sign up", so nobody else can create an account.
5. **Project Settings > API**: copy the "Project URL" and the publishable key.

Database changes on an existing project go through one-time scripts in `sql/migrations/`.

### 2. Configuration (outside the repository)
The URL and key are not in the code. In the GitHub repository: **Settings > Secrets and variables > Actions > Variables**, create:
- `SUPABASE_URL`: the "Project URL";
- `SUPABASE_PUBLISHABLE_KEY`: the publishable key (`sb_publishable_…`).

On every push to `main`, `.github/workflows/pages.yml` runs the tests, builds the app with these values and publishes the site.
Every pull request is checked by `.github/workflows/checks.yml` (tests and build, nothing published).
The key is visible in the published page (normal for a publishable key): the database rules (`sql/schema.sql`) protect the data.

To run it on your computer (Node.js 24): copy `.env.example` to `.env.local` and fill it in (git ignores it), then:

```bash
npm install
npm run dev    # http://localhost:5173
npm test       # logic tests (Vitest)
```

### 3. GitHub Pages
In the repository: **Settings > Pages**, source "GitHub Actions".
The app is then at `https://abdel-ben.github.io/pointage/`.
(With a free GitHub account, Pages requires a public repository.)
