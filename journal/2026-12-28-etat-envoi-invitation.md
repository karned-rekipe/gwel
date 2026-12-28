# 2026-12-28 — Envoi incertain d'une invitation

## Contexte
Une réponse d'envoi perdue ne permet pas de savoir si Keycloak a transmis la
notification. Réessayer automatiquement pourrait envoyer deux messages.

## Changement
La page des comptes actualise les invitations après une erreur de service ou
de réseau, affiche les envois incertains et demande une confirmation avant une
relance qui pourrait créer une notification supplémentaire.

## Impact
L'administrateur peut vérifier l'invitation persistée et décider de la relancer.
