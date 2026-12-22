# Thème Keycloak Rekipe

Ce dossier fournit un thème de connexion **natif Keycloak**. Il hérite de
`keycloak.v2` et ne remplace aucun template FreeMarker : les formulaires,
champs `autocomplete`, protections OIDC, PKCE, CSRF, OTP et WebAuthn restent
ceux de Keycloak 26.5.1.

Les tokens, l'icône et les polices proviennent de `public/brand/`, source
canonique partagée avec Gwel. L'image n'effectue aucune requête vers un CDN ou
un service tiers.

## Construire et vérifier localement

Depuis la racine du repo :

```bash
docker build -f keycloak-theme/Dockerfile -t rekipe-keycloak-theme:dev .
docker run --rm --name rekipe-keycloak-theme-preview \
  -p 127.0.0.1:8180:8080 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=admin \
  -e KC_BOOTSTRAP_ADMIN_PASSWORD=preview-only \
  -v ./keycloak-theme/dev/rekipe-theme-preview-realm.json:/opt/keycloak/data/import/rekipe-theme-preview-realm.json:ro \
  rekipe-keycloak-theme:dev start-dev --import-realm
```

Le formulaire français est disponible via :

```text
http://127.0.0.1:8180/realms/rekipe-theme-preview/protocol/openid-connect/auth?client_id=rekipe-theme-preview&redirect_uri=http%3A%2F%2F127.0.0.1%3A4173%2Fcallback&response_type=code&scope=openid
```

Le mot de passe d'administration ci-dessus est une valeur éphémère réservée à
la prévisualisation locale. Il ne doit jamais être réutilisé sur un
environnement partagé.

## Écrans couverts

L'héritage sans copie de template applique la même identité aux écrans de
connexion, erreur, expiration, mot de passe oublié, vérification d'e-mail,
actions obligatoires, mise à jour du mot de passe, OTP, passkeys/WebAuthn,
information et déconnexion. Les messages Rekipe surchargés existent en français
et en anglais ; les autres libellés restent fournis par Keycloak.

## Publier puis activer

Le workflow `Keycloak theme image` construit l'image sur chaque pull request et
publie `ghcr.io/karned-rekipe/keycloak-rekipe-theme` lors d'un tag de release.
L'activation GitOps doit ensuite, dans une PR distincte :

1. épingler l'image publiée par digest dans l'Application Keycloak ;
2. déclarer `loginTheme: "rekipe"` dans le realm Rekipe ;
3. rendre et relire le manifeste ;
4. faire valider les parcours sur Kael avant fusion ou promotion.

Ne jamais sélectionner le thème avant que l'image qui le contient soit
référencée : Keycloak retomberait sur son thème par défaut.

## Retour arrière

Le retour contrôlé consiste à retirer `loginTheme: "rekipe"` du realm, ou à le
remplacer par `keycloak.v2`, puis à réconcilier la configuration. Le retour à
l'image Keycloak officielle peut être traité séparément ; aucune donnée
utilisateur ni politique d'authentification n'est portée par le thème.

## Mise à niveau et diagnostic

- reconstruire l'image sur le nouveau digest Keycloak ;
- vérifier la compatibilité du parent `keycloak.v2` et des sélecteurs CSS ;
- rejouer les tests, le build Docker et les parcours listés dans l'issue ;
- rechercher les erreurs de thème dans les logs Keycloak et confirmer que les
  ressources `/resources/.../rekipe/` répondent sans erreur ;
- contrôler dans les DevTools qu'aucune ressource externe, erreur CSP ou donnée
  sensible n'est présente.

Si une page est cassée après mise à niveau, réactiver `keycloak.v2` avant de
modifier les templates : l'absence de copie FreeMarker est volontaire et
réduit le risque de divergence avec les correctifs de sécurité Keycloak.
