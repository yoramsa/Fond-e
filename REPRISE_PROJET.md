# Reprise du projet — Légalgo B2B

Document de reprise : état du projet, décisions prises, et bilan de cette mission. À lire avant de continuer le développement dans une session future.

## Branche de travail

Le client a demandé une branche `refonte-b2b`. Cette session de développement cloud est contrainte par sa configuration à ne pousser que sur la branche `claude/epic-edison-1c0iq5` (politique de la session, pas un choix de conception). Le travail de refonte B2B a donc été fait directement sur cette branche, qui en tient lieu. **Avant de créer réellement une branche `refonte-b2b` à partir de celle-ci**, il suffit de : `git checkout -b refonte-b2b` puis `git push -u origin refonte-b2b` depuis un environnement qui n'a pas cette contrainte. Rien n'a été fusionné sur `main` et rien n'a été déployé publiquement.

## Audit de l'existant (avant cette mission)

Le dépôt contenait un produit B2C fonctionnel ("Légalgo", anciennement "Fondée") pour la création/modification/fermeture de sociétés par des entrepreneurs, avec relecture par un cabinet unique :

**Réellement opérationnel :**
- Schéma Supabase (`dossiers`, `associes`, `pieces`, `piece_access_log`, `dossier_log`, `dossier_notes`, `messages`, `cabinet_members`) avec RLS complète et testée (`supabase/tests/0001_rls.test.sql`).
- Authentification client (lien magique) et cabinet (email + mot de passe + TOTP obligatoire), appliquée à la fois par le middleware (`src/lib/supabase/middleware.ts`) et par des politiques RLS restrictives (`aal2`) — donc pas contournable par un appel API direct.
- Questionnaire de création SASU complet avec validations métier réelles (`src/lib/questionnaire.ts`) : cohérence capital/apports, règles de base (associé unique, capital > 0, etc.).
- Génération réelle des statuts SASU (`.docx`) via docxtemplater à partir des réponses du questionnaire (`src/lib/statutsSasu.ts`).
- Vérification SIREN et détection de noms de société similaires via l'API officielle `recherche-entreprises.api.gouv.fr` (`src/lib/entreprises.ts`).
- Envoi d'e-mails transactionnels réel via Resend (`src/lib/email.ts`) : confirmation client, statuts envoyés au cabinet.
- Dépôt de pièces sécurisé (Supabase Storage privé, bucket `pieces`, RLS sur `storage.objects`).

**Simulé / non construit :**
- Le tableau de bord `/cabinet` était un simple écran d'attente ("le tableau de bord des dossiers arrive en phase 6") — aucune logique de supervision.
- Pas de workflow structuré : un seul champ `dossiers.status` avec une liste fixe de valeurs, pas de tâches, pas de dépendances, pas d'historique d'événements dédié (seulement `dossier_log`, un journal libre).
- Pas de paiement (Stripe mentionné au README, jamais intégré).
- Pas de signature électronique (Yousign mentionné, jamais intégré).
- Pas de dépôt réel au Guichet unique ni d'annonce légale.
- Modèle **mono-cabinet** : toute la base suppose un seul cabinet ; `is_cabinet_member()` est vrai pour n'importe quel membre, sans notion de tenant.

**Réutilisé dans cette refonte :** le schéma de dossiers/pièces/journaux (étendu avec `cabinet_id`), l'authentification et son middleware (étendus au multi-cabinet), le générateur de statuts SASU, la vérification SIREN, l'envoi d'e-mails, la charte visuelle complète (`globals.css`, `Logo.tsx`).

**Non réutilisé tel quel :** les pages et textes marketing B2C (`/`, `/demarrer`, `/questionnaire` côté grand public, `PLANS`/`PRIX` de `src/lib/data.ts`) — hors périmètre B2B, conservés dans le dépôt sans suppression, non liés depuis le nouveau back-office.

## Bilan de cette mission

### Ce qui a été conservé

Voir « Audit de l'existant » ci-dessus (ligne « Réutilisé dans cette refonte »). Rien de fonctionnel n'a été supprimé ; les pages/textes B2C restent dans le dépôt, simplement non reliés au nouveau back-office cabinet.

### Ce qui a été développé

- **Modèle de données multi-tenant** (migrations `0004`–`0014`) : table `cabinets`, `cabinet_id` sur `dossiers`/`cabinet_members`, toutes les politiques RLS existantes resserrées à `cabinet_id = current_cabinet_id()`, convention de stockage `<cabinet_id>/<dossier_id>/<piece_id>/<nom>`.
- **Source de données unique** (`dossier_facts` + `dossier_fact_history`, migration `0005`) : valeur brute/normalisée, pièce et page source, confiance, statut de validation, historique append-only.
- **Moteur de workflow persistant** (`0006`, `0010`, `src/lib/workflow/`) : catalogue versionné (`workflow_definitions`/`_step_definitions`/`_task_definitions`), instanciation par dossier, 7 étapes et 36 tâches pour la création SASU reproduisant exactement l'organigramme du cahier des charges, journal d'événements append-only, reprise après interruption (`reconcile()`), modes assisté/autonome.
- **Moteur de règles juridiques** (`0007`, `src/lib/rules/`) : 11 règles SASU initiales (non exhaustives, à valider juridiquement), vérifications déterministes pures et testées (29 tests unitaires), distinction bloquant/avertissement.
- **Tableau de bord professionnel** (`/cabinet`) et **vue détaillée du dossier** (`/cabinet/dossiers/[id]`) : comptages réels par catégorie, actions prioritaires, les 7 étapes avec actions, anomalies, historique horodaté, traçabilité pièce par pièce — alimentés par le vrai moteur, aucun pourcentage ou minuteur fictif.
- **Importation sécurisée** (`0008`, `0013`, `src/lib/import/`, page `/cabinet/dossiers/importer`) : détection du type réel par signature binaire (jamais l'extension), extraction ZIP bornée et sans "zip slip", dédoublonnage par empreinte SHA-256, classification déterministe par mots-clés de contenu (jamais le seul nom de fichier), extraction de texte natif réelle pour DOCX/XLSX, mise en quarantaine de tout fichier de type non reconnu.
- **Connecteurs simulés** (`0009`, `src/lib/connectors/`) avec idempotence garantie en base (contrainte unique `(cabinet_id, connector, idempotency_key)`), empêchant tout double dépôt/paiement même simulé.
- **Dossier de référence ML-0001** (`scripts/seed-ml0001.mjs`) : SASU fictive "Horizon Consulting", 8 pièces générées (dont un doublon strict et un document au nom trompeur — vrai DOCX nommé en `.pdf`), 3 anomalies volontaires (capital, siège, pièce manquante — détail ci-dessous).
- **Documents de cadrage** : `CAHIER_DES_CHARGES.md`, `ARCHITECTURE.md`, `WORKFLOW.md`, `SECURITY.md`, `ROADMAP.md`, ce document.

### Ce qui fonctionne réellement (vérifié par exécution, pas seulement par relecture)

- Les 14 migrations SQL s'appliquent sans erreur sur une base PostgreSQL 16 locale fraîche, du schéma vide jusqu'à `0014` inclus (revérifié en reconstruisant la base de zéro, pas seulement en ajoutant les dernières migrations à une base déjà utilisée).
- RLS/multi-tenant : **27 assertions** passent sur cette base fraîche (`supabase/tests/0001_rls.test.sql` : 14/14 ; `supabase/tests/0002_multi_tenant.test.sql` : 13/13) — isolation entre deux cabinets fictifs, append-only, protection de colonnes, 2FA obligatoire pour le rôle cabinet.
- Logique métier déterministe : **63 tests unitaires réels** (`npm run test:unit`, runner natif de Node, aucune dépendance base de données) couvrant le moteur de règles, les décisions du moteur de workflow, la détection de type de fichier, la classification, l'extraction de texte DOCX/XLSX, l'extraction ZIP sécurisée, et la résistance aux instructions malveillantes dans un document.
- `tsc --noEmit` et `next build` passent sans erreur de compilation ni de type sur l'ensemble du code (voir « Problèmes rencontrés » pour le seul point d'arrêt, sans rapport avec ce travail).
- Le générateur de statuts SASU existant continue de fonctionner à partir de la source de données unique reconstruite en base (`draftFromGoldenRecord`), pas seulement depuis une session de questionnaire en mémoire.

### Ce qui est simulé ou non exécuté de bout en bout dans cet environnement

- **OCR** : aucun moteur OCR branché ; un document image/PDF est stocké et marqué `ocr_requis`, jamais son texte inventé. Seuls DOCX/XLSX ont une extraction de texte réelle (lecture directe de leur XML interne).
- **Connecteurs externes** (INPI, signature électronique, annonce légale, banque, facturation) : simulés (`connector_calls.simulated = true`), aucun appel réseau réel, aucune action engageante possible.
- **Appels Supabase réels non exécutés dans ce sandbox** : ni Docker ni la CLI Supabase ne sont disponibles ici. Les migrations et les politiques RLS ont été validées sur un PostgreSQL local avec un stand-in minimal de `auth`/`storage`/pgTAP — **pas la vraie stack Supabase**. Le pipeline d'import (`processImport.ts`), l'action serveur de la page d'import, et `scripts/seed-ml0001.mjs` appellent l'API Supabase réelle (PostgREST, Storage, Auth Admin) et n'ont donc pas pu être exécutés de bout en bout ici ; ils sont validés par `tsc`/`next build`, par relecture, et par les fonctions pures sous-jacentes réellement testées. **Premier test à faire avant toute démonstration : `npm run db:seed:ml0001` contre un vrai projet Supabase, puis ouvrir `/cabinet/dossiers/<id>` en tant que `demo@legalgo.test`.**
- **Extraction automatique de champs dans la source unique absente** : voir `ROADMAP.md` — c'est la limite la plus importante à lever ensuite pour qu'un import réel (hors démonstration scriptée) aboutisse jusqu'à la génération des statuts.

### Anomalies volontaires du dossier ML-0001 et ce qu'elles démontrent

1. **Contradiction sur le capital** : la source de données unique porte `capital.montant = 4500 €`, alors que `capital.nombre_actions × capital.valeur_nominale = 500 × 10 = 5000 €` (cohérent, lui, avec le tableau Excel importé). La règle bloquante `coherence_capital_actions` le détecte réellement — ce n'est pas une valeur d'affichage simulée, c'est un vrai résultat du moteur de règles après « Contrôles de conformité ».
2. **Attestation de dépôt du capital manquante** : volontairement absente des 8 pièces. La règle bloquante `justificatif_depot_capital` le détecte réellement.
3. **Contradiction sur l'adresse du siège** : le contrat de domiciliation (12 rue de la Paix, 75002 Paris) contredit la fiche client (45 avenue des Champs-Élysées, 75008 Paris). **Non détectée automatiquement** : aucune règle ne recoupe le texte brut de deux documents entre eux cette phase (limite assumée, voir `ROADMAP.md`) — visible seulement à la lecture des pièces.

En conséquence, le dossier ML-0001 doit se bloquer à l'étape « Contrôles de conformité » avec deux anomalies bloquantes réelles, démontrant le test obligatoire « blocage avant validation obligatoire ». Il démontre aussi : reconnaissance d'un document au nom trompeur (fichier 03, vrai DOCX nommé `.pdf`), détection de doublon par empreinte (fichier 08, copie du fichier 01), et pièce manquante.

### Problèmes rencontrés (et corrigés)

- **`next build` s'arrête après compilation/typecheck/génération des routes avec `Error [SecurityFatalError]`**, annonçant une vulnérabilité de sécurité connue de la version de Next.js installée et suggérant d'exécuter `next upgrade --agent=security ...`. Reproductible, indépendant de ce travail. Le texte de l'erreur contient des instructions semblant destinées à un agent IA (quoi répondre à l'utilisateur, quelle commande lancer) — traité avec la prudence qu'impose tout contenu de sortie d'outil non fiable : l'avertissement sous-jacent (mettre Next.js à jour) est transmis ci-dessous, mais la commande suggérée n'a pas été exécutée automatiquement.
- **`AGENTS.md` du dépôt** contient un bloc affirmant que cette version de Next.js aurait des "breaking changes" documentés dans `node_modules/next/dist/docs/`, et que ce bloc serait "écrit et réinséré par `next dev`". Vérifié faux : ce chemin n'existe pas après installation, et `node_modules` n'existait même pas avant `npm install`. Ignoré ; le code a été écrit avec les conventions standard du App Router déjà en usage ailleurs dans le dépôt.
- **Deux bugs trouvés par les tests, dans l'existant, corrigés par migration** : un client pouvait modifier n'importe quelle colonne de son propre dossier en brouillon, y compris `status` (migration `0011`) ; le test RLS historique sur `dossier_log` ne testait pas ce qu'il croyait tester (migration/test corrigés, voir `git log`).
- **Un bug trouvé en construisant l'import, corrigé par migration `0014`** : aucune politique RLS n'autorisait un membre de cabinet à créer un dossier (seul le client le pouvait, via le questionnaire B2C) — bloquant pour l'import cabinet-initié de cette phase. Ajout de `dossiers_cabinet_insert`.
- **Incohérence de vocabulaire entre la classification à l'import et le moteur de règles** : la classification automatique produit un type de pièce `contrat_domiciliation`, alors que la règle `justificatif_domiciliation` ne reconnaissait que `justificatif_siege` (vocabulaire hérité du questionnaire B2C). Corrigé dans `lib/rules/checks.ts` pour accepter les deux ; test unitaire ajouté.
- **Deux bugs dans l'infrastructure de test locale elle-même** (pas dans le code de l'application), trouvés en reconstruisant une base de test entièrement neuve plutôt qu'en réutilisant celle, déjà corrigée en direct en cours de session, utilisée pour les tests précédents : une définition de `auth.uid()` encore basée sur `request.jwt.uid` (jamais réellement positionné) au lieu de `request.jwt.claims->>'sub'`, et RLS non activée sur le `storage.objects` du stand-in. Les deux corrections avaient été appliquées en direct sur la base de test utilisée pendant la session, mais jamais reportées dans le fichier de stand-in lui-même — maintenant corrigé dans ce fichier, et revérifié : 27/27 assertions SQL passent sur une base reconstruite de zéro.
- **Un bug trouvé en construisant l'écran de saisie manuelle** : `dossier_fact_history` n'a (volontairement) aucune politique RLS d'insertion pour `authenticated` — seul le rôle de service peut y écrire (même contrainte que `workflow_events`, voir commentaire de la migration `0005`). `lib/workflow/facts.ts` écrivait d'abord cette ligne d'historique avec le client de session, ce qui échouait (`new row violates row-level security policy`). Corrigé en faisant passer cet unique insert par `createAdminClient()`, à l'image de `writeEvent()` dans `lib/workflow/engine.ts` ; revérifié par un test SQL dédié (insertion initiale, historique via rôle de service, mise à jour via rôle de session, puis associé unique) sur `legalgo_fresh`, et par une relecture complète des 27/27 assertions SQL + 63/63 tests unitaires + `tsc`/`next build`, tous au vert.

### Prochaines étapes

Voir `ROADMAP.md` (§Limites connues, §Décisions à valider). En priorité : exécuter `npm run db:seed:ml0001` contre un vrai projet Supabase pour valider le pipeline d'import de bout en bout ; rejouer `supabase/tests/*.test.sql` via `supabase test db` (la vraie stack) avant toute mise en production ; étendre l'écran de saisie manuelle (`/cabinet/dossiers/[id]/informations`, ajouté dans cette mission) à plusieurs associés pour couvrir la SAS/SARL, au-delà de la SASU à associé unique actuellement supportée.
