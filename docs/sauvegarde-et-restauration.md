# Sauvegarde et restauration

Ce qui protège les dossiers en cas d'erreur, de panne ou de suppression. État au 30 décembre 2026.

## Ce qui existe

| | Aujourd'hui | Avant de vrais clients |
| --- | --- | --- |
| Base de données | Aucune sauvegarde automatique : l'offre gratuite de Supabase n'en fait pas | Sauvegarde quotidienne automatique (offre payante) ou export régulier, gardé ailleurs |
| Documents déposés | Aucune copie | Copie régulière, gardée ailleurs, que la base soit sauvegardée ou non |
| Code et réglages versionnés | GitHub, chaque commit | Rien à changer |
| Secrets | Supabase et Vercel seulement | Une copie dans un coffre de mots de passe du responsable |
| Avant chaque migration | Copie manuelle de la base, plus un script de retour dans `supabase/retour` | Rien à changer |

**Tant qu'aucune sauvegarde n'est en place, aucun vrai client ne doit être accepté.**

## Sauvegarder à la main

Il faut l'adresse de connexion de la base (Supabase, bouton « Connect »). Elle contient un mot de passe : elle se saisit dans le
terminal, jamais dans un fichier, un message ou GitHub. Les fichiers obtenus contiennent des données personnelles : ils se gardent
chiffrés, hors du dépôt, et se suppriment quand ils ne servent plus.

1. Base : `pg_dump "$ADRESSE" -Fc -N cron -N net -N realtime -f legalgo-AAAA-MM-JJ.dump`
2. Documents : copier tout l'espace `documents` de Supabase Storage.
3. Noter à côté la dernière migration appliquée et le commit déployé.

## Restaurer

1. Suspendre les envois (Supervision, Journal technique), pour qu'aucun e-mail ne parte pendant l'opération.
2. Restaurer dans un projet Supabase **neuf**, jamais par-dessus la base abîmée : `pg_restore -d "$NOUVELLE_ADRESSE" legalgo-AAAA-MM-JJ.dump`
3. Remettre les fichiers dans l'espace `documents`, avec les mêmes chemins.
4. Saisir de nouveau les secrets du coffre de la base : ils sont chiffrés par le projet d'origine et illisibles ailleurs. Sans
   l'ancienne clé des liens, les liens déjà envoyés aux clients restent valables mais ne peuvent plus être renvoyés : en refaire.
5. Publier la fonction `courrier`, avec ses réglages.
6. Changer l'adresse et la clé publique de la base dans Vercel, redéployer.
7. Vérifier : se connecter avec chaque rôle, ouvrir un dossier, ouvrir un document. Puis reprendre les envois.

## Exercice

La suite `restauration`, en fin d'essais, sur la base locale remplie par les autres suites : sauvegarde complète, restauration dans une base neuve, comparaison de chaque
ligne, des règles d'accès, des fonctions, de leurs droits et des déclencheurs. À refaire après une migration importante.
Il ne prouve rien sur la base en ligne : une restauration réelle doit être essayée une fois avant l'ouverture.

## Revenir sur une mise en ligne

1. Vercel : promouvoir le déploiement précédent.
2. Base : lancer le script `supabase/retour/avant_XXXX.sql`, du plus récent au plus ancien. Lire son en-tête : il dit ce qui est perdu.
3. Fonction `courrier` : publier la version du commit précédent.

## Surveiller

- Supervision, Incidents : lectures, envois et e-mails en échec, avec la cause et ce qu'il faut faire.
- Supervision, Journal technique : e-mails en service ou suspendus, plafond du jour.
- `/api/sante` répond `ok` si le site et la base fonctionnent, une erreur 503 sinon. Il reste à brancher une surveillance extérieure gratuite
  sur cette adresse : à choisir par le responsable. Interrogée chaque jour, elle évite aussi la mise en pause de la base.
- L'offre gratuite de Supabase met un projet en pause après une semaine sans activité.
