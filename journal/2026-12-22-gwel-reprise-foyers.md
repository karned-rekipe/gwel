# 2026-12-22 — Reprise du chargement des foyers

## Contexte

Sur Kael, une coupure du premier GET des foyers après la connexion bloquait le
montage de Gwel avec le seul texte « Network Error ». Le foyer de développement
était aussi transmis avant la sélection, alors qu'il différait du foyer autorisé.
Les deux variantes du GET ont répondu 200 sur Kael en accès direct.

## Changement

Le contexte authentifié démarre sans foyer. Si le GET de découverte échoue sans
réponse à cause du réseau ou d'un délai dépassé, Gwel le retente une fois avec
Fetch via le même client authentifié. Aucun refus HTTP ni écriture n'est rejoué.
Un écran de démarrage indique l'étape en cours. Si l'échec persiste, le bouton
Réessayer recharge les foyers sans rejouer le callback OIDC ni recharger Gwel.
Un refus 401 ou 403 propose de se reconnecter.

## Impact

Le changement concerne `gwel`. Le serveur reste seul responsable des droits.
La perte de la requête est reproduite en test, sa cause sur le VPN reste à confirmer.
