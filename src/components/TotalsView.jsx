import { totals, teamTotals, totalsWorkers } from '../lib/logic.js';
import { Mad, Totals } from './Amount.jsx';

// Totals across all weeks for the open project (like Pointage): its team, plus workers detached
// from it who still have days there; amounts only count the days of this project.
export default function TotalsView({ data, projectId }) {
  const workers = totalsWorkers(data, projectId);
  if (!workers.length) return <section><div className="empty">Aucune personne sur ce projet pour l'instant.</div></section>;
  return <section>
    <div className="daytitle">Toutes les semaines</div>
    <div className="card grand"><div className="tot-row"><b>Total équipe</b></div><Totals t={teamTotals(data, projectId)} /></div>
    {workers.map(w => <div className="card" key={w.id}>
      <div className="tot-row"><b>{w.name}</b><small><Mad n={w.rate || 0} /> / jour</small></div>
      <Totals t={totals(data.attendance, w.id, null, projectId)} />
    </div>)}
  </section>;
}
