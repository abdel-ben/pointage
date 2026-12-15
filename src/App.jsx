import { useCallback, useEffect, useMemo, useState } from 'react';
import { sb, load, queries, runQueries } from './lib/supabase.js';
import { EMPTY, dateKey, entryKey, mondayOf, dayIndex, addDays, weekDays, setStatus, togglePaid, addWorker, removeWorker,
         updateWorker, payDays, weekCsv, findProject, addProject, projectWorkers, attachWorker, detachWorker,
         historyProjectFilter } from './lib/logic.js';
import Login from './components/Login.jsx';
import Header from './components/Header.jsx';
import DayView from './components/DayView.jsx';
import TotalsView from './components/TotalsView.jsx';
import HistoryView from './components/HistoryView.jsx';
import WorkerDialog from './components/WorkerDialog.jsx';
import MenuDialog from './components/MenuDialog.jsx';
import ProjectDialog from './components/ProjectDialog.jsx';
import ProjectsView from './components/ProjectsView.jsx';
import { Toast, useToast } from './components/Toast.jsx';

const now = new Date(), todayKey = dateKey(now);

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

export default function App() {
  const [phase, setPhase] = useState('starting');      // starting | login | app
  const [loginError, setLoginError] = useState('');
  const [data, setData] = useState(EMPTY);
  const [monday, setMonday] = useState(() => mondayOf(now));
  const [selectedIndex, setSelectedIndex] = useState(dayIndex(now));
  const [view, setView] = useState('projects');         // projects (home) | day | totals | history
  const [projectId, setProjectId] = useState('');       // open project ('' = none yet)
  const [historyWorkerId, setHistoryWorkerId] = useState('');  // history filter (kept between visits)
  const [editing, setEditing] = useState(false);       // false = closed, null = new worker, otherwise the worker
  const [menuOpen, setMenuOpen] = useState(false);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);

  const [installPrompt, setInstallPrompt] = useState(null);
  const [toast, showToast] = useToast();

  const days = useMemo(() => weekDays(monday), [monday]);
  const selected = days[selectedIndex];
  const project = findProject(data, projectId);       // null if none open (or it disappeared after a reload)
  const workers = project ? projectWorkers(data, project.id) : [];
  // Pointage, Totaux and Historique all show the open project: without one, back to the home page
  const shownView = view !== 'projects' && !project ? 'projects' : view;

  const showLogin = useCallback(msg => { setLoginError(msg || ''); setPhase('login'); }, []);

  const start = useCallback(async () => {
    if (!sb) return showLogin('Configuration Supabase manquante (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).');
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showLogin();
    try { setData(await load()); }
    catch { showToast('Pas de connexion au serveur'); setTimeout(start, 5000); return; } // offline: try again
    setPhase('app');
  }, [showLogin, showToast]);

  useEffect(() => { start(); }, [start]);

  // Runs writes; on failure, warns and reloads from the database to stay accurate.
  const run = useCallback(async (...list) => {
    const result = await runQueries(list);
    if (result === 'auth') return showLogin();
    if (result === 'error') {
      showToast(navigator.onLine === false ? 'Pas de connexion : non enregistré' : 'Erreur d\'enregistrement');
      try { setData(await load()); } catch { /* keep what is displayed */ }
    }
  }, [showLogin, showToast]);

  // ---------- Installable app (PWA) ----------
  useEffect(() => {
    const before = e => { e.preventDefault(); setInstallPrompt(e); };
    const installed = () => { setInstallPrompt(null); showToast('Application installée'); };
    window.addEventListener('beforeinstallprompt', before);
    window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('beforeinstallprompt', before); window.removeEventListener('appinstalled', installed); };
  }, [showToast]);

  // ---------- Attendance entry ----------
  function onSetStatus(worker, status) {
    const next = setStatus(data, worker, selected.key, status, project.id);
    setData(next);
    if (navigator.vibrate) navigator.vibrate(15);
    run(queries.saveAttendance(next, worker.id, selected.key));
  }
  function onTogglePaid(worker) {
    const next = togglePaid(data, worker.id, selected.key);
    if (!next) return;
    setData(next);
    showToast(next.attendance[entryKey(worker.id, selected.key)].paid ? 'Journée payée' : 'Journée non payée');
    run(queries.saveAttendance(next, worker.id, selected.key));
  }

  // ---------- Projects ----------
  function openProject(id) { setProjectId(id); onView('day'); }
  function onProjectDialogClose(action, name) {
    setProjectDialogOpen(false);
    if (action !== 'save' || !name) return;
    const created = { id: crypto.randomUUID(), name };
    setData(addProject(data, created)); run(queries.insertProject(created));
    showToast('Projet créé'); openProject(created.id);   // next step: add its workers
  }

  // ---------- Worker dialog ----------
  function onWorkerDialogClose(action, name, rate, existingId) {
    const worker = editing; setEditing(false);
    if (!action || action === 'cancel') return;
    if (!worker) {   // added to the open project: an existing worker, or a new one
      if (existingId) {
        setData(attachWorker(data, project.id, existingId)); run(queries.attachWorker(project.id, existingId));
        showToast('Personne ajoutée au projet'); return;
      }
      if (!name) return;
      const created = { id: crypto.randomUUID(), name, rate };
      setData(attachWorker(addWorker(data, created), project.id, created.id));
      run(queries.insertWorker(created), queries.attachWorker(project.id, created.id));
      showToast('Personne ajoutée'); return;
    }
    if (action === 'detach') {   // days already recorded on the project are kept
      setData(detachWorker(data, project.id, worker.id)); run(queries.detachWorker(project.id, worker.id));
      showToast('Retirée du projet'); return;
    }
    if (action === 'delete') {
      if (!confirm(`Supprimer ${worker.name} et toutes ses journées ?`)) return;
      setData(removeWorker(data, worker.id)); run(queries.deleteWorker(worker.id));
      return;
    }
    let next = updateWorker(data, worker.id, name, rate);
    const updated = next.workers.find(x => x.id === worker.id);
    const writes = [queries.updateWorker(updated)];
    if (rate !== (worker.rate || 0)) writes.push(queries.rateOfUnpaidDays(worker.id, rate));
    if (action === 'payWeek') {
      const keys = days.map(x => x.key);
      next = payDays(next, worker.id, keys);
      writes.push(queries.payDays(worker.id, keys));
      showToast('Semaine payée');
    }
    setData(next); run(...writes);
  }

  // ---------- Menu ----------
  async function onMenuClose(action) {
    setMenuOpen(false);
    if (action === 'csv') download(`pointage-semaine-${days[0].key}.csv`, weekCsv(data, days), 'text/csv;charset=utf-8');
    if (action === 'today') { setMonday(mondayOf(now)); setSelectedIndex(dayIndex(now)); }
    if (action === 'logout') { await sb.auth.signOut(); setData(EMPTY); showLogin(); }
    if (action === 'backup') download(`pointage-sauvegarde-${todayKey}.json`, JSON.stringify(data, null, 1), 'application/json');
    if (action === 'install' && installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null); }
  }
  function onView(v) { setView(v); window.scrollTo(0, 0); }

  return <>
    {phase === 'login' && <Login error={loginError} onLoggedIn={start} />}
    {phase === 'app' && <div id="app">
      <Header title={shownView === 'projects' ? 'Pointage chantier' : project.name} days={days} selectedIndex={selectedIndex} todayKey={todayKey} showDays={shownView === 'day'} showWeek={shownView === 'day' || shownView === 'totals'}
              onShift={n => setMonday(addDays(monday, n))} onSelect={setSelectedIndex} onMenu={() => setMenuOpen(true)} />
      <main>
        {shownView === 'projects' && <ProjectsView data={data} todayKey={todayKey} onOpen={openProject} />}
        {shownView === 'day' && <DayView data={data} workers={workers} project={project.id} days={days} selectedIndex={selectedIndex} onSetStatus={onSetStatus}
                                    onTogglePaid={onTogglePaid} onEdit={w => setEditing(w)} onSelect={setSelectedIndex} />}
        {shownView === 'totals' && <TotalsView data={data} projectId={project.id} />}
        {shownView === 'history' && <HistoryView workers={workers} todayKey={todayKey} onWorkerId={setHistoryWorkerId}
                                            projectFilter={historyProjectFilter(data, project.id)}
                                            workerId={workers.some(w => w.id === historyWorkerId) ? historyWorkerId : ''} />}
      </main>
      {shownView === 'projects' && <button className="fab" aria-label="Nouveau projet" onClick={() => setProjectDialogOpen(true)}>+</button>}
      {shownView === 'day' && <button className="fab" aria-label="Ajouter une personne" onClick={() => setEditing(null)}>+</button>}
      <nav>
        <button className={shownView === 'projects' ? 'sel' : ''} onClick={() => onView('projects')}><span>🏗️</span>Projets</button>
        <button className={shownView === 'day' ? 'sel' : ''} disabled={!project} onClick={() => onView('day')}><span>📋</span>Pointage</button>
        <button className={shownView === 'totals' ? 'sel' : ''} disabled={!project} onClick={() => onView('totals')}><span>💰</span>Totaux</button>
        <button className={shownView === 'history' ? 'sel' : ''} disabled={!project} onClick={() => onView('history')}><span>🕘</span>Historique</button>
      </nav>
    </div>}
    {/* key: a fresh dialog for each worker, so a late close event can never apply to another worker */}
    {editing !== false && project && <WorkerDialog key={editing ? editing.id : 'new'} worker={editing} projectName={project.name}
                                                   onClose={onWorkerDialogClose}
                                                   others={data.workers.filter(w => !project.workerIds.includes(w.id))} />}
    {projectDialogOpen && <ProjectDialog first={!data.projects.length} onClose={onProjectDialogClose} />}
    {menuOpen && <MenuDialog canInstall={!!installPrompt} onClose={onMenuClose} />}
    <Toast toast={toast} />
  </>;
}
