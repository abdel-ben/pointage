import { totals, teamTotals } from '../lib/logic.js';
import { Mad, Totals } from './Amount.jsx';

// Totals across all weeks
export default function TotalsView({ data }) {
  if (!data.workers.length) return <section><div className="empty">Aucune personne pour l'instant.</div></section>;
  return <section>
    <div className="daytitle">Toutes les semaines</div>
    <div className="card grand"><div className="tot-row"><b>Total équipe</b></div><Totals t={teamTotals(data)} /></div>
    {data.workers.map(w => <div className="card" key={w.id}>
      <div className="tot-row"><b>{w.name}</b><small><Mad n={w.rate || 0} /> / jour</small></div>
      <Totals t={totals(data.attendance, w.id, null)} />
    </div>)}
  </section>;
}
