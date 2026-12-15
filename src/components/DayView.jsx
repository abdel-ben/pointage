import { SHORT_LABEL, entryKey, totals, projectName } from '../lib/logic.js';
import { Mad, Totals } from './Amount.jsx';

const CHOICES = [['full', 'Journée'], ['half', '½ journée'], ['absent', 'Absent']];

function WorkerCard({ worker, data, project, days, selectedIndex, onSetStatus, onTogglePaid, onEdit, onSelect }) {
  const e = data.attendance[entryKey(worker.id, days[selectedIndex].key)], status = e ? e.status : '';
  const elsewhere = e && e.project !== project;   // day recorded under another project
  const canPay = e && e.status !== 'absent';
  return <div className="card">
    <div className="head">
      <div className="who"><b>{worker.name}</b><small><Mad n={worker.rate || 0} /> / jour</small></div>
      <button className="edit" onClick={() => onEdit(worker)}>Modifier</button>
    </div>
    {elsewhere && <div className="elsewhere">Ce jour : projet « {projectName(data, e.project) || '?'} » · toucher un choix le passe sur ce projet</div>}
    <div className="choices">
      {CHOICES.map(([value, label]) =>
        <button key={value} data-status={value} className={status === value ? (elsewhere ? 'on other' : 'on') : ''} onClick={() => onSetStatus(worker, value)}>{label}</button>)}
    </div>
    <button className={`paybtn ${e && e.paid ? 'on' : ''}`} disabled={!canPay} onClick={() => onTogglePaid(worker)}>
      {e && e.paid ? '✓ Journée payée' : 'Non payée · toucher pour marquer payée'}</button>
    <div className="strip">
      {days.map(x => { const d = data.attendance[entryKey(worker.id, x.key)];
        return <button key={x.key} className={`${d ? d.status : ''} ${d && d.paid ? 'paid' : ''} ${x.index === selectedIndex ? 'sel' : ''}`}
                       onClick={() => onSelect(x.index)}>{d ? SHORT_LABEL[d.status] : x.weekday[0].toUpperCase()}</button>; })}
    </div>
    <Totals t={totals(data.attendance, worker.id, days.map(x => x.key))} />
  </div>;
}

export default function DayView(props) {
  const { data, days, selectedIndex } = props, selected = days[selectedIndex];
  if (!data.workers.length)
    return <section><div className="empty">Aucune personne pour l'instant.<br />Touchez <b>+</b> pour ajouter la première.</div></section>;
  const present = data.workers.filter(w => { const e = data.attendance[entryKey(w.id, selected.key)]; return e && e.status !== 'absent'; }).length;
  return <section>
    <div className="daytitle">{selected.date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
      <small>{present} / {data.workers.length} présents</small></div>
    {data.workers.map(w => <WorkerCard key={w.id} worker={w} {...props} />)}
  </section>;
}
