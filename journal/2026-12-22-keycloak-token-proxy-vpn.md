# 2026-12-22 — Échange PKCE local derrière le VPN

## Contexte

Le navigateur VPN accédait au formulaire Keycloak mais échouait avec une erreur
réseau lors de l'échange du code d'autorisation, car le `fetch` navigateur
rencontrait la CA privée de l'environnement Kael.

## Changement

Le serveur Vite peut désormais relayer uniquement l'endpoint de jeton Keycloak
sur une route same-origin optionnelle. L'autorisation, l'issuer, le `state`, le
verifier PKCE et les contrôles de redirection restent liés à l'URL publique
Keycloak. Le proxy conserve la vérification TLS et charge la CA privée de Kael
depuis `KEYCLOAK_TOKEN_PROXY_CA_FILE`, variable serveur locale non exposée au
navigateur.

## Impact

Le correctif concerne uniquement le développement exposé sur Kael. Les builds
partagés continuent d'échanger leurs jetons directement avec l'URL HTTPS
Keycloak lorsqu'aucun endpoint local n'est configuré.
