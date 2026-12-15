# Pointage chantier

Application de présence et de paie journalière, protégée par login et mot de passe, pour un seul utilisateur.

## Ce qu'elle fait
- Tableau d'une semaine (lundi → dimanche) : une ligne par personne, une colonne par jour.
- Chaque case : **C** journée complète, **½** demi-journée, **A** absent.
- Salaire journalier par personne. Une demi-journée compte pour la moitié.
- Chaque journée peut être marquée **payée** ou non (bouton « Payé / non payé », ou « Marquer la semaine payée » dans la fiche de la personne).
- Totaux par personne pour la semaine affichée (jours, dû, payé, reste) et total général sur toutes les semaines.
- Export CSV de la semaine (s'ouvre dans Excel).
- Si vous changez un salaire, les journées non payées suivent le nouveau salaire. Les journées déjà payées gardent l'ancien.

## Lancer l'application sur votre ordinateur
1. Installez Node.js (version 18 ou plus) depuis https://nodejs.org
2. Ouvrez un terminal dans ce dossier.
3. Créez votre compte (une seule fois) :
   ```
   node server.js init
   ```
4. Démarrez :
   ```
   node server.js
   ```
5. Ouvrez http://localhost:3000 dans le navigateur.

Depuis votre téléphone, sur le même wifi : ouvrez `http://ADRESSE-IP-DE-L-ORDINATEUR:3000`.

## Accès depuis n'importe où (chantier, 4G)
Il faut installer l'application chez un hébergeur (un petit serveur VPS ou un service comme Render ou Railway).
- Donnez le login et le mot de passe par les variables `APP_LOGIN` et `APP_PASSWORD` (pas besoin de `init`).
- Mettez `HTTPS=1` quand le site est servi en https.
- `DATA_DIR` choisit le dossier où sont gardées les données (il doit être conservé entre les redémarrages).
- `PORT` choisit le port (3000 par défaut).

## Données
Tout est dans le dossier `donnees/` :
- `pointage.json` : personnes, journées, paiements. **Copiez ce fichier régulièrement pour avoir une sauvegarde.**
- `compte.json` : votre login et votre mot de passe chiffré. Pour changer de mot de passe, relancez `node server.js init`.
