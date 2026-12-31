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

## Écrans

- `(listes)` : pages de liste. Aucun `loading.tsx` : React garde un écran de chargement au moins 300 ms, même si la page est déjà
  là, et il ferait répondre 200 au lieu de 404 pour le dossier d'un autre cabinet. Le lien touché et `Progression` répondent à l'appui.
- `(plein)` : tâches en plein écran, sans menu (vérifier, comparer, préparer une demande, répondre).
- La fiche d'une formalité côté cabinet ne dit que l'essentiel : la situation, l'étape, la suite, l'interlocuteur. Documents, suivi,
  demandes et informations ont chacun leur page (`dossiers/[id]/documents`, `suivi`, `echanges`, `informations`), lue à l'ouverture.
- Le client et le cabinet répondent avec le même parcours, `src/components/demande`.
- `src/components/visionneuse` affiche les fichiers dans le navigateur. L'afficheur PDF est copié dans
  `public/visionneuse` à la construction (`scripts/copier-visionneuse.ts`), il n'est pas dans le dépôt.
- La supervision cherche dans la table `dossiers` : la file de travail de l'équipe ne lui montre pas tout.

ESLint refuse tout import qui franchirait ces frontières.

## Répertoire du cabinet

Un client et une société sont des fiches du cabinet ; une formalité y est rattachée. Un client peut
avoir plusieurs sociétés, une société plusieurs clients.

- **Rattachement.** À l'ouverture d'un dossier, la base reprend la fiche choisie, ou celle dont le nom
  et l'e-mail sont exactement les mêmes, sinon elle en crée une. Tout autre rapprochement est une
  question posée au cabinet. Deux fiches ne sont réunies que s'il répond oui ; un non est retenu.
- **Accès.** Fiches, notes et échéances ne sont lisibles que par le cabinet, ni par l'équipe Légalgo ni
  par l'administration. Clients et sociétés s'écrivent par des fonctions de la base, avec contrôle de
  version : deux modifications simultanées ne s'écrasent pas.
- **Documents.** La bibliothèque est une vue des fichiers des dossiers, sans copie. Type et état sont
  calculés par `src/lib/engine/classement.ts` et enregistrés avec le suivi.
  La page groupe par société, ou par nature quand une seule reste ; remplacés et écartés ne sont lus que si on le demande.
- **Fiches.** Client et société montrent l'identité, l'état des formalités, les liens, les échéances et les notes. Documents et
  historique n'y sont ni recopiés ni lus : un lien ouvre la bibliothèque filtrée, chaque formalité garde son suivi.
- **Suivi.** La page rend les cinq derniers événements importants (`essentiels`) ; `/cabinet/historique` ne sert que l'historique
  complet, au clic. `raconterSuivi` réunit le travail courant d'une journée ; chaque fait d'origine se déplie, le journal n'est pas touché.
- **Historique.** `historique_cabinet` lit le journal et n'en rend qu'une liste fermée de faits, sans
  erreur technique ni note interne. `src/lib/historique.ts` les écrit en français et réunit les faits
  semblables. Le journal complet reste réservé à la supervision.
- **Échéances.** Saisies par le cabinet. Aucune n'est déduite d'une règle de droit.
- **Sans réponse.** Le délai part de la plus ancienne demande envoyée et encore sans réponse (`demande_le`, calculé par le moteur) ;
  pour le client, pas avant son premier lien. Chaque cabinet règle le nombre de jours (`cabinets.delai_sans_reponse`, 7 au départ).
- **Équipe Légalgo.** `fiche_confiee` lui donne l'identité et les coordonnées utiles d'une formalité confiée. Notes, échéances et
  autres clients lui restent fermés ; le téléphone n'est donné que si le contact direct est autorisé.
- **Retour en arrière.** `supabase/retour/avant_0019.sql` retire 0019 à 0021 sans toucher aux dossiers ni au journal.

## Préparer les statuts

- `src/lib/engine/statuts/modele.ts` : le texte fourni par l'équipe, avec ses cases. **Provisoire** tant qu'un
  professionnel ne l'a pas validé. Pour en changer, modifier ce texte et augmenter `VERSION_MODELE`.
- `preparer.ts` : remplit les cases avec le dossier, sans IA. Une valeur absente est demandée à l'équipe, une valeur
  seulement probable est proposée et ne compte qu'une fois enregistrée. Capital incohérent, apport en biens ou point
  non réglé : rien n'est rédigé.
- Les réponses propres aux statuts sont des informations du dossier marquées `qui: "equipe"` : jamais demandées
  au client ni au cabinet.
- L'écran montre le texte, la personne le relit, puis `statuts/fichier` donne le Word de ce texte exact (empreinte) et
  le navigateur le dépose par le chemin habituel : lecture, contrôles et journal sont ceux de tout document.
- Version à signer : elle exige l'accord du cabinet ou du client sur ce texte exact, donné dans Légalgo ou noté par l'équipe (`accord_recu_de`). L'empreinte du texte validé est une information du
  dossier (`statuts_valides`) ; dès que le texte change, elle ne correspond plus et les statuts redeviennent provisoires.
- Le cabinet peut valider lui-même (`/cabinet/dossiers/[id]/statuts`) : l'équipe crée une demande qui porte l'information
  `statuts_valides`, et la base n'accepte sa réponse qu'à ce titre. Le client fait de même sur `/portail/[acces]/statuts`. La réponse est l'empreinte lue, ou « À corriger : … ».
- Signature : aucun prestataire n'est relié. L'équipe note l'envoi (`signature_lieu`, `signature_envoi` = empreinte du texte envoyé) ;
  un texte modifié ensuite est à renvoyer. « Signés » ne vient que d'un fichier signé, déposé, accepté, puis comparé par l'équipe au texte validé (`statuts_conformes`). En attente, le dossier passe
  chez le client (`suivreSignature`). Une signature électronique exige la ville et la date.
- Un document demandé a sa page de dépôt (`/deposer/[code]`), expliquée dans `src/lib/fiches-documents.ts`.
- Comparer deux sources : garder une valeur corrige toutes les autres sources du même fait (`planifierCorrection`), pour ne jamais
  reposer la question : pièce en double, réponse reprise dans les statuts. Une réponse se remplace, une lecture se corrige (le fichier
  reste intact), un projet de Légalgo s'écarte et se refait. Une différence déjà acceptée le reste. Une valeur vraiment écrite se redemande.
- Cinq autres documents se préparent de la même façon (`/actes/[code]`) : liste des souscripteurs, nomination, déclaration de
  non-condamnation, procuration, texte de l'annonce. Textes dans `statuts/modeles-actes.ts`, rédigés par Légalgo et provisoires ;
  cases dans `statuts/actes.ts` ; ce qui est commun avec les statuts dans `statuts/recueil.ts`. La validation est notée dans
  `valide_<code>` et tombe si le texte change. Rien n'est envoyé ni rangé tout seul : la version signée se dépose sur `/deposer/[code]`.
- `tests/actes.test.ts` vérifie que chaque document, une fois signé, est relu sans doute ni contradiction.
- `tests/statuts.test.ts` vérifie que le moteur relit chaque projet sans doute ni contradiction.

## Du dépôt à la clôture

Migration 0024. Rien n'est relié aux organismes : l'équipe note ce qu'elle a fait ou reçu.

- `depots`, `regularisations`, `clotures` : écrits seulement par des fonctions réservées à l'équipe, tracés au journal. Le cabinet lit les siens.
- Une preuve appartient à un seul dépôt. Un rejet oblige à déposer de nouveau, avec une nouvelle preuve. Une demande du greffe a une échéance à 48 heures.
- `versions_textes` garde chaque texte soumis, accepté ou envoyé ; `decisions_textes`, chaque accord ou refus. Rien ne s'y efface.
- Une étape finit quand ses documents sont acceptés et ses faits établis (`faits` dans `formalites.ts`, calculés par `engine/depot.ts` et `engine/parcours.ts`).
- Clore : le serveur rejoue tout le parcours et signe la liste des documents ; la base refuse si le dossier a changé depuis.
  Un dossier clos refuse toute écriture, ses relances s'arrêtent. Il se rouvre avec un motif, et la première remise reste gardée.
- Les pièces de `RECONNUES_A_LA_MAIN` n'ont pas de règle de lecture : une personne dit ce qu'elles sont.

## Économiser le calcul du serveur

Le temps de calcul Vercel est compté et partagé par tous les projets de l'équipe.

- Liens internes : `@/components/ui/lien`, jamais `next/link` (refusé par ESLint). Une page n'est demandée qu'au clic. Mesuré en
  local sur 27 pages : 31 appels au lieu de 147, deux fois moins de calcul.
- Attendre une lecture : `SuiviLecture` interroge Supabase depuis le navigateur, avec les droits de la personne, et ne refait la page
  que lorsqu'une lecture finit. Le client n'a pas de session : `SuiviPortail` refait sa page, de moins en moins souvent.
- La lecture d'une photo ou d'un scan coûte 2 à 4 s de calcul, un PDF avec texte presque rien.
- Un texte reconnu sur une image est gardé (`interne.textes_lus`) : type corrigé, règles modifiées ou même fichier déposé deux
  fois dans un cabinet, l'OCR n'est pas refait. Mesuré : 2,9 s puis 0,02 s. Changer `LECTEUR` si la façon de lire change.
- Le résumé d'un dossier n'est recalculé que si un fait change, ou au jour où une date peut le changer (`aRevoirLe`).
- `src/proxy.ts` vérifie la session sur place ; les pages et les actions, elles, revérifient la personne auprès de Supabase.
- Une page fait le moins d'attentes possible : `avec(droits, lecture)` vérifie la personne et lit en même temps ; la base protège la
  lecture, et rien n'est montré sans l'accord de la vérification. Un dossier s'ouvre en une seule attente, une liste en deux.
- `cabinetAJour` et `equipeAJour` vérifient la personne et remettent le suivi à jour, une fois par affichage.
- Les choix de client et de société de la bibliothèque ne sont lus qu'à l'ouverture du filtre, huit au plus.
- Une action qui corrige la page ouverte finit par `reussirAJour()` : la page revient dans la même réponse, sans second appel.
- Aucune donnée privée n'est gardée en cache, ni entre deux personnes, ni entre deux pages.
- Ouvrir une page ne lance jamais une lecture de document : `LecturesOubliees` propose de la demander.
- Ordre de grandeur en local : 20 à 45 ms de calcul par page, avec 1 000 dossiers.

## Contrôles automatiques

- `npm run build` compile puis pèse chaque fonction (`scripts/controler-poids.ts`). La compilation
  échoue, sur Vercel aussi, si le moteur apparaît ailleurs que dans `/api/lecture`, si un fichier
  inutile est embarqué, si un fichier indispensable à l'OCR manque ou si une limite est dépassée
  (90 Mo pour la lecture, 8 Mo pour les autres).
- `npm run verifier` enchaîne style, types, tests, code mort, vulnérabilités, compilation et poids.

## Mettre en ligne

1. `npm run verifier`, puis les essais complets sur la base locale : [essais.md](essais.md).
   Jamais d'essai automatique sur le projet en ligne.
2. Un seul déploiement par lot de travail validé.
3. Tout le travail se fait sur `developpement`, que Vercel ne déploie pas tout seul (`false` dans `vercel.json`) : la mise en ligne se lance à la main, avec accord. `main` est la version stable : son envoi met en
   production, et demande l'accord du propriétaire. Aucune autre branche ne se déploie (`git.deploymentEnabled` dans `vercel.json`).

Vercel ignore de lui-même un envoi qui ne touche qu'à la documentation, aux tests ou aux
migrations (`ignoreCommand` dans `vercel.json`).

## Sécurité

- Portail client : lien secret, puis code reçu par e-mail (migration 0023). La base vérifie le navigateur à chaque opération.
- Cloisonnement par cabinet dans la base (RLS), et droits limités à ce que l'application utilise :
  toute nouvelle table naît fermée, sa migration doit dire qui y accède.
- Journal d'audit : ni modification, ni suppression, ni vidage. Lecture réservée à la supervision.
  Seule la base y écrit (migration 0013) : chaque événement naît de la modification réelle, dans la
  même transaction, avec l'auteur et la date constatés par la base. L'application ne peut pas en déclarer.
  **Toute nouvelle action à tracer passe par un déclencheur ou une fonction de la base**, jamais par
  un appel de l'application.
- Suppression d'un dossier : ses événements restent dans le journal, inchangés, et la suppression y est
  inscrite (migration 0018). Aucun rôle ne peut supprimer un dossier depuis l'application.
- Rôles : cabinet, équipe opérationnelle et administration technique sont séparés dans la base. Le détail est dans
  [phase-3-communication.md](phase-3-communication.md). Les pages passent par `src/lib/auth/guards.ts`.
- Plusieurs personnes par cabinet (migration 0025) : un responsable (`role = admin`) invite, change un rôle, retire un accès, jamais le sien.
  Un collaborateur (`agent`) voit toutes les formalités du cabinet. Un accès retiré se ferme dans la base, sessions comprises.
- Second code (migration 0027) : l'équipe et l'administration donnent un code de leur téléphone (TOTP, fourni par Supabase). `est_equipe()`,
  `is_platform_admin()` et les droits de cabinet d'une même personne l'exigent dans la base ; `auth/guards.ts` ne fait qu'y conduire
  (`/verification`). Un téléphone retiré ferme l'accès aussitôt, même pour une session ouverte. Cabinets et clients ne sont pas concernés.
- Mot de passe oublié : la page répond toujours la même chose. La base note la demande (5 par jour et par compte), la fonction
  « courrier » obtient le lien du service d'identité et l'envoie. Il vaut une heure, une fois. La clé de service reste dans cette fonction.
- Aucune inscription libre : un compte naît d'une invitation, à usage unique, liée à une adresse.
- Résultat d'une lecture : seule information du journal que la base ne constate pas elle-même. Le
  serveur la signe (`src/lib/ordre.ts`, clé `LEGALGO_SIGNATURE`, même valeur que le secret
  `legalgo_signature` du coffre Supabase). Ni le navigateur ni la session d'un cabinet n'y ont accès. Les demandes du portail
  client et la file de travail sont signées de la même façon.
- Envois interrompus : dits par le navigateur, donc invérifiables. Ils sont dans `signalements_envoi`,
  montrés à la supervision à part, hors du journal.
- Variables : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (publiques) et
  `LEGALGO_SIGNATURE` (secrète). Rien d'autre n'est nécessaire.
- L'application n'utilise aucune clé maître : elle agit toujours avec les droits de la personne connectée.
  La clé maître de Supabase (`service_role`) n'a plus aucun droit sur les tables.
- Politique de contenu à jeton unique par page (`src/proxy.ts`), en-têtes dans `next.config.ts`.
