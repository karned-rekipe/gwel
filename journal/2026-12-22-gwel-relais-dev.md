# 2026-12-22 — Isoler le relais de connexion de Kael

## Contexte

Un build effectué sur Kael avec la configuration locale incorporait le chemin
du relais de jetons, qui existe uniquement sur le serveur de développement.

## Changement

Gwel ignore cette configuration en production et n'accepte que le chemin
local prévu en développement. Vite limite le relais au POST exact et ne charge
le fichier de confiance local qu'au démarrage du serveur de développement.

## Impact

Le parcours OIDC des builds utilise directement l'adresse publique du realm.
Les domaines métier et l'activation du thème partagé sont inchangés.
