# 2026-12-27 — Interface de portabilité

## Contexte
Les administrateurs ne disposaient pas d'une interface pour suivre leurs exports et imports de foyer.

## Changement
Une page de configuration affiche les opérations du foyer, déclenche les exports et analyses, et exige un choix explicite avant confirmation d'un import. Une réauthentification Keycloak peut être demandée pour les actions sensibles. Les téléchargements authentifiés sont limités à l'origine et au chemin configurés ; les navigateurs compatibles enregistrent le flux directement. Le proxy Vite reste désactivé sans cible explicite.
La signature et l'expiration du téléchargement passent par des en-têtes et ne figurent pas dans l'URL afin de ne pas être consignées par l'Ingress.

## Impact
La route est réservée aux administrateurs et utilise la liste paginée fournie par Tenant Portability. La confirmation reste désactivée si le rapport des cinq domaines est incomplet ; les créations, modifications et éléments inchangés sont présentés avant confirmation. Les tests de présentation, d'URL, du routeur et le build passent ; un parcours d'interface sur données simulées a été vérifié dans le navigateur. Un parcours navigateur avec Keycloak reste à valider avant livraison complète.
