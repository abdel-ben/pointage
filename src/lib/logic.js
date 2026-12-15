// Pure logic (no React, no Supabase): weeks, totals, conversions, data changes, CSV export.
//
// In-memory data: { workers: [{id, name, rate}], projects: [{id, name, workerIds: [workerId]}],
//                   attendance: { "workerId|YYYY-MM-DD": {status: 'full'|'half'|'absent'|'off', paid: bool, rate: number, project: projectId} } }
// "rate" is copied into each attendance day: changing a worker's rate does not change days already paid.
// Projects: a worker can be attached to several projects (workerIds), but one day of one worker
// belongs to ONE project (a worker is not split across projects on the same day).
// Every function that changes data returns new objects (no mutation), for React.

// 'absent': expected but did not come; 'off': rest day (nobody expected them: day off, public holiday, site closed).
// Both are worth 0 and can never be paid (also a database constraint).
export const STATUSES = ['full', 'half', 'absent', 'off'];
export const DAY_VALUE = { full: 1, half: 0.5, absent: 0, off: 0 };
export const SHORT_LABEL = { full: 'C', half: '½', absent: 'A', off: 'R' }; // shown in the week strip and CSV (French UI)
// Worked day: counts as present and can be paid.
export const isWorked = status => DAY_VALUE[status] > 0;
export const EMPTY = { workers: [], projects: [], attendance: {} };

const pad = n => String(n).padStart(2, '0');
export const formatNumber = n => (Math.round(n * 100) / 100).toLocaleString('fr-FR');
export const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const entryKey = (workerId, day) => workerId + '|' + day;

// ---------- Week (Monday → Sunday) ----------
export const mondayOf = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
export const dayIndex = d => (d.getDay() + 6) % 7; // 0 = Monday
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export function weekDays(monday) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    return { date: d, index: i, dayOfMonth: d.getDate(), key: dateKey(d),
             weekday: d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '') };
  });
}

// ---------- Totals ----------
// keys: list of days to count, or null for all weeks.
// projectId: only the days of this project, or null/undefined for all projects.
export function totals(attendance, workerId, keys, projectId) {
  let days = 0, owed = 0, paid = 0;
  for (const [k, e] of Object.entries(attendance)) {
    const [w, day] = k.split('|');
    if (w !== workerId || (keys && !keys.includes(day)) || (projectId && e.project !== projectId)) continue;
    const v = DAY_VALUE[e.status] || 0, amount = v * (e.rate || 0);
    days += v; owed += amount; if (e.paid) paid += amount;
  }
  return { days, owed, paid, remaining: owed - paid };
}
export function teamTotals(data, projectId) {
  const all = { days: 0, owed: 0, paid: 0, remaining: 0 };
  for (const w of data.workers) { const t = totals(data.attendance, w.id, null, projectId); for (const k in all) all[k] += t[k]; }
  return all;
}

// ---------- Database rows ↔ memory ----------
// memberRows: project_workers rows {project_id, worker_id}; workerIds keep the order of the rows.
export function fromRows(workerRows, attendanceRows, projectRows = [], memberRows = []) {
  const data = { workers: workerRows.map(r => ({ id: r.id, name: r.name, rate: Number(r.daily_rate) })),
                 projects: projectRows.map(r => ({ id: r.id, name: r.name,
                   workerIds: memberRows.filter(m => m.project_id === r.id).map(m => m.worker_id) })), attendance: {} };
  for (const r of attendanceRows) data.attendance[entryKey(r.worker_id, r.day)] =
    { status: r.status, paid: r.paid, rate: Number(r.daily_rate), project: r.project_id };
  return data;
}
export const attendanceRow = (workerId, day, e, now = new Date()) => ({ worker_id: workerId, day, project_id: e.project, status: e.status,
                                                                       paid: !!e.paid, daily_rate: e.rate || 0, updated_at: now.toISOString() });

// ---------- Projects ----------
export const findProject = (data, id) => (data.projects || []).find(p => p.id === id) || null;
export const projectName = (data, id) => (findProject(data, id) || {}).name || '';
export const addProject = (data, project) => ({ ...data, projects: [...(data.projects || []), { workerIds: [], ...project }] });
// Workers of a project, in the workers' order (the order they were created).
export function projectWorkers(data, projectId) {
  const p = findProject(data, projectId);
  return p ? data.workers.filter(w => p.workerIds.includes(w.id)) : [];
}
// Attach / detach a worker; detaching keeps the attendance days already recorded on the project.
const mapProject = (data, projectId, f) => ({ ...data, projects: data.projects.map(p => p.id === projectId ? f(p) : p) });
export const attachWorker = (data, projectId, workerId) =>
  mapProject(data, projectId, p => p.workerIds.includes(workerId) ? p : { ...p, workerIds: [...p.workerIds, workerId] });
export const detachWorker = (data, projectId, workerId) =>
  mapProject(data, projectId, p => ({ ...p, workerIds: p.workerIds.filter(id => id !== workerId) }));
// Home page card: workers attached, present on this project on `day`, amount still owed on this project (all weeks).
export function projectSummary(data, projectId, day) {
  const p = findProject(data, projectId), ids = p ? p.workerIds : [];
  const present = Object.entries(data.attendance).filter(([k, e]) =>
    k.endsWith('|' + day) && e.project === projectId && isWorked(e.status)).length;
  return { workers: ids.length, present, remaining: teamTotals(data, projectId).remaining };
}

// ---------- Changes ----------
// Tapping a status: tapping the same one again clears the day; switching to "absent" or "off" removes the payment.
// The day goes to projectId (the selected project): tapping a status on a day recorded under another
// project moves it to the selected one (one project per worker per day) instead of clearing it.
export function setStatus(data, worker, day, status, projectId) {
  const key = entryKey(worker.id, day), e = data.attendance[key], attendance = { ...data.attendance };
  if (e && e.status === status && e.project === projectId) delete attendance[key];
  else if (e) attendance[key] = { ...e, status, paid: isWorked(status) && e.paid, project: projectId };
  else attendance[key] = { status, paid: false, rate: worker.rate || 0, project: projectId };
  return { ...data, attendance };
}
// Toggle paid / unpaid (not possible for an absence, a rest day or an empty day); returns null when there is nothing to do.
export function togglePaid(data, workerId, day) {
  const key = entryKey(workerId, day), e = data.attendance[key];
  if (!e || !isWorked(e.status)) return null;
  return { ...data, attendance: { ...data.attendance, [key]: { ...e, paid: !e.paid } } };
}
export const addWorker = (data, worker) => ({ ...data, workers: [...data.workers, worker] });
export function removeWorker(data, workerId) {
  const attendance = Object.fromEntries(Object.entries(data.attendance).filter(([k]) => !k.startsWith(workerId + '|')));
  const projects = (data.projects || []).map(p => ({ ...p, workerIds: p.workerIds.filter(id => id !== workerId) }));
  return { ...data, workers: data.workers.filter(w => w.id !== workerId), projects, attendance };
}
// Name and rate; unpaid days follow the new rate, paid days keep the old one.
export function updateWorker(data, workerId, name, rate) {
  const w = data.workers.find(x => x.id === workerId);
  const updated = { ...w, name: name || w.name, rate };
  let attendance = data.attendance;
  if (rate !== (w.rate || 0)) attendance = Object.fromEntries(Object.entries(data.attendance).map(([k, e]) =>
    [k, k.startsWith(workerId + '|') && !e.paid ? { ...e, rate } : e]));
  return { ...data, workers: data.workers.map(x => x.id === workerId ? updated : x), attendance };
}
// Mark as paid every worked day among the given days.
export function payDays(data, workerId, keys) {
  const attendance = { ...data.attendance };
  for (const k of keys) { const key = entryKey(workerId, k), e = attendance[key]; if (e && isWorked(e.status)) attendance[key] = { ...e, paid: true }; }
  return { ...data, attendance };
}

// ---------- Export ----------
// Column headers and cell text are in French: the file is read by the user.
// With several projects, each cell also names the day's project (e.g. "C payé · Villa").
export function weekCsv(data, days) {
  const several = (data.projects || []).length > 1;
  const keys = days.map(x => x.key), q = v => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [['Personne', 'Salaire/jour (MAD)', ...days.map(x => `${x.weekday} ${x.key}`), 'Jours', 'Dû (MAD)', 'Payé (MAD)', 'Reste (MAD)'].join(';')];
  for (const w of data.workers) {
    const t = totals(data.attendance, w.id, keys);
    lines.push([q(w.name), formatNumber(w.rate || 0), ...days.map(x => { const e = data.attendance[entryKey(w.id, x.key)];
      if (!e) return '';
      const cell = SHORT_LABEL[e.status] + (e.paid ? ' payé' : '');
      return several ? q(cell + ' · ' + projectName(data, e.project)) : cell; }), formatNumber(t.days), formatNumber(t.owed), formatNumber(t.paid), formatNumber(t.remaining)].join(';'));
  }
  return '﻿' + lines.join('\r\n');
}

// ---------- History (written by the database, read by the app) ----------
// Groups rows by day (in the order received) and prepares the (French) labels.
export function historyGroups(rows, todayKey) {
  const groups = [];
  for (const h of rows) {
    const t = new Date(h.at), day = dateKey(t);
    if (!groups.length || groups[groups.length - 1].day !== day) groups.push({
      day, items: [],
      label: day === todayKey ? 'Aujourd\'hui' : t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    });
    groups[groups.length - 1].items.push({ ...h,
      time: t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      what: h.entity === 'worker' ? 'Personne'
        : 'Pointage du ' + new Date(h.day + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) });
  }
  return groups;
}

// ---------- Project views (Totaux, Historique follow the open project, like Pointage) ----------
// Workers shown in the totals of a project: its team, plus workers detached from it who still have days
// there (so an amount still owed is never hidden), in the workers' order.
export function totalsWorkers(data, projectId) {
  const p = findProject(data, projectId);
  if (!p) return [];
  const withDays = new Set(Object.entries(data.attendance).filter(([, e]) => e.project === projectId).map(([k]) => k.split('|')[0]));
  return data.workers.filter(w => p.workerIds.includes(w.id) || withDays.has(w.id));
}
// History rows of a project, as a PostgREST "or" filter on the history table:
// rows of the project (its attendance days, workers attached to / detached from it), a day moved away from it,
// and rows without a project (worker card changes, rows the migration could not attach) of its current team.
export function historyProjectFilter(data, projectId) {
  const p = findProject(data, projectId);
  if (!p) return null;
  const parts = [`project_id.eq.${p.id}`, `old_project_id.eq.${p.id}`];
  if (p.workerIds.length) parts.push(`and(project_id.is.null,worker_id.in.(${p.workerIds.join(',')}))`);
  return parts.join(',');
}
