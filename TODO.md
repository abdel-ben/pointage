# To do

Priorities: **P1** risk of losing or corrupting data · **P2** comfort / quality · **P3** ideas.

## P1 — Data reliability
- [ ] **Concurrent writes**: two quick taps send two requests in parallel that may arrive out of order (the database then keeps the wrong state). Serialize writes (queue).
- [ ] **Offline**: a failed write reloads from the database and the entry is lost. Decide: local queue replayed when the network is back, or at least a clear message.

## P2 — Quality
- [ ] The `worker_totals` view exists but is not used: use it or drop it from the schema.
- [ ] Expired session: check the behaviour (back to sign-in without losing an entry).
- [ ] Update the GitHub Actions to versions running on Node.js 24 (Node.js 20 is deprecated on runners).

## P3 — Ideas
- [ ] (to be filled in with Abdel: needs on the building site)

## Done
- [x] Totaux and Historique follow the open project, like Pointage (greyed out when none is open): Totaux shows the team plus detached workers who still have days there; history rows carry `project_id` / `old_project_id`; `sql/migrations/2026-12-15-history-projects.sql` for the live database.
- [x] Rest day (« Repos », status `'off'`): 4th status per worker and per day, worth 0, never paid, not counted as present, « R » in the week strip and CSV; `sql/migrations/2026-12-15-off-day.sql` for the live database.
- [x] Bottom bar kept at the bottom on short pages (Projets, Historique): full-height column with a sticky bar instead of `position: fixed`.
- [x] Projects (building sites): home page listing the projects, workers attached to projects (`project_workers`, several projects per worker), every attendance day belongs to one project (one project per worker per day), totals filterable by project, project in the CSV; `sql/migrations/2026-12-15-projects.sql` for the live database.
- [x] Everything in the repository renamed and translated to English (files, code, database, docs); the interface stays in French.
- [x] File import removed (it replaced all data without a transaction); the JSON backup stays.
- [x] Rewritten in React (Vite, JavaScript), strict parity; pure logic in `src/lib/logic.js`, tested with Vitest.
- [x] History tab ported to React (from commit eea83c1, made in parallel on the old version).
