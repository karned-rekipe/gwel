# 2026-12-27 — Comptes à rapprocher avant import

## Contexte
La simulation peut identifier des comptes dont l'identifiant diffère entre le
fichier et le foyer cible. Leur rapprochement n'est pas encore implémenté.

## Changement
L'analyse explique cette situation et désactive la confirmation tant qu'un
rapprochement est nécessaire. Le code d'erreur correspondant est traduit.

## Impact
L'interface ne lance pas un import qu'elle ne peut pas encore appliquer ; la
validation serveur demeure l'autorité. Aucune API ni donnée métier ne change.
