const shortDate = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export default function Header({ days, selectedIndex, todayKey, showDays, showWeek, onShift, onSelect, onMenu }) {
  return <header>
    <div className="top">
      <h1>Pointage chantier</h1>
      <button className="icon" aria-label="Menu" onClick={onMenu}>⋯</button>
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
