# Recette de la V1, en local

Données inventées, base locale, faux prestataire d'e-mails. Seuls les gestes des organismes extérieurs sont simulés : banque, journal
d'annonces, INPI, greffe, outil de signature. Résultats : `suivi.md`.

| À vérifier | Où |
| --- | --- |
| Une SASU entière, de la demande à la clôture | `scenario-sasu` : ordinateur, téléphone, et e-mails en service |
| Pièces manquantes, contradictoires, à remplacer | `scenario-sasu`, `moteur` |
| Refus : statuts à modifier, demande du greffe, rejet, nouveau dépôt | `scenario-sasu`, `greffe` |
| Plusieurs dossiers à la fois | `scenario-sasu` (plusieurs en parallèle), `volume` (400) |
| Plusieurs collaborateurs dans un cabinet | `comptes` |
| Deux cabinets isolés, accès interdits | `isolement`, `roles`, `interface`, `comptes` |
| Liens expirés, coupés, transférés ; codes faux ou expirés | `code-client`, `mot-de-passe`, `scenario-sasu` |
| Mot de passe volé, téléphone perdu | `second-code` |
| E-mails en échec, en double, en désordre, quota, mode essai | `communications`, `resend`, `courrier-ecran` |
| Erreurs du serveur, coupures, reprise après interruption | `interface`, `securite`, `isolement` |
| Double clic et gestes simultanés | `greffe`, `comptes`, `communications`, `code-client` |
| Journal impossible à modifier | `journal` |
| Restauration d'une sauvegarde | `restauration`, sur la base remplie par les autres suites |

## Ce que la recette ne prouve pas

- La validité juridique des règles et des modèles : seul l'expert-comptable peut la confirmer.
- L'arrivée réelle des e-mails dans une boîte : à vérifier en ligne, avec des adresses de test autorisées.
- Le comportement sur de vrais téléphones, et la qualité de lecture sur de vraies photos de clients.
- La fonction `courrier` est essayée telle quelle, mais hors de l'hébergeur de Supabase.
- L'application de codes est imitée par un calcul identique : l'essayer avec un vrai téléphone à la mise en ligne.
- Un seul navigateur est essayé (Chromium).
