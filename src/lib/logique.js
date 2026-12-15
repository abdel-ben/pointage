// Logique pure (sans React ni Supabase) : semaines, totaux, conversions, modifications des données.
//
// Données en mémoire : { people:[{id,name,rate}], marks:{ "idPersonne|AAAA-MM-JJ": {s:"F"|"H"|"A", paid:bool, rate:number} } }
// "rate" est copié dans chaque journée : changer un salaire ne modifie pas les journées déjà payées.
// Toutes les fonctions qui modifient renvoient de nouveaux objets (pas de mutation), pour React.

export const VAL = { F: 1, H: 0.5, A: 0 };
export const TXT = { F: 'C', H: '½', A: 'A' };
export const TO_DB = { F: 'complet', H: 'demi', A: 'absent' };
export const FROM_DB = { complet: 'F', demi: 'H', absent: 'A' };
export const VIDE = { people: [], marks: {} };

const pad = n => String(n).padStart(2, '0');
export const num = n => (Math.round(n * 100) / 100).toLocaleString('fr-FR');
export const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const markKey = (pid, day) => pid + '|' + day;

// ---------- Semaine (lundi → dimanche) ----------
export const mondayOf = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
export const dayIndex = d => (d.getDay() + 6) % 7; // 0 = lundi
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export function weekDays(monday) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    return { d, i, n: d.getDate(), key: keyOf(d),
             dow: d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '') };
  });
}

// ---------- Totaux ----------
// keys : liste des jours à compter, ou null pour toutes les semaines.
export function sums(marks, pid, keys) {
  let jours = 0, du = 0, paye = 0;
  for (const [k, m] of Object.entries(marks)) {
    const [p, day] = k.split('|');
    if (p !== pid || (keys && !keys.includes(day))) continue;
    const v = VAL[m.s] || 0, amount = v * (m.rate || 0);
    jours += v; du += amount; if (m.paid) paye += amount;
  }
  return { jours, du, paye, reste: du - paye };
}
export function grandTotal(db) {
  const all = { jours: 0, du: 0, paye: 0, reste: 0 };
  for (const p of db.people) { const t = sums(db.marks, p.id, null); for (const k in all) all[k] += t[k]; }
  return all;
}

// ---------- Conversion base ↔ mémoire ----------
export function fromRows(travailleurs, journees) {
  const db = { people: travailleurs.map(r => ({ id: r.id, name: r.nom, rate: Number(r.salaire_journalier) })), marks: {} };
  for (const r of journees) db.marks[markKey(r.travailleur_id, r.jour)] =
    { s: FROM_DB[r.statut], paid: r.paye, rate: Number(r.salaire_journalier) };
  return db;
}
export const markRow = (pid, day, m, now = new Date()) => ({ travailleur_id: pid, jour: day, statut: TO_DB[m.s], paye: !!m.paid,
                                                             salaire_journalier: m.rate || 0, modifie_le: now.toISOString() });

// ---------- Modifications ----------
// Toucher un statut : retoucher le même efface la journée ; passer à "absent" retire le paiement.
export function chooseStatus(db, person, day, s) {
  const key = markKey(person.id, day), m = db.marks[key], marks = { ...db.marks };
  if (m && m.s === s) delete marks[key];
  else if (m) marks[key] = { ...m, s, paid: s === 'A' ? false : m.paid };
  else marks[key] = { s, paid: false, rate: person.rate || 0 };
  return { ...db, marks };
}
// Basculer payé / non payé (impossible pour une absence ou un jour vide) ; renvoie null si rien à faire.
export function togglePaid(db, pid, day) {
  const key = markKey(pid, day), m = db.marks[key];
  if (!m || m.s === 'A') return null;
  return { ...db, marks: { ...db.marks, [key]: { ...m, paid: !m.paid } } };
}
export const addPerson = (db, person) => ({ ...db, people: [...db.people, person] });
export function removePerson(db, pid) {
  const marks = Object.fromEntries(Object.entries(db.marks).filter(([k]) => !k.startsWith(pid + '|')));
  return { people: db.people.filter(p => p.id !== pid), marks };
}
// Nom et salaire ; les journées non payées suivent le nouveau salaire, les payées gardent l'ancien.
export function updatePerson(db, pid, name, rate) {
  const p = db.people.find(x => x.id === pid);
  const np = { ...p, name: name || p.name, rate };
  let marks = db.marks;
  if (rate !== (p.rate || 0)) marks = Object.fromEntries(Object.entries(db.marks).map(([k, m]) =>
    [k, k.startsWith(pid + '|') && !m.paid ? { ...m, rate } : m]));
  return { people: db.people.map(x => x.id === pid ? np : x), marks };
}
// Marquer payées toutes les journées travaillées des jours donnés.
export function payDays(db, pid, keys) {
  const marks = { ...db.marks };
  for (const k of keys) { const key = markKey(pid, k), m = marks[key]; if (m && m.s !== 'A') marks[key] = { ...m, paid: true }; }
  return { ...db, marks };
}

// ---------- Import / export ----------
// Fichier de sauvegarde → lignes à insérer. Les anciens identifiants ne sont pas forcément des UUID :
// on en crée de nouveaux et on relie les journées. Lève une erreur si le fichier n'a pas la bonne forme.
export function importRows(d, newId) {
  if (!d || !Array.isArray(d.people) || !d.marks || typeof d.marks !== 'object') throw new Error('Fichier non reconnu');
  const ids = {};
  const people = d.people.map(p => (ids[p.id] = newId(), { id: ids[p.id], nom: String(p.name), salaire_journalier: Number(p.rate) || 0 }));
  const marks = Object.entries(d.marks).filter(([k, m]) => ids[k.split('|')[0]] && TO_DB[m.s]).map(([k, m]) => {
    const [pid, day] = k.split('|');
    return { travailleur_id: ids[pid], jour: day, statut: TO_DB[m.s], paye: !!m.paid && m.s !== 'A', salaire_journalier: Number(m.rate) || 0 };
  });
  return { people, marks };
}
export function weekCsv(db, days) {
  const keys = days.map(x => x.key), q = v => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [['Personne', 'Salaire/jour (MAD)', ...days.map(x => `${x.dow} ${x.key}`), 'Jours', 'Dû (MAD)', 'Payé (MAD)', 'Reste (MAD)'].join(';')];
  for (const p of db.people) {
    const t = sums(db.marks, p.id, keys);
    lines.push([q(p.name), num(p.rate || 0), ...days.map(x => { const m = db.marks[markKey(p.id, x.key)];
      return m ? TXT[m.s] + (m.paid ? ' payé' : '') : ''; }), num(t.jours), num(t.du), num(t.paye), num(t.reste)].join(';'));
  }
  return '﻿' + lines.join('\r\n');
}

// ---------- Historique (écrit par la base, lu par l'application) ----------
// Regroupe les lignes par jour (dans l'ordre reçu) et prépare les libellés.
export function historyGroups(rows, todayKey) {
  const groups = [];
  for (const h of rows) {
    const t = new Date(h.quand), day = keyOf(t);
    if (!groups.length || groups[groups.length - 1].day !== day) groups.push({
      day, items: [],
      label: day === todayKey ? 'Aujourd\'hui' : t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    });
    groups[groups.length - 1].items.push({ ...h,
      heure: t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      quoi: h.objet === 'personne' ? 'Personne'
        : 'Pointage du ' + new Date(h.jour + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) });
  }
  return groups;
}
