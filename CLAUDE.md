# Pointage chantier

Application de présence et de paie journalière (MAD) pour une équipe de chantier, pensée pour le téléphone (PWA).
Utilisateur unique : Abdel. Langue de l'interface, du code (commentaires) et des commits : **français**.

## Architecture
- `docs/` est le site publié tel quel sur GitHub Pages, **sans étape de build** :
  - `index.html` : toute l'application (HTML + CSS + JS inline, pas de framework, pas de dépendance npm) ;
  - `sw.js` : service worker (coquille en cache, données toujours depuis le réseau). **Changer `CACHE` (`pointage-vN`) à chaque modification des fichiers mis en cache**, sinon les téléphones gardent l'ancienne version ;
  - `manifest.webmanifest`, `icons/` : installation PWA ;
  - `config.js` : URL et clé publishable Supabase. **Non versionné** (créé par `.github/workflows/pages.yml` à partir des variables du dépôt ; en local, copie de `config.example.js`).
- Supabase : login e-mail/mot de passe (inscriptions désactivées) et base Postgres.
  - `supabase.sql` : schéma de référence (tables `travailleurs`, `journees`, vue `totaux_travailleurs`, RLS par `user_id`). Toute évolution du schéma s'y reporte, avec un script de migration à part si des données existent déjà.
  - `migration-json-vers-tables.sql` : reprise unique de l'ancienne table JSON `pointage`.
- Supabase JS est chargé depuis jsDelivr en version fixe (`@supabase/supabase-js@2.120.0`).

## Modèle en mémoire (index.html)
- `db.people = [{id, name, rate}]`, `db.marks["idTravailleur|AAAA-MM-JJ"] = {s: 'F'|'H'|'A', paid, rate}`.
- Correspondance base : `F/H/A` ↔ `complet/demi/absent` (`TO_DB` / `FROM_DB`).
- Chaque journée garde son propre `rate` : un changement de salaire ne s'applique qu'aux journées **non payées**.
- Une journée absente ne peut pas être payée (contrainte en base aussi).
- Écritures « optimistes » : on modifie `db`, on `render()`, puis `run(...)` écrit en base ; en cas d'erreur, toast + rechargement complet.
- Semaine = lundi → dimanche (`mondayOf`).

## Travailler en local
```bash
python3 -m http.server 8000 -d docs
```
puis ouvrir http://localhost:8000 (un `docs/config.js` local doit exister). Le service worker peut servir une ancienne version : recharger sans cache ou le désinscrire dans les outils du navigateur.
Il n'y a pas encore de tests automatiques : vérifier chaque changement dans le navigateur (vue mobile).

## Règles
- **Ne jamais pousser sur GitHub sans accord explicite d'Abdel** (un push sur `main` publie le site).
- Ne pas lire ni versionner `donnees/` (anciennes données personnelles, ignoré par git) ni `docs/config.js`.
- Une tâche à la fois, prise dans `TODO.md` ; la cocher / la déplacer quand elle est faite, commit local en français.
- Garder l'application simple : un seul fichier tant que c'est lisible, pas de build.
