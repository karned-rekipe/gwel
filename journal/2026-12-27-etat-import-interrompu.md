# 2026-12-27 — Affichage d'un import interrompu

## Contexte
Une tentative d'import peut avoir modifié des données avant son interruption.

## Changement
L'écran présente les domaines vérifiés, incertains et non commencés lorsqu'ils sont connus. La nouvelle analyse indique que les modifications de la tentative précédente ne sont pas annulées.

## Impact
La page utilise les informations de suivi du service de portabilité sans masquer le cas des anciens rapports incomplets ; aucune compensation automatique n'est annoncée.
