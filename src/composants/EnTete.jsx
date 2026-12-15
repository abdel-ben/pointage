const f = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export default function EnTete({ days, selIdx, todayKey, showDays, showWeek, onShift, onSelect, onMenu }) {
  return <header>
    <div className="top">
      <h1>Pointage chantier</h1>
      <button className="icon" aria-label="Menu" onClick={onMenu}>⋯</button>
    </div>
    {showWeek && <div className="week">
      <button aria-label="Semaine précédente" onClick={() => onShift(-7)}>‹</button>
      <span>{`${f(days[0].d)} – ${f(days[6].d)} ${days[6].d.getFullYear()}`}</span>
      <button aria-label="Semaine suivante" onClick={() => onShift(7)}>›</button>
    </div>}
    {showDays && <div className="days">
      {days.map(x => <button key={x.key} className={`${x.i === selIdx ? 'sel' : ''} ${x.key === todayKey ? 'today' : ''}`}
                             onClick={() => onSelect(x.i)}>
        <small>{x.dow}</small><b>{x.n}</b></button>)}
    </div>}
  </header>;
}
