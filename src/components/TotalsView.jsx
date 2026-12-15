import { useState } from 'react';
import { totals, teamTotals } from '../lib/logic.js';
import { Mad, Totals } from './Amount.jsx';

// Totals across all weeks, for all projects or a single one
// initialProject: the open project (the filter starts on it).
export default function TotalsView({ data, initialProject }) {
  const [only, setOnly] = useState(initialProject || '');   // '' = all projects
  if (!data.workers.length) return <section><div className="empty">Aucune personne pour l'instant.</div></section>;
  const projectId = data.projects.some(p => p.id === only) ? only : null;
  return <section>
    {data.projects.length > 1 && <div className="h-filter">
      <select aria-label="Filtrer par projet" value={projectId || ''} onChange={e => setOnly(e.target.value)}>
        <option value="">Tous les projets</option>
        {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>}
    <div className="daytitle">Toutes les semaines</div>
    <div className="card grand"><div className="tot-row"><b>Total équipe</b></div><Totals t={teamTotals(data, projectId)} /></div>
    {data.workers.map(w => <div className="card" key={w.id}>
      <div className="tot-row"><b>{w.name}</b><small><Mad n={w.rate || 0} /> / jour</small></div>
      <Totals t={totals(data.attendance, w.id, null, projectId)} />
    </div>)}
  </section>;
}
