# 2026-12-22 — Échange PKCE local derrière le VPN

## Contexte

Le navigateur VPN accédait au formulaire Keycloak mais échouait avec une erreur
réseau lors de l'échange du code d'autorisation, car le `fetch` navigateur
rencontrait la CA privée de l'environnement Kael.

## Changement

Le serveur Vite peut désormais relayer uniquement l'endpoint de jeton Keycloak
sur une route same-origin optionnelle. L'autorisation, l'issuer, le `state`, le
verifier PKCE et les contrôles de redirection restent liés à l'URL publique
Keycloak. La vérification TLS du proxy n'est désactivée que par la configuration
locale ignorée par Git.

## Impact

Le correctif concerne uniquement le développement exposé sur Kael. Les builds
partagés continuent d'échanger leurs jetons directement avec l'URL HTTPS
Keycloak lorsqu'aucun endpoint local n'est configuré.
