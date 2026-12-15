# Pointage chantier

Application de présence et de paie journalière (en MAD), utilisable sur téléphone et installable (PWA).
Interface hébergée sur **GitHub Pages**, login et données sur **Supabase** (gratuit).

## Ce qu'elle fait
- Une semaine à la fois. Pour chaque personne et chaque jour : **Journée**, **½ journée** ou **Absent**.
- Salaire journalier par personne. Une demi-journée compte pour la moitié.
- Chaque journée peut être marquée **payée**, ou toute la semaine d'un coup depuis la fiche de la personne.
- Totaux par personne : dû, payé, reste à payer (semaine et toutes semaines).
- Export CSV de la semaine, sauvegarde et import de toutes les données en fichier.
- Si vous changez un salaire, les journées non payées suivent le nouveau salaire ; les journées payées gardent l'ancien.

## Mise en place (une seule fois)

### 1. Supabase
1. Créez un compte et un projet sur https://supabase.com (offre gratuite).
2. **SQL Editor** : collez le contenu de `supabase.sql`, puis **Run**.
3. **Authentication > Users > Add user** : créez votre compte (e-mail + mot de passe), en cochant « Auto confirm ».
4. **Authentication > Sign In / Providers** : désactivez « Allow new users to sign up », pour que personne d'autre ne puisse créer de compte.
5. **Project Settings > API** : copiez « Project URL » et la clé « anon public ».

### 2. Configuration
Ouvrez `docs/config.js` et collez l'URL et la clé « anon ». Cette clé peut être publique : ce sont les règles de la base (`supabase.sql`) qui protègent vos données.

### 3. GitHub Pages
Dans le dépôt : **Settings > Pages**, source « Deploy from a branch », branche `main`, dossier `/docs`.
L'application sera à l'adresse `https://abdel-ben.github.io/pointage/`.
(Avec un compte GitHub gratuit, Pages exige un dépôt public.)

## Reprendre les anciennes données
Si vous aviez utilisé la version avec serveur, votre fichier `donnees/pointage.json` peut être importé : menu **⋯ > Importer des données (fichier)**.
