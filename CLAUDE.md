# Pointage chantier

Attendance and daily pay tracking (MAD) for a building-site team, made for phones (PWA).
Single user: Abdel.

## Languages
- **Everything in the repository is in English**: file names, functions, variables, database tables/views/columns and stored values, code comments, README/CLAUDE.md/TODO, commit messages, PR titles and bodies.
- **The app's interface stays in French**: every string shown to the user (labels, toasts, dialogs, CSV headers, history `detail` text written by the database).
- Conversation with Abdel is in French.

## Architecture
React 19 + Vite, in **JavaScript** (no TypeScript), plain CSS (no styling framework).
- `src/lib/logic.js`: all pure logic (weeks, totals, database ↔ memory conversion, changes, CSV, history grouping).
  Side-effect-free functions returning new objects. **Every business rule goes here, with its test** in `logic.test.js` (Vitest).
- `src/lib/supabase.js`: Supabase client, `load()`, write queries (`queries.*`), `runQueries()`, `loadHistory()`.
- `src/App.jsx`: state (session, data, week, selected day, view, dialogs) and handlers; "optimistic" writes: `setData(...)` then `run(...)`; on error, toast + full reload.
- `src/components/`: rendering (header, day view, totals view, history view, native `<dialog>` dialogs, toast).
- `src/styles.css`: the CSS (colours as variables in `:root`).
- `public/`: copied as-is: `sw.js` (service worker), `manifest.webmanifest`, `icons/`.
  **Bump `CACHE` (`pointage-vN`) in `sw.js` on every release that changes app files**, so phones drop the old version.
- Supabase config through build-time environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
  (unversioned `.env.local` locally; repository variables `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` in CI).
- `.github/workflows/pages.yml`: on push to `main`: `npm ci`, `npm test`, `npm run build`, publish `dist/` to GitHub Pages (`base: './'`).
- `.github/workflows/checks.yml`: on every pull request to `main`: `npm test` then `npm run build` (nothing published).
- Supabase: email/password sign-in (sign-ups disabled) and Postgres.
  - `sql/schema.sql`: reference schema (tables `workers`, `projects`, `project_workers`, `attendance`, view `worker_totals`, RLS by `user_id`). Idempotent.
  - `sql/history.sql`: `history` table filled by triggers (the app only reads it, Historique tab). Idempotent.
  - `sql/migrations/`: one-time scripts for the live database, named `YYYY-MM-DD-description.sql`. Any schema change updates `schema.sql`/`history.sql` **and** gets a migration; the migration must be run in Supabase right before the matching PR is merged.

## In-memory model
- `data.workers = [{id, name, rate}]`, `data.projects = [{id, name, workerIds}]` (workers attached to the project),
  `data.attendance["workerId|YYYY-MM-DD"] = {status: 'full'|'half'|'absent'|'off', paid, rate, project}` — same status values as the database.
- Home page = list of projects; opening a project shows its workers' attendance, and new days go to that project.
  Totaux and Historique also show the open project only (`totalsWorkers`, `historyProjectFilter`); without an open project, all three tabs are disabled.
- A worker can be attached to **several projects**, but has **one attendance day per day, hence one project per day**.
  Detaching a worker from a project keeps the days already recorded there.
- Each attendance day keeps its own `rate`: a rate change only applies to **unpaid** days.
- `'off'` = rest day (« Repos »: day off, public holiday, site closed), unlike `'absent'` (expected but did not come).
  Only worked days (`full`, `half`: `isWorked`) count as present and can be paid (also a database constraint); absent and off days are worth 0.
- Week = Monday → Sunday (`mondayOf`).

## Commands
```bash
npm run dev     # http://localhost:5173 (service worker disabled in dev)
npm test        # Vitest
npm run build   # dist/
npm run preview # serves dist/ (with the service worker)
```

## Rules
- **Every change goes on its own branch with a pull request.** Pushing the branch to open the PR is expected; **never push directly to `main` and never merge a PR without Abdel's explicit OK** (`main` publishes the site).
- Do not read or version `donnees/` (old personal data) or `.env.local`.
- One task at a time, taken from `TODO.md`; tick / move it in the same PR.
- `npm test` and `npm run build` must pass before every commit; check the interface in the browser (mobile view).
