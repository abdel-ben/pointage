import { describe, it, expect } from 'vitest';
import { keyOf, mondayOf, weekDays, sums, grandTotal, fromRows, markRow, chooseStatus, togglePaid,
         removePerson, updatePerson, payDays, importRows, weekCsv, historyGroups } from './logique.js';

const ali = { id: 'a', name: 'Ali', rate: 200 };
const said = { id: 's', name: 'Saïd', rate: 150 };
const base = () => ({
  people: [ali, said],
  marks: {
    'a|2026-12-14': { s: 'F', paid: true, rate: 200 },
    'a|2026-12-15': { s: 'H', paid: false, rate: 200 },
    'a|2026-12-16': { s: 'A', paid: false, rate: 200 },
    'a|2026-12-07': { s: 'F', paid: false, rate: 180 }, // semaine précédente, ancien salaire
    's|2026-12-14': { s: 'F', paid: false, rate: 150 },
  },
});
const semaine = weekDays(new Date(2026, 11, 14)).map(x => x.key);

describe('semaines', () => {
  it('le lundi de la semaine, dimanche compris', () => {
    expect(keyOf(mondayOf(new Date(2026, 11, 20)))).toBe('2026-12-14'); // dimanche
    expect(keyOf(mondayOf(new Date(2026, 11, 14)))).toBe('2026-12-14'); // lundi
    expect(keyOf(mondayOf(new Date(2027, 0, 1)))).toBe('2026-12-28');   // à cheval sur l'année
  });
  it('7 jours de lundi à dimanche', () => {
    expect(semaine).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });
});

describe('totaux', () => {
  it('semaine : journée + demi-journée, absence à 0', () => {
    expect(sums(base().marks, 'a', semaine)).toEqual({ jours: 1.5, du: 300, paye: 200, reste: 100 });
  });
  it('toutes les semaines, chaque journée à son propre salaire', () => {
    expect(sums(base().marks, 'a', null)).toEqual({ jours: 2.5, du: 480, paye: 200, reste: 280 });
  });
  it('total équipe', () => {
    expect(grandTotal(base())).toEqual({ jours: 3.5, du: 630, paye: 200, reste: 430 });
  });
});

describe('conversion base ↔ mémoire', () => {
  it('lignes Supabase → mémoire', () => {
    const db = fromRows([{ id: 'a', nom: 'Ali', salaire_journalier: '200.00' }],
      [{ travailleur_id: 'a', jour: '2026-12-14', statut: 'demi', paye: true, salaire_journalier: '200.00' }]);
    expect(db).toEqual({ people: [{ id: 'a', name: 'Ali', rate: 200 }], marks: { 'a|2026-12-14': { s: 'H', paid: true, rate: 200 } } });
  });
  it('journée → ligne Supabase', () => {
    expect(markRow('a', '2026-12-14', { s: 'F', paid: false, rate: 200 }, new Date('2026-12-15T10:00:00Z')))
      .toEqual({ travailleur_id: 'a', jour: '2026-12-14', statut: 'complet', paye: false, salaire_journalier: 200, modifie_le: '2026-12-15T10:00:00.000Z' });
  });
});

describe('modifications', () => {
  it('nouveau statut : prend le salaire actuel, non payé', () => {
    expect(chooseStatus(base(), said, '2026-12-15', 'H').marks['s|2026-12-15']).toEqual({ s: 'H', paid: false, rate: 150 });
  });
  it('retoucher le même statut efface la journée', () => {
    expect(chooseStatus(base(), ali, '2026-12-15', 'H').marks['a|2026-12-15']).toBeUndefined();
  });
  it('passer à absent retire le paiement, garder le salaire de la journée', () => {
    expect(chooseStatus(base(), ali, '2026-12-14', 'A').marks['a|2026-12-14']).toEqual({ s: 'A', paid: false, rate: 200 });
    expect(chooseStatus(base(), ali, '2026-12-14', 'H').marks['a|2026-12-14']).toEqual({ s: 'H', paid: true, rate: 200 });
  });
  it('ne modifie pas l\'objet d\'origine', () => {
    const db = base(); chooseStatus(db, ali, '2026-12-14', 'A');
    expect(db.marks['a|2026-12-14'].s).toBe('F');
  });
  it('payé : bascule, impossible pour une absence ou un jour vide', () => {
    expect(togglePaid(base(), 'a', '2026-12-15').marks['a|2026-12-15'].paid).toBe(true);
    expect(togglePaid(base(), 'a', '2026-12-14').marks['a|2026-12-14'].paid).toBe(false);
    expect(togglePaid(base(), 'a', '2026-12-16')).toBeNull();
    expect(togglePaid(base(), 'a', '2026-12-17')).toBeNull();
  });
  it('changer le salaire : seules les journées non payées suivent', () => {
    const db = updatePerson(base(), 'a', 'Ali B.', 250);
    expect(db.people[0]).toEqual({ id: 'a', name: 'Ali B.', rate: 250 });
    expect(db.marks['a|2026-12-14'].rate).toBe(200); // payée
    expect(db.marks['a|2026-12-15'].rate).toBe(250);
    expect(db.marks['a|2026-12-07'].rate).toBe(250);
    expect(db.marks['s|2026-12-14'].rate).toBe(150); // autre personne
  });
  it('nom vide : on garde l\'ancien', () => {
    expect(updatePerson(base(), 'a', '', 200).people[0].name).toBe('Ali');
  });
  it('payer la semaine : journées travaillées seulement', () => {
    const db = payDays(base(), 'a', semaine);
    expect(db.marks['a|2026-12-15'].paid).toBe(true);
    expect(db.marks['a|2026-12-16'].paid).toBe(false);
    expect(db.marks['a|2026-12-07'].paid).toBe(false);
  });
  it('supprimer une personne et ses journées', () => {
    const db = removePerson(base(), 'a');
    expect(db.people).toEqual([said]);
    expect(Object.keys(db.marks)).toEqual(['s|2026-12-14']);
  });
});

describe('import / export', () => {
  it('import : nouveaux identifiants, journées reliées, lignes invalides ignorées', () => {
    let n = 0;
    const r = importRows({ people: [{ id: 'old1', name: 'Ali', rate: '200' }],
      marks: { 'old1|2026-12-14': { s: 'A', paid: true, rate: 200 }, 'inconnu|2026-12-14': { s: 'F' }, 'old1|2026-12-15': { s: 'X' } } },
      () => 'id' + ++n);
    expect(r.people).toEqual([{ id: 'id1', nom: 'Ali', salaire_journalier: 200 }]);
    expect(r.marks).toEqual([{ travailleur_id: 'id1', jour: '2026-12-14', statut: 'absent', paye: false, salaire_journalier: 200 }]);
  });
  it('import : fichier mal formé', () => {
    expect(() => importRows({ foo: 1 }, () => 'x')).toThrow();
    expect(() => importRows(null, () => 'x')).toThrow();
  });
  it('CSV de la semaine', () => {
    const csv = weekCsv(base(), weekDays(new Date(2026, 11, 14)));
    const lines = csv.slice(1).split('\r\n');
    expect(csv[0]).toBe('﻿');
    expect(lines).toHaveLength(3);
    expect(lines[1].split(';').slice(0, 5)).toEqual(['"Ali"', '200', 'C payé', '½', 'A']);
    expect(lines[1].split(';').slice(-4)).toEqual(['1,5', '300', '200', '100']);
  });
});

describe('historique', () => {
  it('regroupe par jour, "Aujourd\'hui", libellés pointage / personne', () => {
    const rows = [
      { id: 3, quand: new Date(2026, 11, 15, 9, 5).toISOString(), objet: 'pointage', action: 'ajout', jour: '2026-12-14', detail: 'Journée' },
      { id: 2, quand: new Date(2026, 11, 15, 8, 0).toISOString(), objet: 'personne', action: 'ajout', jour: null, detail: 'Ajout' },
      { id: 1, quand: new Date(2026, 11, 13, 18, 30).toISOString(), objet: 'pointage', action: 'suppression', jour: '2026-12-13', detail: 'Effacé' },
    ];
    const g = historyGroups(rows, '2026-12-15');
    expect(g.map(x => [x.day, x.items.map(i => i.id)])).toEqual([['2026-12-15', [3, 2]], ['2026-12-13', [1]]]);
    expect(g[0].label).toBe('Aujourd\'hui');
    expect(g[1].label).toBe('dimanche 13 décembre 2026');
    expect(g[0].items[0]).toMatchObject({ heure: '09:05', quoi: 'Pointage du lun. 14 déc.' });
    expect(g[0].items[1].quoi).toBe('Personne');
  });
});
