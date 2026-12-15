// Supabase : login et données en ligne.
// Tables : travailleurs (id, nom, salaire_journalier) et journees (travailleur_id, jour, statut, paye, salaire_journalier).
// L'URL et la clé publishable viennent des variables d'environnement au moment du build
// (.env.local en local, variables du dépôt GitHub en ligne).
import { createClient } from '@supabase/supabase-js';
import { fromRows, markRow, markKey } from './logique.js';

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const sb = url && key ? createClient(url, key) : null;

export async function load() {
  const [t, j] = await Promise.all([
    sb.from('travailleurs').select('id, nom, salaire_journalier').order('cree_le'),
    sb.from('journees').select('travailleur_id, jour, statut, paye, salaire_journalier'),
  ]);
  if (t.error || j.error) throw (t.error || j.error);
  return fromRows(t.data, j.data);
}

// Requêtes d'écriture (à passer à run(), qui les exécute dans l'ordre).
export const q = {
  saveMark(db, pid, day) {
    const m = db.marks[markKey(pid, day)];
    return m
      ? sb.from('journees').upsert(markRow(pid, day, m), { onConflict: 'travailleur_id,jour' })
      : sb.from('journees').delete().eq('travailleur_id', pid).eq('jour', day);
  },
  insertPerson: p => sb.from('travailleurs').upsert({ id: p.id, nom: p.name, salaire_journalier: p.rate || 0 }),
  updatePerson: p => sb.from('travailleurs').update({ nom: p.name, salaire_journalier: p.rate || 0 }).eq('id', p.id),
  deletePerson: pid => sb.from('travailleurs').delete().eq('id', pid), // les journées suivent (on delete cascade)
  // Les journées non payées suivent le nouveau salaire ; les journées payées gardent l'ancien.
  rateUnpaid: (pid, rate) => sb.from('journees').update({ salaire_journalier: rate }).eq('travailleur_id', pid).eq('paye', false),
  payDays: (pid, keys) => sb.from('journees').update({ paye: true }).eq('travailleur_id', pid).in('jour', keys).neq('statut', 'absent'),
  deleteAll: userId => sb.from('travailleurs').delete().eq('user_id', userId),
  insertPeople: rows => sb.from('travailleurs').insert(rows),
  insertMarks: rows => sb.from('journees').insert(rows),
};

// Exécute des écritures dans l'ordre ; renvoie 'ok', 'auth' (session expirée) ou 'error'.
export async function runQueries(queries) {
  try {
    for (const query of queries) {
      const { error } = await query;
      if (error) throw error;
    }
    return 'ok';
  } catch (err) {
    if (err && (err.code === 'PGRST301' || /JWT/i.test(err.message || ''))) return 'auth';
    return 'error';
  }
}

// Historique : une page de lignes, les plus récentes d'abord, éventuellement pour une seule personne.
export const H_PAGE = 50;
export async function loadHistory(offset, travailleurId) {
  let query = sb.from('historique').select('id, quand, objet, action, travailleur_nom, jour, detail')
    .order('quand', { ascending: false }).order('id', { ascending: false })
    .range(offset, offset + H_PAGE - 1);
  if (travailleurId) query = query.eq('travailleur_id', travailleurId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
