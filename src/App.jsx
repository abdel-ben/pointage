import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sb, load, q, runQueries } from './lib/supabase.js';
import { VIDE, keyOf, mondayOf, dayIndex, addDays, weekDays, chooseStatus, togglePaid, addPerson, removePerson,
         updatePerson, payDays, importRows, weekCsv } from './lib/logique.js';
import Login from './composants/Login.jsx';
import EnTete from './composants/EnTete.jsx';
import VueJour from './composants/VueJour.jsx';
import VueTotaux from './composants/VueTotaux.jsx';
import VueHistorique from './composants/VueHistorique.jsx';
import DialoguePersonne from './composants/DialoguePersonne.jsx';
import DialogueMenu from './composants/DialogueMenu.jsx';
import { Toast, useToast } from './composants/Toast.jsx';

const now = new Date(), todayKey = keyOf(now);

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

export default function App() {
  const [phase, setPhase] = useState('demarrage');   // demarrage | login | app
  const [loginError, setLoginError] = useState('');
  const [db, setDb] = useState(VIDE);
  const [userId, setUserId] = useState(null);
  const [monday, setMonday] = useState(() => mondayOf(now));
  const [selIdx, setSelIdx] = useState(dayIndex(now));
  const [view, setView] = useState('vJour');
  const [histoWho, setHistoWho] = useState('');      // filtre de l'historique (gardé entre deux visites)
  const [editing, setEditing] = useState(false);       // false = fermé, null = nouvelle personne, sinon la personne
  const [menuOpen, setMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [toast, showToast] = useToast();
  const importRef = useRef(null);

  const days = useMemo(() => weekDays(monday), [monday]);
  const sel = days[selIdx];

  const showLogin = useCallback(msg => { setLoginError(msg || ''); setPhase('login'); }, []);

  const start = useCallback(async () => {
    if (!sb) return showLogin('Configuration Supabase manquante (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY).');
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showLogin();
    setUserId(session.user.id);
    try { setDb(await load()); }
    catch { showToast('Pas de connexion au serveur'); setTimeout(start, 5000); return; } // hors ligne : on réessaie
    setPhase('app');
  }, [showLogin, showToast]);

  useEffect(() => { start(); }, [start]);

  // Exécute une écriture ; en cas d'échec, prévient et recharge depuis la base pour rester juste.
  const run = useCallback(async (...queries) => {
    const r = await runQueries(queries);
    if (r === 'auth') return showLogin();
    if (r === 'error') {
      showToast(navigator.onLine === false ? 'Pas de connexion : non enregistré' : 'Erreur d\'enregistrement');
      try { setDb(await load()); } catch { /* on garde l'affichage actuel */ }
    }
  }, [showLogin, showToast]);

  // ---------- Application installable (PWA) ----------
  useEffect(() => {
    const before = e => { e.preventDefault(); setInstallPrompt(e); };
    const installed = () => { setInstallPrompt(null); showToast('Application installée'); };
    window.addEventListener('beforeinstallprompt', before);
    window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('beforeinstallprompt', before); window.removeEventListener('appinstalled', installed); };
  }, [showToast]);

  // ---------- Saisie ----------
  function onChoose(p, s) {
    const next = chooseStatus(db, p, sel.key, s);
    setDb(next);
    if (navigator.vibrate) navigator.vibrate(15);
    run(q.saveMark(next, p.id, sel.key));
  }
  function onTogglePaid(p) {
    const next = togglePaid(db, p.id, sel.key);
    if (!next) return;
    setDb(next);
    showToast(next.marks[p.id + '|' + sel.key].paid ? 'Journée payée' : 'Journée non payée');
    run(q.saveMark(next, p.id, sel.key));
  }

  // ---------- Fiche personne ----------
  function onPersonClose(action, name, rate) {
    const p = editing; setEditing(false);
    if (!action || action === 'cancel') return;
    if (!p) {
      if (!name) return;
      const np = { id: crypto.randomUUID(), name, rate };
      setDb(addPerson(db, np)); run(q.insertPerson(np));
      showToast('Personne ajoutée'); return;
    }
    if (action === 'del') {
      if (!confirm(`Supprimer ${p.name} et toutes ses journées ?`)) return;
      setDb(removePerson(db, p.id)); run(q.deletePerson(p.id));
      return;
    }
    let next = updatePerson(db, p.id, name, rate);
    const np = next.people.find(x => x.id === p.id);
    const writes = [q.updatePerson(np)];
    if (rate !== (p.rate || 0)) writes.push(q.rateUnpaid(p.id, rate));
    if (action === 'paywk') {
      const keys = days.map(x => x.key);
      next = payDays(next, p.id, keys);
      writes.push(q.payDays(p.id, keys));
      showToast('Semaine payée');
    }
    setDb(next); run(...writes);
  }

  // ---------- Menu ----------
  async function onMenuClose(a) {
    setMenuOpen(false);
    if (a === 'csv') download(`pointage-semaine-${days[0].key}.csv`, weekCsv(db, days), 'text/csv;charset=utf-8');
    if (a === 'today') { setMonday(mondayOf(now)); setSelIdx(dayIndex(now)); }
    if (a === 'logout') { await sb.auth.signOut(); setUserId(null); setDb(VIDE); showLogin(); }
    if (a === 'backup') download(`pointage-sauvegarde-${todayKey}.json`, JSON.stringify(db, null, 1), 'application/json');
    if (a === 'import') importRef.current.click();
    if (a === 'install' && installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null); }
  }
  async function onImportFile(e) {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const { people, marks } = importRows(d, () => crypto.randomUUID());
      if (!confirm(`Remplacer les données actuelles par ce fichier (${d.people.length} personnes) ?`)) return;
      await run(q.deleteAll(userId),
                ...(people.length ? [q.insertPeople(people)] : []),
                ...(marks.length ? [q.insertMarks(marks)] : []));
      setDb(await load()); showToast('Données importées');
    } catch { showToast('Fichier non reconnu'); }
  }

  function onView(v) { setView(v); window.scrollTo(0, 0); }

  return <>
    {phase === 'login' && <Login error={loginError} onLoggedIn={start} />}
    {phase === 'app' && <div id="app">
      <EnTete days={days} selIdx={selIdx} todayKey={todayKey} showDays={view === 'vJour'} showWeek={view !== 'vHisto'}
              onShift={n => setMonday(addDays(monday, n))} onSelect={setSelIdx} onMenu={() => setMenuOpen(true)} />
      <main>
        {view === 'vJour' && <VueJour db={db} days={days} selIdx={selIdx} onChoose={onChoose} onTogglePaid={onTogglePaid}
                                      onEdit={p => setEditing(p)} onSelect={setSelIdx} />}
        {view === 'vTotaux' && <VueTotaux db={db} />}
        {view === 'vHisto' && <VueHistorique people={db.people} todayKey={todayKey} onWho={setHistoWho}
                                             who={db.people.some(p => p.id === histoWho) ? histoWho : ''} />}
      </main>
      {view === 'vJour' && <button className="fab" aria-label="Ajouter une personne" onClick={() => setEditing(null)}>+</button>}
      <nav>
        <button className={view === 'vJour' ? 'sel' : ''} onClick={() => onView('vJour')}><span>📋</span>Pointage</button>
        <button className={view === 'vTotaux' ? 'sel' : ''} onClick={() => onView('vTotaux')}><span>💰</span>Totaux</button>
        <button className={view === 'vHisto' ? 'sel' : ''} onClick={() => onView('vHisto')}><span>🕘</span>Historique</button>
      </nav>
    </div>}
    {editing !== false && <DialoguePersonne person={editing} onClose={onPersonClose} />}
    {menuOpen && <DialogueMenu canInstall={!!installPrompt} onClose={onMenuClose} />}
    <Toast toast={toast} />
    <input type="file" ref={importRef} accept=".json,application/json" className="hidden" onChange={onImportFile} />
  </>;
}
