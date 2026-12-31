# Essais automatiques

Règle : **un essai automatique n'écrit jamais dans le projet en ligne.** Il tourne sur une copie
locale de Supabase, avec ses propres cabinets et comptes, et supprime les dossiers qu'il crée.

## Lancer

Il faut Docker, et Playwright avec Chromium.

```bash
npx supabase@3.8.0 start          # une fois : base locale, migrations rejouées
node essais/lancer.mjs            # construit l'application pour la base locale, puis tout
node essais/lancer.mjs roles      # une seule suite
npx supabase@3.8.0 migration up   # après l'ajout d'une migration
```

Les captures et les journaux d'exécution sont dans `test-results/`, hors du dépôt. La construction
(`.next`) vise la base locale : relancer `npm run build` avant un `npm start` ordinaire.

## Ce qui protège les vraies données

- Le lanceur et chaque suite refusent toute adresse autre que cette machine.
- L'application d'essai n'est utilisée que si elle a bien été construite pour la base locale.
- Le navigateur des essais ne peut pas sortir de la machine.
- Clé, comptes et téléphone des comptes internes locaux ; le mot de passe change à chaque passage et n'est jamais écrit.

Les e-mails d'essai vont à un faux prestataire sur cette machine (`essais/courrier.mjs`) : aucun ne peut partir.

## Nettoyage

`essais/base.mjs` supprime dossiers, fichiers et fiches du répertoire, puis vérifie qu'il n'en reste aucun et que le journal
d'audit n'a pas changé. C'est fait après un succès, un échec ou une interruption, et de nouveau au
début du passage suivant, au cas où la machine se serait arrêtée brutalement.

## Suites

| Suite | Vérifie |
| --- | --- |
| `scenario-sasu` | Création de SASU complète, de la demande à la clôture : cabinet, équipe, client, supervision. Trois fois : ordinateur, téléphone, et e-mails en service (`scenario-sasu-courriels`) |
| `moteur` | Lecture des documents, pièces attendues, corrections, règles |
| `interface` | Formulaire, dépôts, reprise, téléchargement, affichage |
| `securite` | Route de lecture, droits, stockage, politique de contenu |
| `isolement` | Cloisonnement entre cabinets, lectures simultanées ; toute la base : tables, vues, fonctions, fichiers |
| `journal` | Journal impossible à fabriquer, modifier ou contourner |
| `repertoire` | Clients, sociétés, doublons, notes, échéances, documents, historique, et ce qu'un autre ne voit pas |
| `roles` | Ce que chaque rôle ne peut pas faire |
| `greffe` | Dépôt, demandes du greffe, versions, clôture : qui peut, dans quel ordre, et ce qu'un dossier clos refuse |
| `communications` | File d'envoi, relances, doublons, pannes, événements en désordre, autorisation retirée, avec un faux prestataire |
| `resend` | Le vrai connecteur Resend face à un faux Resend : mode essai, plafond, quotas, doutes, signatures, autre projet |
| `courrier-ecran` | Les e-mails dans les écrans, le lien confidentiel, l'interrupteur général |
| `code-client` | Le code reçu par e-mail : expiration, renvoi, essais limités, lien transféré, arrêt des envois, écrans |
| `comptes` | Collaborateurs d'un cabinet : invitation, rôles, accès retiré ; mot de passe oublié, de la demande à l'e-mail |
| `second-code` | Double authentification : mot de passe seul sans effet, installation, codes faux, mot de passe oublié, téléphone perdu |
| `volume` | 400 dossiers : rien ne se perd, chaque liste s'affiche vite |
| `restauration` | Sauvegarde complète relue dans une base neuve, et comparée ligne à ligne |
| `mot-de-passe` | Lien de réinitialisation : une seule fois, limité dans le temps, pour un seul compte |

`tests/` contient les tests du moteur, sans base ni navigateur (`npm test`).
