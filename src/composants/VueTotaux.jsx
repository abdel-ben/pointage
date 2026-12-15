import { sums, grandTotal } from '../lib/logique.js';
import { Mad, Sommes } from './Montant.jsx';

// Totaux toutes semaines confondues
export default function VueTotaux({ db }) {
  if (!db.people.length) return <section><div className="empty">Aucune personne pour l'instant.</div></section>;
  return <section>
    <div className="daytitle">Toutes les semaines</div>
    <div className="card grand"><div className="tot-row"><b>Total équipe</b></div><Sommes t={grandTotal(db)} /></div>
    {db.people.map(p => <div className="card" key={p.id}>
      <div className="tot-row"><b>{p.name}</b><small><Mad n={p.rate || 0} /> / jour</small></div>
      <Sommes t={sums(db.marks, p.id, null)} />
    </div>)}
  </section>;
}
