import { TXT, markKey, sums } from '../lib/logique.js';
import { Mad, Sommes } from './Montant.jsx';

const CHOIX = [['F', 'Journée'], ['H', '½ journée'], ['A', 'Absent']];

function CartePersonne({ p, db, days, selIdx, onChoose, onTogglePaid, onEdit, onSelect }) {
  const m = db.marks[markKey(p.id, days[selIdx].key)], s = m ? m.s : '';
  const canPay = m && m.s !== 'A';
  return <div className="card">
    <div className="head">
      <div className="who"><b>{p.name}</b><small><Mad n={p.rate || 0} /> / jour</small></div>
      <button className="edit" onClick={() => onEdit(p)}>Modifier</button>
    </div>
    <div className="choices">
      {CHOIX.map(([k, label]) =>
        <button key={k} data-s={k} className={s === k ? 'on' : ''} onClick={() => onChoose(p, k)}>{label}</button>)}
    </div>
    <button className={`paybtn ${m && m.paid ? 'on' : ''}`} disabled={!canPay} onClick={() => onTogglePaid(p)}>
      {m && m.paid ? '✓ Journée payée' : 'Non payée · toucher pour marquer payée'}</button>
    <div className="strip">
      {days.map(x => { const mm = db.marks[markKey(p.id, x.key)];
        return <button key={x.key} className={`${mm ? mm.s : ''} ${mm && mm.paid ? 'P' : ''} ${x.i === selIdx ? 'sel' : ''}`}
                       onClick={() => onSelect(x.i)}>{mm ? TXT[mm.s] : x.dow[0].toUpperCase()}</button>; })}
    </div>
    <Sommes t={sums(db.marks, p.id, days.map(x => x.key))} />
  </div>;
}

export default function VueJour(props) {
  const { db, days, selIdx } = props, sel = days[selIdx];
  if (!db.people.length)
    return <section><div className="empty">Aucune personne pour l'instant.<br />Touchez <b>+</b> pour ajouter la première.</div></section>;
  const present = db.people.filter(p => { const m = db.marks[markKey(p.id, sel.key)]; return m && m.s !== 'A'; }).length;
  return <section>
    <div className="daytitle">{sel.d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
      <small>{present} / {db.people.length} présents</small></div>
    {db.people.map(p => <CartePersonne key={p.id} p={p} {...props} />)}
  </section>;
}
