import { useCallback, useEffect, useMemo, useState } from 'react';
import { sb, load, queries, runQueries } from './lib/supabase.js';
import { EMPTY, dateKey, entryKey, mondayOf, dayIndex, addDays, weekDays, setStatus, togglePaid, addWorker, removeWorker,
         updateWorker, payDays, weekCsv, currentProject, addProject } from './lib/logic.js';
import Login from './components/Login.jsx';
import Header from './components/Header.jsx';
import DayView from './components/DayView.jsx';
import TotalsView from './components/TotalsView.jsx';
import HistoryView from './components/HistoryView.jsx';
import WorkerDialog from './components/WorkerDialog.jsx';
import MenuDialog from './components/MenuDialog.jsx';
import ProjectDialog from './components/ProjectDialog.jsx';
import { Toast, useToast } from './components/Toast.jsx';

const now = new Date(), todayKey = dateKey(now);

// Selected project, remembered on this phone only (convenience: if storage is lost, the first project is used)
const PROJECT_KEY = 'pointage.project';
const readProject = () => { try { return localStorage.getItem(PROJECT_KEY) || ''; } catch { return ''; } };
const saveProject = id => { try { localStorage.setItem(PROJECT_KEY, id); } catch { /* ignored */ } };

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
  const [view, setView] = useState('day');              // day | totals | history
  const [historyWorkerId, setHistoryWorkerId] = useState('');  // history filter (kept between visits)
  const [editing, setEditing] = useState(false);       // false = closed, null = new worker, otherwise the worker
  const [menuOpen, setMenuOpen] = useState(false);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [wantedProject, setWantedProject] = useState(readProject);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [toast, showToast] = useToast();

  const days = useMemo(() => weekDays(monday), [monday]);
  const selected = days[selectedIndex];
  const project = currentProject(data, wantedProject);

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
    if (!project) { showToast('Créez d\'abord un projet'); setProjectDialogOpen(true); return; }
    const next = setStatus(data, worker, selected.key, status, project);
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
  function onProject(id) { setWantedProject(id); saveProject(id); }
  function onProjectDialogClose(action, name) {
    setProjectDialogOpen(false);
    if (action !== 'save' || !name) return;
    const created = { id: crypto.randomUUID(), name };
    setData(addProject(data, created)); onProject(created.id); run(queries.insertProject(created));
    showToast('Projet créé');
  }

  // ---------- Worker dialog ----------
  function onWorkerDialogClose(action, name, rate) {
    const worker = editing; setEditing(false);
    if (!action || action === 'cancel') return;
    if (!worker) {
      if (!name) return;
      const created = { id: crypto.randomUUID(), name, rate };
      setData(addWorker(data, created)); run(queries.insertWorker(created));
      showToast('Personne ajoutée'); return;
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
      <Header days={days} selectedIndex={selectedIndex} todayKey={todayKey} showDays={view === 'day'} showWeek={view !== 'history'}
              onShift={n => setMonday(addDays(monday, n))} onSelect={setSelectedIndex} onMenu={() => setMenuOpen(true)}
              projects={data.projects} project={project} onProject={onProject} onNewProject={() => setProjectDialogOpen(true)} />
      <main>
        {view === 'day' && <DayView data={data} project={project} days={days} selectedIndex={selectedIndex} onSetStatus={onSetStatus}
                                    onTogglePaid={onTogglePaid} onEdit={w => setEditing(w)} onSelect={setSelectedIndex} />}
        {view === 'totals' && <TotalsView data={data} />}
        {view === 'history' && <HistoryView workers={data.workers} todayKey={todayKey} onWorkerId={setHistoryWorkerId}
                                            workerId={data.workers.some(w => w.id === historyWorkerId) ? historyWorkerId : ''} />}
      </main>
      {view === 'day' && <button className="fab" aria-label="Ajouter une personne" onClick={() => setEditing(null)}>+</button>}
      <nav>
        <button className={view === 'day' ? 'sel' : ''} onClick={() => onView('day')}><span>📋</span>Pointage</button>
        <button className={view === 'totals' ? 'sel' : ''} onClick={() => onView('totals')}><span>💰</span>Totaux</button>
        <button className={view === 'history' ? 'sel' : ''} onClick={() => onView('history')}><span>🕘</span>Historique</button>
      </nav>
    </div>}
    {editing !== false && <WorkerDialog worker={editing} onClose={onWorkerDialogClose} />}
    {projectDialogOpen && <ProjectDialog first={!data.projects.length} onClose={onProjectDialogClose} />}
    {menuOpen && <MenuDialog canInstall={!!installPrompt} onClose={onMenuClose} />}
    <Toast toast={toast} />
  </>;
}
