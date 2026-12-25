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
  -v ./keycloak-theme/dev/rekipe-theme-preview-realm.json:/opt/keycloak/data/import/rekipe-theme-preview-realm.json:ro \
  rekipe-keycloak-theme:dev start-dev --import-realm
```

Le formulaire français est disponible via :

```text
http://127.0.0.1:8180/realms/rekipe-theme-preview/protocol/openid-connect/auth?client_id=rekipe-theme-preview&redirect_uri=http%3A%2F%2F127.0.0.1%3A4173%2Fcallback&response_type=code&scope=openid
```

Le realm de prévisualisation est importé sans compte utilisateur. Aucun
compte administrateur n'est nécessaire pour afficher ses formulaires.

## Tester le rendu

Le formulaire utilise toute la fenêtre. Sous 60 rem, l'en-tête passe au-dessus
du formulaire. Les champs conservent leurs attributs natifs, y compris la
possibilité de saisir un identifiant lorsque Keycloak l'autorise.

Quand les langues disponibles sont le français et l'anglais, le script local
`js/languages.js` remplace le sélecteur par deux liens accessibles. Il reprend
les URL de Keycloak pour rester sur la même étape. Si le script est indisponible
ou les langues diffèrent, le sélecteur natif est conservé.

Avec le conteneur de prévisualisation actif sur le port 8180 et Chrome installé,
lancer dans un autre terminal depuis la racine du dépôt

```bash
npm ci
npm run test:keycloak
```

Le test Playwright contrôle le vrai formulaire de 320 à 1512 px de large,
les zones de saisie, le bouton d'affichage du mot de passe, le changement de
langue et la récupération du compte. Il ne demande aucun identifiant. Le
workflow de construction du thème l'exécute aussi sur l'image de la PR.

## Écrans couverts

L'héritage sans copie de template applique la même identité aux écrans de
connexion, erreur, expiration, mot de passe oublié, vérification d'e-mail,
actions obligatoires, mise à jour du mot de passe, OTP, passkeys/WebAuthn,
information et déconnexion. Les messages Rekipe surchargés existent en français
et en anglais ; les autres libellés restent fournis par Keycloak.

## Publier puis activer

Le workflow `Keycloak theme image` construit l'image sur les PR touchant le thème et
publie `ghcr.io/karned-rekipe/keycloak-rekipe-theme` lors d'un tag de release.
Préparer l'activation dans une PR GitOps distincte.

1. Relever le thème actuel du realm Rekipe et vérifier que le cluster peut
   télécharger l'image publiée. Épingler son digest dans l'Application
   Keycloak et vérifier le rendu Helm.
2. Vérifier que le réconciliateur de la plateforme gère `loginTheme` et
   déclarer `"loginTheme": "rekipe"` dans le manifeste du realm Rekipe.
3. Après validation sur Kael et autorisation de promotion, attendre que toutes
   les répliques exécutent l'image contenant le thème avant de le sélectionner
   sur le realm existant. L'import au démarrage ignore les realms existants.
4. Examiner le plan du réconciliateur en mode `--check`, puis contrôler après
   application la connexion, la récupération du compte et le retour dans Gwel.

## Retour arrière

Rétablir explicitement la valeur précédente de `loginTheme` ou choisir
`keycloak.v2`, puis réconcilier le realm. Supprimer simplement le champ laisse
la valeur active en place. Vérifier la connexion avant de retirer l'image
personnalisée.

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
