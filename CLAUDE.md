# Pointage chantier

Application de présence et de paie journalière (MAD) pour une équipe de chantier, pensée pour le téléphone (PWA).
Utilisateur unique : Abdel. Langue de l'interface, du code (commentaires) et des commits : **français**.

## Architecture
React 19 + Vite, en **JavaScript** (pas de TypeScript), CSS simple (pas de framework de style).
- `src/lib/logique.js` : toute la logique pure (semaines, totaux, conversions base ↔ mémoire, modifications, CSV).
  Fonctions sans effet de bord qui renvoient de nouveaux objets. **Toute règle métier va ici, avec son test** dans `logique.test.js` (Vitest).
- `src/lib/supabase.js` : client Supabase, `load()`, requêtes d'écriture (`q.*`) et `runQueries()`.
- `src/App.jsx` : état (session, données, semaine, jour choisi, vue, fenêtres) et gestionnaires ; écritures « optimistes » : `setDb(...)` puis `run(...)` ; en cas d'erreur, toast + rechargement complet.
- `src/composants/` : affichage (en-tête, vue Pointage, vue Totaux, fenêtres `<dialog>` natives, toast).
- `src/styles.css` : le CSS (couleurs en variables dans `:root`).
- `public/` : copié tel quel : `sw.js` (service worker), `manifest.webmanifest`, `icons/`.
  **Changer `CACHE` (`pointage-vN`) dans `sw.js` quand la liste des fichiers en cache ou la stratégie change.**
- Config Supabase par variables d'environnement au build : `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
  (`.env.local` non versionné en local ; variables du dépôt `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` en CI).
- `.github/workflows/pages.yml` : `npm ci`, `npm test`, `npm run build`, publication de `dist/` sur GitHub Pages (`base: './'`).
- `.github/workflows/verification.yml` : sur chaque pull request vers `main`, `npm test` puis `npm run build` (sans publier).
- Supabase : login e-mail/mot de passe (inscriptions désactivées) et base Postgres.
  - `supabase.sql` : schéma de référence (tables `travailleurs`, `journees`, vue `totaux_travailleurs`, RLS par `user_id`). Toute évolution du schéma s'y reporte, avec un script de migration à part si des données existent déjà.
  - `migration-json-vers-tables.sql` : reprise unique de l'ancienne table JSON `pointage`.
  - `historique.sql` : table `historique` remplie par des triggers (l'application ne fait que la lire, onglet Historique).

## Modèle en mémoire
- `db.people = [{id, name, rate}]`, `db.marks["idTravailleur|AAAA-MM-JJ"] = {s: 'F'|'H'|'A', paid, rate}`.
- Correspondance base : `F/H/A` ↔ `complet/demi/absent` (`TO_DB` / `FROM_DB`).
- Chaque journée garde son propre `rate` : un changement de salaire ne s'applique qu'aux journées **non payées**.
- Une journée absente ne peut pas être payée (contrainte en base aussi).
- Semaine = lundi → dimanche (`mondayOf`).

## Commandes
```bash
npm run dev     # http://localhost:5173 (service worker désactivé en dev)
npm test        # Vitest
npm run build   # dist/
npm run preview # sert dist/ (avec service worker)
```

## Règles
- **Chaque modification passe par sa propre branche et une pull request** (titre et description en français). Pousser la branche pour ouvrir la PR est attendu ; **ne jamais pousser directement sur `main` ni fusionner une PR sans accord explicite d'Abdel** (`main` publie le site).
- Ne pas lire ni versionner `donnees/` (anciennes données personnelles) ni `.env.local`.
- Une tâche à la fois, prise dans `TODO.md` ; la cocher / la déplacer dans la même PR.
- `npm test` et `npm run build` doivent passer avant chaque commit ; vérifier l'interface dans le navigateur (vue mobile).
