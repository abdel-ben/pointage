import { useCallback, useEffect, useState } from 'react';
import { loadHistory, HISTORY_PAGE } from '../lib/supabase.js';
import { historyGroups } from '../lib/logic.js';

const ICON = { insert: '+', update: '✎', delete: '✕' };

// Action history, written by the database (sql/history.sql), read-only here.
// workers: the open project's team (worker filter); projectFilter: its rows (historyProjectFilter).
export default function HistoryView({ workers, todayKey, workerId, projectFilter, onWorkerId }) {
  const [rows, setRows] = useState(null);     // null = loading
  const [done, setDone] = useState(false), [failed, setFailed] = useState(false);

  const loadMore = useCallback(async (current, reset) => {
    try {
      const data = await loadHistory(current.length, workerId, projectFilter);
      setRows(reset ? data : current.concat(data)); setDone(data.length < HISTORY_PAGE); setFailed(false);
    } catch { setFailed(true); }
  }, [workerId, projectFilter]);

  useEffect(() => { setRows(null); setFailed(false); loadMore([], true); }, [loadMore]);

  let content;
  if (failed) content = <div className="empty">Historique indisponible.</div>;
  else if (!rows) content = <div className="empty">Chargement…</div>;
  else if (!rows.length) content = <div className="empty">Aucune action enregistrée sur ce projet pour l'instant.</div>;
  else content = historyGroups(rows, todayKey).map(g => <div className="h-group" key={g.day}>
    <div className="h-day">{g.label}</div>
    {g.items.map(h => <div className="h-item" key={h.id}>
      <div className={`h-icon ${h.action}`}>{ICON[h.action] || '•'}</div>
      <div className="h-text"><b>{h.worker_name || '?'}</b><p>{h.detail}</p><small>{h.time} · {h.what}</small></div>
    </div>)}
  </div>);

  return <section>
    {workers.length > 1 && <div className="h-filter">
      <select aria-label="Filtrer par personne" value={workerId} onChange={e => onWorkerId(e.target.value)}>
        <option value="">Toutes les personnes</option>
        {workers.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
    </div>}
    {content}
    {rows && rows.length > 0 && !done && !failed && <button className="ghost" onClick={() => loadMore(rows, false)}>Voir plus</button>}
  </section>;
}
