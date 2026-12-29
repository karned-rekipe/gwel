# 2026-12-29 — Source externe vérifiée

## Contexte
Une archive produite ailleurs doit être vérifiée avec une clé que l'administrateur obtient indépendamment du fichier.

## Changement
L'interface affiche la clé publique de cette installation, permet de renseigner la clé d'une source externe et demande de comparer l'empreinte avant confirmation.

## Impact
L'analyse et la confirmation côté serveur restent obligatoires ; les anciens exports restent utilisables. Aucune clé privée n'est affichée ou transmise.
