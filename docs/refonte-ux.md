# Mission : refonte complète de l'expérience et du design de Légalgo

Tu reprends Légalgo, une application qui marche mais dont l'interface est ratée : confuse, chargée, sans
personnalité. Le moteur, la base et la sécurité sont bons. **Refais toute l'interface** pour en faire un
produit professionnel et magnifique, qu'une personne comprend sans explication. Je ne suis pas développeur :
réponds-moi en français, en mots simples, et montre-moi des images plutôt que de longs textes.

## Point de départ

- Dépôt `yoramsa/Fond-e`. **Tout le code est sur la branche `claude/festive-goodall-5hl9vy`.** `main` est
  presque vide : pars de cette branche, travaille sur la tienne, ne touche pas à `main`.
- Lis d'abord `AGENTS.md`, `docs/architecture.md`, `docs/phase-3-communication.md`, `docs/parcours-sasu.md`
  et `docs/essais.md`.
- Next.js 16 (lis les guides dans `node_modules/next/dist/docs/`), React 19, TypeScript, CSS modules,
  Supabase, Vercel.

## Le produit

Un cabinet d'expertise comptable confie une formalité à Légalgo (aujourd'hui : création de SASU). Légalgo lit
les documents, repère ce qui manque et prépare les demandes. L'équipe Légalgo valide, le client répond avec un
lien, sans compte.

Quatre publics, quatre expériences différentes :

1. **Cabinet** : confier une formalité, suivre, répondre seulement si on a besoin de lui. Extrêmement simple.
2. **Équipe Légalgo** : traiter beaucoup de dossiers vite et sans erreur.
3. **Client final** : sur son téléphone, une seule fois dans sa vie, sans rien connaître au juridique.
4. **Supervision** : contrôle technique, consultation seule. Le journal n'existe que là.

Les six étapes d'un dossier : ouverture et collecte, audit et rédaction, dépôt du capital, signatures,
publicité et dépôt, instruction du greffe.

## Ce qui ne va pas aujourd'hui, constaté en l'utilisant

- Tout est empilé sur une seule page : consigne, demande à préparer, demandes faites, documents, comparaisons,
  informations, pièces attendues, lien, fiche. Sur téléphone, on défile sans fin.
- On ne sait jamais quoi faire ensuite, ni qui doit agir.
- « J'envoie quoi au cabinet, j'envoie quoi au client ? » : la différence n'est pas comprise.
- On croit devoir envoyer un nouveau lien à chaque demande, alors que le client garde le même.
- Page d'un document : j'ai classé une facture en « Statuts » sans comprendre mon erreur, puis répondu à des
  questions absurdes (« Ce document est-il signé ? »). On ne voit même pas le document en répondant.
- Trop de vocabulaire interne, trop de petits textes gris, des cartes blanches toutes pareilles.

Les derniers correctifs ont ajouté des explications. Ce n'est pas la solution : **un bon écran n'a pas besoin
de mode d'emploi.** Ne conserve ces écrans que s'ils te servent.

## Ce que je veux

**Une page = une intention = une action principale.** Point de départ, à améliorer si tu as mieux :

- **Équipe, accueil** : la file de travail, lisible d'un coup d'œil : qui, quoi faire, depuis quand.
- **Équipe, dossier** : de vraies pages séparées avec une navigation claire.
  - *Vue d'ensemble* : où en est le dossier, la seule chose à faire, qui on attend.
  - *Demandes* : un assistant en étapes. Ce qui manque, puis client ou cabinet, puis relecture, puis « c'est
    prêt » avec le message à copier.
  - *Documents* : galerie avec aperçus et état de chacun.
  - *Un document* : le document affiché en grand à côté des questions, une question à la fois, en commençant
    par « Est-ce bien un justificatif de domicile ? ». Sur téléphone, le document reste accessible d'un geste.
  - *Informations* : ce qu'on sait de la société, rangé par thème, modifiable sur place.
- **Cabinet** : accueil avec les formalités et leur avancement ; création en étapes courtes ; page de suivi
  rassurante ; page à part quand on attend sa réponse.
- **Client** : une question par écran, progression visible, photo prise au téléphone, reprise possible, vraie
  page de fin. Aussi soigné que les meilleurs parcours d'inscription bancaires.
- **Connexion, invitation, erreurs, pages vides, chargements** : dessinés avec le même soin.
- **Page d'accueil publique** : propose-la dans les maquettes. Aucun faux témoignage, chiffre ni logo.

Règles d'expérience :

- Écris en français courant. Boutons qui disent ce qui va se passer. Pas de paragraphe d'explication.
- Après chaque action : ce qui s'est passé, puis la suite.
- Une erreur de manipulation doit être difficile à faire et facile à annuler.
- Le détail technique (règles, taux de confiance, provenance) reste accessible, jamais au premier plan.
- Pensé séparément pour téléphone et ordinateur. J'utilise surtout mon téléphone.

Direction graphique :

- Garde l'identité validée : vert forêt `#183D34`, accent `#BDE6A3`, fond `#F4F7F3`, surfaces `#FFFFFF`, texte
  `#192E29`. Tu peux l'enrichir de nuances, pas la remplacer.
- Construis un vrai système : typographie de caractère hébergée avec le site, échelle de tailles, espacements,
  icônes cohérentes, composants, mouvements discrets.
- Niveau visé : les meilleurs logiciels professionnels actuels. Élégant, calme, précis. Évite le tableau de bord
  générique, les cartes toutes identiques et les pastilles partout.
- Contrastes lisibles, clavier, zones de toucher confortables, respect du « mouvement réduit ».

## Ce qu'il ne faut pas casser

- **Garde** le moteur métier (`src/lib/engine`), la lecture (`src/lib/lecture`), la base, les droits et la
  sécurité. Tu peux ajouter ce qu'il faut pour l'affichage. Dis-moi avant toute modification de la base.
- Rien n'est demandé au client ou au cabinet sans validation d'une personne de l'équipe.
- Une information non reconnue vaut mieux qu'une information fausse acceptée automatiquement.
- Aucun statut simulé, aucun nombre inventé, aucun document demandé trop tôt.
- Le cabinet et le client ne voient ni les doutes, ni les règles, ni le journal. Le client ne revoit ni ses
  documents ni ses réponses.
- Un seul lien valable par client, 30 jours, affiché une seule fois. Il garde le même à chaque demande.
- Règles non validées par l'expert-comptable : signalées comme provisoires à l'équipe.
- IA externe désactivée. Aucun e-mail réel, aucune facturation pour l'instant.
- N'écris jamais de test dans le projet Supabase en ligne : `node essais/lancer.mjs`, sur la base locale, avec
  nettoyage. Ne modifie ni ne supprime aucune donnée en ligne, ni les comptes de test, ni mon dossier
  LG-2026-00167. Le journal d'audit reste intact.
- Ne touche à aucun autre projet GitHub, Supabase ou Vercel. Ne supprime aucun déploiement. N'affiche jamais
  de secret et ne m'en demande pas dans la conversation.

## Méthode

1. **Regarde l'existant** : lance l'application sur la base locale et parcours-la dans les quatre rôles, sur
   téléphone et ordinateur. Pas de long audit à me rendre.
2. **Maquettes** : montre-moi en images, téléphone et ordinateur, une direction graphique aboutie sur six
   écrans : accueil équipe, vue d'ensemble d'un dossier, un document à vérifier, préparation d'une demande,
   suivi côté cabinet, une question côté client. Ajoute la page d'accueil publique et le plan des pages.
   **Puis arrête-toi et attends mon accord.**
3. **Construction**, après mon accord : le système graphique, puis client, équipe, cabinet, supervision.
   Supprime les anciens écrans et le code devenu inutile.
4. **Vérification** : adapte les essais au nouveau parcours sans retirer de contrôle. Regarde toi-même chaque
   écran à 360, 390, 768 et 1440 pixels. Refais le scénario complet, dont ces cas : justificatif trop ancien,
   mauvais document envoyé, type mal choisi, deuxième demande au même client.
5. **Livraison** : tests locaux d'abord, puis un seul envoi vers GitHub, car chaque envoi crée un déploiement.
   Pas de pull request. Donne-moi le lien de prévisualisation et un parcours d'essai en cinq étapes maximum.

C'est réussi si quelqu'un qui n'a jamais vu Légalgo sait, sur chaque écran et en cinq secondes, où il est, ce
qu'il doit faire et ce qui se passera ensuite.
