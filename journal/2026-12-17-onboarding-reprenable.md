# 2026-12-17 — Reprise explicite de l’onboarding

## Contexte

La page d’onboarding affichait la readiness réelle, mais ouvrait la dernière
conversation mémorisée dans le navigateur. Un autre appareil ne pouvait donc
pas retrouver de manière déterministe le parcours, et l’annulation n’était pas
distinguée du simple report.

## Changement

Gwel consomme désormais la session d’onboarding structurée du Chat Agent. La
page affiche son état, reprend le même fil sur tout appareil, restaure une
proposition en attente, permet de reporter sans annuler et offre une annulation
explicite sans mutation métier. Les états bloqué, en cours d’application,
terminé et annulé possèdent des actions distinctes et accessibles.

## Impact

Le frontend ajoute les contrats TypeScript et appels REST associés, sans
modifier les API métier. La conversation d’onboarding devient la session active
du chat pour le tenant sélectionné ; aucune donnée métier ni aucun token n’est
stocké dans la progression frontend.
