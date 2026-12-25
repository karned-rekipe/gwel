# 2026-12-25 — Connexion Rekipe sur écran partagé

## Contexte

À 908 px de large, la grille héritée de PatternFly limitait le conteneur à
500 px pour deux colonnes exigeant au moins 656 px. En plein écran, les marges
internes décalaient la marque. La zone de saisie mesurait 36 px dans un
contrôle de 48 px.

## Changement

Le thème reprend la grille sur toute la fenêtre et empile les panneaux
lorsque l'espace manque. Les champs et leurs contours partagent la même
surface. Les libellés sont raccourcis et les deux drapeaux reprennent les
liens de langue produits par Keycloak.

## Impact

Seul le thème de connexion de Gwel change. Les formulaires, la validation
des identifiants, les flux OIDC et la configuration du realm sont conservés.
Les tests de rendu utilisent un realm de prévisualisation isolé.

## Vérification

Playwright Core est limité aux dépendances de développement. La CI démarre
l'image construite et contrôle dans Chrome le formulaire natif, les dimensions
des deux fenêtres signalées, les petits écrans et le changement de langue.
Aucune modification de configuration de Kael ni de la préproduction.
