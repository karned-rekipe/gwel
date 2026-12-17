# 2026-12-17 — Onboarding et readiness tenant

## Contexte

Un nouveau foyer devait disposer d'un parcours court, reprenable et fondé sur les preuves détenues par les services métier.

## Changement

Gwel affiche la readiness du foyer par priorité, propose une reprise avec l'assistant et conserve la session existante. Les valeurs de langue, fuseau et unités sont aussi modifiables dans la configuration des repas.

## Impact

Le frontend consomme le contrat read-only du Chat Agent. Aucune donnée métier n'est dupliquée dans Gwel et toute mutation continue de passer par une proposition explicite du chat.
