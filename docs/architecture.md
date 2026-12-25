# Architecture de Légalgo

## Quatre parties, une seule embarque le moteur de lecture

| Partie | Où | Rôle |
|---|---|---|
| Moteur métier | `src/lib/engine` | Règles versionnées, contrôles, évaluation d'un dossier. Ne connaît ni l'interface, ni la base, ni la lecture. |
| Moteur de lecture | `src/lib/lecture` | Ouvre un fichier et en tire le texte : PDF, Word, OCR, et l'IA facultative (désactivée). |
| Point d'entrée du moteur de lecture | `src/app/api/lecture` | La seule fonction en ligne qui embarque le moteur de lecture. |
| Application | le reste de `src/app` et `src/components` | Pages et actions. Pour lire un document, elle appelle `demanderLecture()`. |

Parcours d'un document : le navigateur l'envoie au stockage privé, une action l'enregistre,
la page demande la lecture, la route de lecture vérifie les droits, réserve la lecture en base
puis lit après avoir répondu. Si la demande se perd, la fiche la refait à l'ouverture.

ESLint refuse tout import qui franchirait ces frontières.

## Contrôles automatiques

- `npm run build` compile puis pèse chaque fonction (`scripts/controler-poids.ts`). La compilation
  échoue, sur Vercel aussi, si le moteur apparaît ailleurs que dans `/api/lecture`, si un fichier
  inutile est embarqué, si un fichier indispensable à l'OCR manque ou si une limite est dépassée
  (90 Mo pour la lecture, 8 Mo pour les autres).
- `npm run verifier` enchaîne style, types, tests, code mort, vulnérabilités, compilation et poids.

## Mettre en ligne

1. `npm run verifier`, puis essai local avec `npm run build && npm start`.
2. Un seul envoi vers GitHub par lot de travail validé : chaque envoi crée un déploiement.

Vercel ignore de lui-même un envoi qui ne touche qu'à la documentation, aux tests ou aux
migrations (`ignoreCommand` dans `vercel.json`).

## Sécurité

- Cloisonnement par cabinet dans la base (RLS), et droits limités à ce que l'application utilise :
  toute nouvelle table naît fermée, sa migration doit dire qui y accède.
- Journal d'audit : ni modification, ni suppression, ni vidage. Lecture réservée à la supervision.
- L'application n'utilise aucune clé maître : elle agit toujours avec les droits de la personne connectée.
- Politique de contenu à jeton unique par page (`src/proxy.ts`), en-têtes dans `next.config.ts`.
