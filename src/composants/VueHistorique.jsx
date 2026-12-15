import { useCallback, useEffect, useState } from 'react';
import { loadHistory, H_PAGE } from '../lib/supabase.js';
import { historyGroups } from '../lib/logique.js';

const ICO = { ajout: '+', modification: '✎', suppression: '✕' };

// Historique des actions, écrit par la base (historique.sql), ici en lecture seule.
export default function VueHistorique({ people, todayKey, who, onWho }) {
  const [rows, setRows] = useState(null);     // null = chargement
  const [done, setDone] = useState(false), [failed, setFailed] = useState(false);

  const more = useCallback(async (current, reset) => {
    try {
      const data = await loadHistory(current.length, who);
      setRows(reset ? data : current.concat(data)); setDone(data.length < H_PAGE); setFailed(false);
    } catch { setFailed(true); }
  }, [who]);

  useEffect(() => { setRows(null); setFailed(false); more([], true); }, [more]);

  let contenu;
  if (failed) contenu = <div className="empty">Historique indisponible.</div>;
  else if (!rows) contenu = <div className="empty">Chargement…</div>;
  else if (!rows.length) contenu = <div className="empty">Aucune action enregistrée pour l'instant.</div>;
  else contenu = historyGroups(rows, todayKey).map(g => <div className="h-group" key={g.day}>
    <div className="h-day">{g.label}</div>
    {g.items.map(h => <div className="h-item" key={h.id}>
      <div className={`h-ico ${h.action}`}>{ICO[h.action] || '•'}</div>
      <div className="h-txt"><b>{h.travailleur_nom || '?'}</b><p>{h.detail}</p><small>{h.heure} · {h.quoi}</small></div>
    </div>)}
  </div>);

  return <section>
    <div className="h-filter">
      <select aria-label="Filtrer par personne" value={who} onChange={e => onWho(e.target.value)}>
        <option value="">Toutes les personnes</option>
        {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
    {contenu}
    {rows && rows.length > 0 && !done && !failed && <button className="ghost" onClick={() => more(rows, false)}>Voir plus</button>}
  </section>;
}
