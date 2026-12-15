import { SHORT_LABEL, entryKey, totals, projectName, isWorked } from '../lib/logic.js';
import { Mad, Totals } from './Amount.jsx';

const CHOICES = [['full', 'Journée'], ['half', '½ journée'], ['absent', 'Absent'], ['off', 'Repos']];

function WorkerCard({ worker, data, project, days, selectedIndex, onSetStatus, onTogglePaid, onEdit, onSelect }) {
  const e = data.attendance[entryKey(worker.id, days[selectedIndex].key)], status = e ? e.status : '';
  const elsewhere = e && e.project !== project;   // day recorded under another project
  const canPay = e && isWorked(e.status);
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
      {e && e.paid ? '✓ Journée payée' : e && !canPay ? 'Pas de paie ce jour' : 'Non payée · toucher pour marquer payée'}</button>
    <div className="strip">
      {days.map(x => { const d = data.attendance[entryKey(worker.id, x.key)];
        return <button key={x.key} className={`${d ? d.status : ''} ${d && d.paid ? 'paid' : ''} ${x.index === selectedIndex ? 'sel' : ''}`}
                       onClick={() => onSelect(x.index)}>{d ? SHORT_LABEL[d.status] : x.weekday[0].toUpperCase()}</button>; })}
    </div>
    <Totals t={totals(data.attendance, worker.id, days.map(x => x.key))} />
  </div>;
}

// Attendance of the open project: only its workers (`workers`), days recorded under `project`.
export default function DayView(props) {
  const { data, workers, project, days, selectedIndex } = props, selected = days[selectedIndex];
  if (!workers.length)
    return <section><div className="empty">Aucune personne sur ce projet.<br />Touchez <b>+</b> pour en ajouter une.</div></section>;
  const present = workers.filter(w => { const e = data.attendance[entryKey(w.id, selected.key)];
    return e && e.project === project && isWorked(e.status); }).length;
  return <section>
    <div className="daytitle">{selected.date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
      <small>{present} / {workers.length} présents</small></div>
    {workers.map(w => <WorkerCard key={w.id} worker={w} {...props} />)}
  </section>;
}
