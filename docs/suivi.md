# Suivi de la V1

À lire en premier pour reprendre le travail. Tenu à jour à la fin de chaque lot.

## Où en est-on

| Lot | État |
|---|---|
| 0. Audit | Fait. Voir `etat-des-etapes.md` |
| 1. Document pour l'associé | Fait |
| 2. Parcours SASU complet | Fait, en ligne (migration 0024) |
| 3. Comptes et sécurité | Fait, en ligne (migrations 0025 et 0027) |
| 4. Expérience et finitions | Fait, en ligne (migration 0026) |
| 5. Cadre légal | Liste faite : `avant-ouverture.md`. Textes à confier à un professionnel |
| 6. Recette complète | Faite en local : `recette.md` |

## Mise en ligne du 31 décembre 2026

- Avec l'accord du responsable : sauvegarde, migrations 0024 à 0027, fonction `courrier` (version 10), un déploiement du site (`c05e6ad`).
- Vérifié après coup : fonctions, droits d'exécution, règles, déclencheurs, contraintes et colonnes identiques à la base des essais.
  Même nombre de dossiers, documents, fichiers, demandes, liens et comptes. Journal d'audit et liens client identiques à l'octet.
  `/api/sante`, connexion et portail répondent. Aucune erreur relevée. Aucun e-mail envoyé.
- Les envois n'ont pas été suspendus pendant l'opération : aucun message n'attendait et aucune relance n'était prévue.
- Sauvegarde : schéma `sauvegarde_20261231`, vérifié table par table. Elle est dans la même base, sans les comptes de connexion
  ni le contenu des fichiers. Elle contient des données personnelles : à supprimer avec l'accord du responsable.
- Reste à faire par une personne : installer le téléphone des deux comptes internes (administration et équipe), puis ouvrir le vrai dossier,
  un document et le lien client. Aucune connexion n'a été essayée en ligne avec un vrai compte.

## Mise en ligne du 1er janvier 2027

- Accord du responsable. Base à 0028, site `3962a67` (`dpl_4YQHYrP6XM5riEFEHD32HsQuxtJ4`), un seul déploiement. Fonction `courrier` inchangée.
- Sauvegarde vérifiée avant : `sauvegarde_20270101`, 40 tables identiques, fermée à tous.
- Vérifié après : dossier, 19 documents et fichiers, 9 demandes, 4 liens, 6 comptes et 2 261 événements inchangés ; pages publiques ouvertes, espaces protégés.
- Non vérifié : les écrans une fois connecté, à regarder par le responsable.
- Retour : remettre le site `c05e6ad` dans Vercel ; `avant_0028.sql` seulement si la base pose problème.

## Retours du responsable après la mise en ligne

- Les deux comptes internes ont leur téléphone (dit par le responsable). Connexions équipe et cabinet constatées par ses captures.
- Lenteur, cause démontrée : depuis 0027, trois règles revérifiaient les droits à chaque ligne lue. Le journal d'audit prenait près d'une seconde en ligne.
  Correctif : migration 0028 (retour `avant_0028.sql`). En local, sur 17 915 lignes : 1,7 seconde avant, 2 millisecondes après. En ligne depuis le 1er janvier 2027.
- Seuls le journal, dans la Supervision, et les relevés d'envoi sont concernés. Côté cabinet et équipe, la base répond en 0,02 à 0,2 seconde :
  le premier affichage après une pause est plus lent (réveil du serveur, environ une seconde de plus mesurée sur `/api/sante`).
- Vrai dossier, Kbis présent mais étape 1 affichée : la lettre de mission (règle provisoire) bloque l'étape 1, et le dossier date d'avant
  le suivi du dépôt INPI et du greffe. Le panneau dit « La société est créée » et le parcours dit « Étape 1 » : contradictoire pour le cabinet.
- Corrigé en local, à la demande du responsable : dès que le Kbis est accepté et tant que le dossier n'est pas clos, le cabinet lit
  « Société créée, dernières vérifications par Légalgo » sur la fiche, à l'accueil et dans la liste, à la place de l'étape. L'équipe et
  la Supervision gardent l'étape exacte ; aucune étape n'est marquée faite. Sans migration. En ligne depuis le 1er janvier 2027.
- Le filtre par étape de la liste du cabinet range toujours ces dossiers sous leur étape exacte.
- Essais : deux connexions du même compte à la même seconde peuvent se bloquer dans l'authentification locale. L'écran dit « Réessayez » ;
  l'essai recommence désormais, sans jamais ignorer un code refusé.
- Recette complète avec 0028 et ce nouvel affichage, en local : 23 passages, 1 832 contrôles, 0 échec. 180 tests du moteur.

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

## Lot 2 : le parcours complet

- Ajouté : lettre de mission, accord du cabinet ou du client sur le texte exact, versions gardées, envoi de tous les actes à la signature,
  comparaison des statuts signés, parution de l'annonce, dépôt INPI et sa preuve, demandes du greffe (48 heures), rejet et nouveau dépôt,
  remise au cabinet, clôture et réouverture. Règles provisoires : `parcours-sasu.md`.
- Essais de fin de lot, en local : 18 passages, 1 427 contrôles, 0 échec. 179 tests du moteur, aucune vulnérabilité connue, construction conforme.
- Tout ce qui se fait hors de Légalgo est noté par l'équipe : rien n'est simulé ni envoyé.
- À la mise en ligne, un dossier déjà ouvert pourra redemander la lettre de mission, et la comparaison de statuts déjà signés.

## Lot 3 : comptes et sécurité

- Ajouté : collaborateurs d'un cabinet (invitation, deux rôles, accès retiré ou rétabli), mot de passe oublié par e-mail, 12 caractères à l'inscription.
- Corrigé : le menu du compte restait ouvert après un choix, et portait le nom du cabinet au lieu de celui de la personne.
- Vérifié sur toute la base : tables, vues, fonctions et fichiers cloisonnés. Ces contrôles font partie de la suite `isolement`.
- À la mise en ligne, publier la fonction `courrier` avec la migration : sans elle, aucun e-mail de mot de passe ne part.
- Essais de fin de lot, en local : 19 passages, 1 482 contrôles, 0 échec.
- Limites : en mode essai, le mot de passe oublié n'écrit qu'aux adresses autorisées. Un compte cité dans le journal ne peut pas être effacé,
  seulement fermé : à traiter avec les durées de conservation (lot 5).

## Lots 4 à 6 : finitions, cadre légal, recette

- Ajouté : e-mail au cabinet à la clôture, `/api/sante` pour une surveillance extérieure.
- Mesuré avec 400 dossiers, sur cette machine : chaque liste s'affiche en moins de 0,2 seconde.
- Exercice de restauration réussi sur une base remplie : 44 tables, chaque ligne, règles d'accès et fonctions retrouvées à l'identique (`sauvegarde-et-restauration.md`).
- Le lanceur refuse désormais une construction qui n'est pas celle des essais : une construction ordinaire faisait échouer des suites sans rapport.
- Un essai sur le retrait d'autorisation comparait de mauvaises heures et échouait parfois. Corrigé, avec une preuve directe en plus.
- Essais de fin de V1, en local : 22 passages, 1 769 contrôles, 0 échec (la suite `restauration`, ajoutée ensuite, a été passée avec le scénario complet). 179 tests du moteur, aucune vulnérabilité connue, construction conforme.

## Double authentification

- Acceptée par le responsable le 31 décembre 2026, faite en local (migration 0027, retour `supabase/retour/avant_0027.sql`).
- Obligatoire pour l'équipe et l'administration. Sans le code, le mot de passe n'ouvre rien, ni sur le site ni dans la base.
- Téléphone perdu ou changé : un administrateur le retire dans Supervision, Membres. L'action est notée au journal et ferme les sessions.
- Seul administrateur, téléphone perdu : le retirer dans Supabase (Authentication, Users, la personne). D'où l'intérêt d'un second administrateur.
- Limites : à la première installation, et après un déblocage, le mot de passe suffit pour installer un téléphone. Les essais de codes
  ne sont freinés que par Supabase, par adresse internet et non par compte.
- Essais, en local : 23 passages, 1 813 contrôles, 0 échec, dont 45 pour la suite `second-code`. 179 tests du moteur, aucune vulnérabilité connue.

## Écart entre les documents

L'offre commerciale promet le dépôt des comptes et « toute autre formalité ». Légalgo ne gère que la création de SASU.

## Accords à demander

- Dépenses avant ouverture : `avant-ouverture.md`, point 4.
- Suppression des cinq copies de sauvegarde en ligne.
