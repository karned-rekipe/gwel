# 2026-12-22 — Thème Keycloak Rekipe

## Contexte

Les écrans Keycloak utilisaient l'identité visuelle par défaut et rompaient la
continuité avec Gwel. La palette cobalt et citron, les polices et l'icône
Karned existaient déjà dans le frontend sans contrat portable explicite.

## Changement

Les tokens de marque sont désormais exposés dans `public/brand/tokens.css` et
consommés par Gwel. Un thème natif héritant de `keycloak.v2`, sans copie de
template FreeMarker, reprend ces assets dans une image Keycloak 26.5.1 épinglée
par digest. Le repo fournit la prévisualisation locale, les messages français
et anglais, les contrôles automatisés et le workflow de publication de l'image.
Après validation visuelle, les messages d'échec ne distinguent plus un compte
verrouillé ou désactivé. La prévisualisation peut démarrer sans administrateur.
Le guide documente la réconciliation du realm existant et le retour explicite
à son thème précédent.

## Impact

Le repo `gwel` devient la source canonique des assets visuels utilisés par le
frontend et le thème. L'activation GitOps reste volontairement séparée : elle
nécessitera l'image publiée, son digest et la validation préalable sur Kael.
