import { projectSummary } from '../lib/logic.js';
import { Mad } from './Amount.jsx';

// Home page: one card per project (building site); tapping a card opens its attendance.
export default function ProjectsView({ data, todayKey, onOpen }) {
  if (!data.projects.length)
    return <section><div className="empty">Aucun projet pour l'instant.<br />Touchez <b>+</b> pour créer le premier chantier.</div></section>;
  return <section>
    <div className="daytitle">Projets<small>{data.projects.length} chantier{data.projects.length > 1 ? 's' : ''}</small></div>
    {data.projects.map(p => { const s = projectSummary(data, p.id, todayKey);
      return <button className="card project-card" key={p.id} onClick={() => onOpen(p.id)}>
        <div className="tot-row"><b>{p.name}</b><span className="chevron">›</span></div>
        <div className="project-stats">
          <div><small>Équipe</small><b>{s.workers} pers.</b></div>
          <div><small>Aujourd'hui</small><b>{s.present} présent{s.present > 1 ? 's' : ''}</b></div>
          <div><small>Reste à payer</small><b className={s.remaining > 0 ? 'due' : ''}><Mad n={s.remaining} /></b></div>
        </div>
      </button>; })}
  </section>;
}
