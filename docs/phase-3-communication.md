# Phase 3 : espace Légalgo, demandes et portail client

En place : les parties 1 à 3 (espace Légalgo et espace cabinet, demande groupée, portail client).
Prêts mais pas en service : e-mails et relances, voir [communications.md](communications.md). Pas encore : facturation.

## Qui fait quoi

| Rôle | Peut | Ne peut pas |
|---|---|---|
| Cabinet | Confier une formalité, suivre, répondre à ce qui lui est demandé, changer l'autorisation de contact | Voir les doutes, les règles, le journal, un autre cabinet |
| Équipe Légalgo | Traiter les dossiers de tous les cabinets, trancher, valider les demandes, créer les liens clients, inviter un cabinet | Lire le journal, gérer l'équipe, changer l'autorisation donnée par le cabinet |
| Administration technique | Lire le journal et les règles, inviter ou désactiver un membre de l'équipe | Trancher, demander, ouvrir un fichier |
| Client | Répondre avec son lien, sans compte, à ce qui lui est demandé | Voir autre chose que cette liste |

Une même personne peut avoir plusieurs rôles ; chacun garde son espace. Les droits sont imposés
par la base, pas seulement par les écrans.

## Le parcours

1. Le cabinet confie la formalité et dit si Légalgo peut contacter son client. Aucune réponse n'est cochée d'avance.
2. Les documents déposés sont lus. Le dossier entre dans la file de l'équipe.
3. Le moteur propose une seule demande, limitée à l'étape en cours. Ce qui est déjà connu n'est pas redemandé.
4. **Une personne de l'équipe relit, retire, ajoute, puis valide.** Rien n'est demandé sans ce geste, et chaque élément tiré d'une règle non validée est signalé comme provisoire.
5. L'écran dit ce qu'il reste à faire : transmettre le lien au client la première fois ; ensuite il garde le même lien, où chaque nouvelle demande s'ajoute. Le cabinet n'a pas de lien : il répond dans son espace. Aucun e-mail ne part tant que l'administration n'a pas mis les envois en service ; ensuite, la demande et son lien partent par e-mail dès la validation.
6. Le client dépose ses pièces et répond, en une ou plusieurs fois. « Je ne sais pas » est une réponse.
7. Les pièces sont lues. Contradictions et incertitudes remontent à l'équipe, jamais au cabinet ni au client.
8. Le dossier passe à l'étape suivante quand rien ne manque.

En tête de chaque dossier, « À faire maintenant » donne à l'équipe une seule consigne
(`src/components/equipe/prochaine-action.tsx`), tirée de la même priorité que la file.

## Priorités de la file

1. Contradictions · 2. Points à vérifier · 3. Demandes à préparer ou lien à transmettre ·
4. Questions à trancher et travaux à préparer · 5. Attente du client ou du cabinet. À priorité égale, le plus ancien d'abord.

La file est calculée par le moteur puis enregistrée (`suivi_dossiers`). Elle est recalculée quand le
dossier ou les règles changent. Il n'existe aucun nombre de tâches fixé d'avance.

## Le lien du client

- Un seul dossier, impossible à deviner, 30 jours, un seul lien valable à la fois. Seule son empreinte est enregistrée : il n'est affiché qu'une fois.
- Il s'écrit `/portail#secret`. Le secret, après le `#`, n'est jamais envoyé avec l'adresse : la page l'échange contre un cookie que ses scripts ne peuvent pas lire, puis affiche `/portail/<16 caractères>`, qui ne donne aucun accès. Les anciens liens restent valables.
- Quand les envois sont en service, le lien ne suffit pas : à la première ouverture dans un navigateur, le client demande un code, envoyé à l'adresse du dossier. Règles détaillées dans [communications.md](communications.md#le-code-du-client).
- Un outil qui ouvre le lien d'un e-mail ne modifie rien : la visite n'est notée qu'au premier geste du client.
- Coupé par l'équipe, remplacé par un nouveau, ou suspendu dès que le cabinet retire son autorisation.
- La page ne montre ni les documents déjà déposés, ni ce qui y a été lu, ni les réponses déjà données.
- Les ordres du portail sont signés par le serveur : le lien seul ne donne aucun accès direct à la base.

## Provisoire, à valider par l'expert-comptable

- La liste des informations demandées, et à qui (`src/lib/engine/informations.ts`, [parcours-sasu.md](parcours-sasu.md)).
- La liste des documents et leurs conditions.

## Reste à faire

- **E-mails et relances** : choisir le prestataire et le domaine, puis suivre la mise en service de [communications.md](communications.md).
- **Adresse publique** : la prévisualisation est protégée, un vrai client ne peut pas ouvrir son lien.
- Facturation. (Mot de passe oublié et collaborateurs : ajoutés depuis, migration 0025.)
- Statuts à signer (après le dépôt du capital), liste des souscripteurs et déclaration de non-condamnation.
