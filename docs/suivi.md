# Suivi de la V1

À lire en premier pour reprendre le travail. Tenu à jour à la fin de chaque lot.

## Où en est-on

| Lot | État |
|---|---|
| 0. Audit | Fait. Voir `etat-des-etapes.md` |
| 1. Document pour l'associé | À faire |
| 2. Parcours SASU complet | À faire |
| 3. Comptes et sécurité | À faire |
| 4. Expérience et finitions | À faire |
| 5. Cadre légal | À faire |
| 6. Recette complète | À faire |

## Constats du lot 0 (30 décembre 2026)

- Essais de départ, sur `d504cea` : 17 passages réussis, 1 291 contrôles, 0 échec. 172 tests du moteur réussis.
- `npm run typecheck` ne passe qu'après un `npm run build` (types des routes générés).
- Une bibliothèque de développement (minimatch) était vulnérable : corrigée.
- En ligne : base à jour jusqu'à 0023, version déployée `2e33e81`, e-mails en mode essai avec une adresse autorisée.
- Conseils de sécurité de Supabase : les fonctions signalées comme publiques sont celles que le serveur signe, c'est voulu.
  La vérification des mots de passe volés est désactivée (réservée à l'offre payante).
- La base en ligne contient trois copies de sauvegarde (`sauvegarde_20261227`, `_28`, `_29`), fermées à tous.
  Elles contiennent des données personnelles : à supprimer avec l'accord du responsable.
- Trous de complétude : voir la fin de `etat-des-etapes.md`.

## Écart entre les documents

L'offre commerciale promet le dépôt des comptes et « toute autre formalité ». Légalgo ne gère que la création de SASU.

## Accords à demander

- Mise en ligne du champ du code limité à six chiffres, regroupée avec le lot 2.
