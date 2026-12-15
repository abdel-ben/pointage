// Supabase: sign-in and online data.
// Tables: workers (id, name, daily_rate), projects (id, name), project_workers (project_id, worker_id) and
// attendance (worker_id, day, project_id, status, paid, daily_rate); history is read-only.
// The URL and publishable key come from environment variables at build time
// (.env.local locally, GitHub repository variables online).
import { createClient } from '@supabase/supabase-js';
import { fromRows, attendanceRow, entryKey, STATUSES, isWorked } from './logic.js';

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const sb = url && key ? createClient(url, key) : null;

export async function load() {
  const [w, a, p, m] = await Promise.all([
    sb.from('workers').select('id, name, daily_rate').order('created_at'),
    sb.from('attendance').select('worker_id, day, project_id, status, paid, daily_rate'),
    sb.from('projects').select('id, name').order('created_at'),
    sb.from('project_workers').select('project_id, worker_id').order('created_at'),
  ]);
  const error = w.error || a.error || p.error || m.error;
  if (error) throw error;
  return fromRows(w.data, a.data, p.data, m.data);
}

// Write queries (pass them to run(), which executes them in order).
export const queries = {
  saveAttendance(data, workerId, day) {
    const e = data.attendance[entryKey(workerId, day)];
    return e
      ? sb.from('attendance').upsert(attendanceRow(workerId, day, e), { onConflict: 'worker_id,day' })
      : sb.from('attendance').delete().eq('worker_id', workerId).eq('day', day);
  },
  insertProject: p => sb.from('projects').insert({ id: p.id, name: p.name }),
  attachWorker: (projectId, workerId) => sb.from('project_workers')
    .upsert({ project_id: projectId, worker_id: workerId }, { onConflict: 'project_id,worker_id', ignoreDuplicates: true }),
  detachWorker: (projectId, workerId) => sb.from('project_workers').delete().eq('project_id', projectId).eq('worker_id', workerId),
  insertWorker: w => sb.from('workers').upsert({ id: w.id, name: w.name, daily_rate: w.rate || 0 }),
  updateWorker: w => sb.from('workers').update({ name: w.name, daily_rate: w.rate || 0 }).eq('id', w.id),
  deleteWorker: workerId => sb.from('workers').delete().eq('id', workerId), // attendance follows (on delete cascade)
  // Unpaid days follow the new rate; paid days keep the old one.
  rateOfUnpaidDays: (workerId, rate) => sb.from('attendance').update({ daily_rate: rate }).eq('worker_id', workerId).eq('paid', false),
  // Worked days only (absent and rest days can never be paid).
  payDays: (workerId, keys) => sb.from('attendance').update({ paid: true }).eq('worker_id', workerId).in('day', keys)
    .in('status', STATUSES.filter(isWorked)),
};

// Runs writes in order; returns 'ok', 'auth' (session expired) or 'error'.
export async function runQueries(list) {
  try {
    for (const query of list) {
      const { error } = await query;
      if (error) throw error;
    }
    return 'ok';
  } catch (err) {
    if (err && (err.code === 'PGRST301' || /JWT/i.test(err.message || ''))) return 'auth';
    return 'error';
  }
}

// History: one page of rows, most recent first, optionally for a single worker.
export const HISTORY_PAGE = 50;
// projectFilter: "or" filter from historyProjectFilter() (rows of the open project), or null for all rows.
export async function loadHistory(offset, workerId, projectFilter) {
  let query = sb.from('history').select('id, at, entity, action, worker_name, day, detail')
    .order('at', { ascending: false }).order('id', { ascending: false })
    .range(offset, offset + HISTORY_PAGE - 1);
  if (projectFilter) query = query.or(projectFilter);
  if (workerId) query = query.eq('worker_id', workerId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
