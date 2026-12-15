const shortDate = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

const NEW_PROJECT = '__new';

export default function Header({ days, selectedIndex, todayKey, showDays, showWeek, onShift, onSelect, onMenu,
                                projects, project, onProject, onNewProject }) {
  return <header>
    <div className="top">
      <h1>Pointage chantier</h1>
      <button className="icon" aria-label="Menu" onClick={onMenu}>⋯</button>
    </div>
    {/* Selected project: new attendance days are recorded under it */}
    <div className="project">
      {projects.length
        ? <select aria-label="Projet" value={project || ''}
                  onChange={e => e.target.value === NEW_PROJECT ? onNewProject() : onProject(e.target.value)}>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value={NEW_PROJECT}>＋ Nouveau projet…</option>
          </select>
        : <button onClick={onNewProject}>＋ Créer un projet</button>}
    </div>
    {showWeek && <div className="week">
      <button aria-label="Semaine précédente" onClick={() => onShift(-7)}>‹</button>
      <span>{`${shortDate(days[0].date)} – ${shortDate(days[6].date)} ${days[6].date.getFullYear()}`}</span>
      <button aria-label="Semaine suivante" onClick={() => onShift(7)}>›</button>
    </div>}
    {showDays && <div className="days">
      {days.map(x => <button key={x.key} className={`${x.index === selectedIndex ? 'sel' : ''} ${x.key === todayKey ? 'today' : ''}`}
                             onClick={() => onSelect(x.index)}>
        <small>{x.weekday}</small><b>{x.dayOfMonth}</b></button>)}
    </div>}
  </header>;
}
