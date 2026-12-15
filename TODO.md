# À faire

Priorités : **P1** risque de perte ou d'erreur de données · **P2** confort / qualité · **P3** idées.

## P1 — Fiabilité des données
- [ ] **Import non atomique** : l'import supprime tous les travailleurs puis réinsère ; si l'insertion échoue (réseau), tout est perdu. Passer par une fonction SQL (RPC) transactionnelle, ou faire une sauvegarde automatique avant.
- [ ] **Écritures concurrentes** : deux touches rapides envoient deux requêtes en parallèle qui peuvent arriver dans le désordre (la base garde alors le mauvais état). Sérialiser les écritures (file d'attente).
- [ ] **Hors ligne** : une écriture échouée recharge depuis la base et la saisie est perdue. Décider : file d'attente locale rejouée au retour du réseau, ou au minimum un message clair.

## P2 — Qualité
- [ ] Commentaire périmé dans `index.html` (« Une seule ligne par utilisateur dans la table pointage »).
- [ ] La vue `totaux_travailleurs` existe mais n'est pas utilisée : l'utiliser ou la supprimer du schéma.
- [ ] Séparer la logique pure (semaines, calcul des totaux, conversion base ↔ mémoire) pour pouvoir la tester.
- [ ] Session expirée : vérifier le comportement (retour au login sans perte de saisie).

## P3 — Idées
- [ ] (à compléter avec Abdel : besoins du chantier)

## Fait
