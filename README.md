# Pointage chantier

Application de présence et de paie journalière (en MAD), utilisable sur téléphone et installable (PWA).
Interface en **React** (Vite), hébergée sur **GitHub Pages**, login et données sur **Supabase** (gratuit).

## Ce qu'elle fait
- Une semaine à la fois. Pour chaque personne et chaque jour : **Journée**, **½ journée** ou **Absent**.
- Salaire journalier par personne. Une demi-journée compte pour la moitié.
- Chaque journée peut être marquée **payée**, ou toute la semaine d'un coup depuis la fiche de la personne.
- Totaux par personne : dû, payé, reste à payer (semaine et toutes semaines).
- Export CSV de la semaine, sauvegarde et import de toutes les données en fichier.
- Onglet **Historique** : toutes les actions (personnes, pointages, paiements), avec la date et l'heure, filtrables par personne.
- Si vous changez un salaire, les journées non payées suivent le nouveau salaire ; les journées payées gardent l'ancien.

## Mise en place (une seule fois)

### 1. Supabase
1. Créez un compte et un projet sur https://supabase.com (offre gratuite).
2. **SQL Editor** : collez le contenu de `supabase.sql`, puis **Run**.
   Cela crée deux tables reliées : `travailleurs` (nom, salaire journalier) et `journees` (travailleur, date, statut complet / demi / absent, payé, salaire du jour), plus une vue `totaux_travailleurs` (jours, dû, payé). Chaque utilisateur ne voit que ses lignes.
   Si vous aviez des données dans l'ancienne table `pointage` (JSON), lancez ensuite `migration-json-vers-tables.sql`.
   Puis collez `historique.sql` et **Run** : la base note elle-même chaque ajout, modification ou suppression d'une personne ou d'un pointage (table `historique`, en lecture seule pour l'application).
3. **Authentication > Users > Add user** : créez votre compte (e-mail + mot de passe), en cochant « Auto confirm ».
4. **Authentication > Sign In / Providers** : désactivez « Allow new users to sign up », pour que personne d'autre ne puisse créer de compte.
5. **Project Settings > API** : copiez « Project URL » et la clé « anon public ».

### 2. Configuration (hors du dépôt)
L'URL et la clé ne sont pas dans le code. Dans le dépôt GitHub : **Settings > Secrets and variables > Actions > Variables**, créez :
- `SUPABASE_URL` : la « Project URL » ;
- `SUPABASE_PUBLISHABLE_KEY` : la clé « publishable » (`sb_publishable_…`).

À chaque envoi sur `main`, `.github/workflows/pages.yml` lance les tests, construit l'application avec ces valeurs puis publie le site.
Cette clé reste visible dans la page publiée (c'est normal pour une clé « publishable ») : ce sont les règles de la base (`supabase.sql`) qui protègent vos données.

Pour essayer sur votre ordinateur (Node.js 24) : copiez `.env.example` en `.env.local` et remplissez-le (ce fichier est ignoré par git), puis :

```bash
npm install
npm run dev    # http://localhost:5173
npm test       # tests de la logique (Vitest)
```

### 3. GitHub Pages
Dans le dépôt : **Settings > Pages**, source « GitHub Actions ».
L'application sera à l'adresse `https://abdel-ben.github.io/pointage/`.
(Avec un compte GitHub gratuit, Pages exige un dépôt public.)

## Reprendre les anciennes données
Si vous aviez utilisé la version avec serveur, votre fichier `donnees/pointage.json` peut être importé : menu **⋯ > Importer des données (fichier)**.
