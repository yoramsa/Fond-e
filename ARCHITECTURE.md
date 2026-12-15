# Architecture — Légalgo B2B

Ce document décrit l'architecture technique retenue pour la refonte B2B de Légalgo (formaliste juridique digital pour cabinets d'expertise comptable). Il complète `CAHIER_DES_CHARGES.md` (le besoin) et `WORKFLOW.md` (le moteur métier).

## 1. Principes directeurs

- **Aucun traitement ne doit dépendre d'un process serveur éphémère.** Un dossier avance même si personne n'a de navigateur ouvert : toute étape du workflow est un enregistrement en base (pas une variable en mémoire), et une tâche en cours peut reprendre après un redémarrage.
- **Déterminisme d'abord.** Les contrôles de cohérence et les règles juridiques sont du code/SQL vérifiable, pas des appels IA. L'IA est cantonnée à la classification documentaire, l'extraction de champs, et l'aide à la rédaction — jamais à la décision juridique finale.
- **Multi-tenant strict.** Chaque cabinet (`cabinets`) est isolé des autres par Row Level Security ; aucune requête applicative ne doit avoir à "filtrer" un cabinet — la base l'impose.
- **Traçabilité totale.** Toute donnée extraite garde sa source (document, page, confiance) ; toute action humaine ou automatique est journalisée (append-only, déjà en place côté `dossier_log` / `piece_access_log`, étendu ci-dessous).
- **Connecteurs externes = interfaces, pas d'implémentation réelle engageante** pendant cette phase (section 17 du cahier des charges) : signatures, dépôts, paiements, annonces légales sont *simulés* et clairement marqués comme tels en base et dans l'UI.

## 2. Stack

Conservée et étendue depuis l'existant, rien n'est réécrit sans raison :

| Couche | Choix | Statut |
|---|---|---|
| Framework | Next.js 16 (App Router), TypeScript | existant, conservé |
| Base de données | Supabase PostgreSQL | existant, schéma étendu |
| Auth | Supabase Auth (lien magique client, email+mdp+TOTP cabinet) | existant, étendu au multi-cabinet |
| Stockage | Supabase Storage (bucket privé `pieces`) | existant, conventions de chemin étendues |
| Styles | CSS natif avec tokens (`globals.css`), pas de Tailwind actuellement | **écart avec le cahier des charges** (qui mentionne Tailwind) — voir §7 |
| Génération de documents | docxtemplater + PizZip, gabarits `.docx` versionnés sur disque | existant, étendu (versionnage explicite en base) |
| E-mail | Resend | existant, conservé |
| Déploiement | Vercel | existant, conservé |

## 3. Multi-tenant

Nouvelle table `cabinets` (un cabinet comptable = un tenant). `cabinet_members.cabinet_id` et `dossiers.cabinet_id` (et toutes les tables qui en découlent) référencent ce tenant. Toutes les politiques RLS existantes, qui testaient uniquement `is_cabinet_member()` (donc "tout cabinet voit tout"), sont remplacées par des politiques scoping sur `cabinet_id = current_cabinet_id()`. Voir `SECURITY.md` pour le détail des politiques (dont une politique d'insertion cabinet ajoutée en migration `0014`, nécessaire à l'import cabinet-initié et absente de la refonte initiale — voir `REPRISE_PROJET.md`).

Les clients finaux (`client_id`) restent rattachés à un dossier, donc indirectement à un cabinet unique ; un client ne peut pas être mélangé entre deux cabinets sur le même dossier.

## 4. Moteur de workflow persistant

Voir `WORKFLOW.md` pour le détail des 7 étapes. Résumé technique :

- `workflow_definitions` / `workflow_step_definitions` / `workflow_task_definitions` : le *modèle* versionné des étapes et tâches (données, pas du code) — permet de faire évoluer le workflow sans migration de schéma à chaque changement de contenu.
- `dossier_workflow_steps` / `dossier_tasks` : l'*instance* par dossier, avec statut, dépendances, conditions d'entrée/sortie, horodatage.
- `workflow_events` : journal persistant append-only de chaque transition (démarrage de tâche, complétion, échec, reprise) — c'est la source de vérité du "pilote automatique" (section 12), jamais une barre de progression simulée.
- Exécution : une tâche automatique passe par une fonction serveur idempotente (`runTask(dossierTaskId)`), appelée soit par une action utilisateur (mode assisté), soit par un endpoint de reprise appelé à intervalle régulier ou déclenché par un événement (mode autonome). Comme il n'y a pas de worker de fond permanent dans ce dépôt, la reprise après interruption fonctionne par **réconciliation à la demande** : à chaque chargement du tableau de bord ou du dossier, le serveur vérifie les tâches `en_cours`/`a_relancer` dont les dépendances sont maintenant satisfaites et les fait avancer — ce n'est donc jamais une simple variable React qui "fait semblant" d'avancer.

## 5. Moteur de règles juridiques

Table `legal_rules` (catalogue versionné, indépendant du code applicatif) + `dossier_rule_results` (résultat de l'évaluation pour un dossier donné, avec gravité bloquant/avertissement/recommandation). Les règles de la section 10 sont chargées en données (migration de seed), pas en `if` dispersés dans le code. Un évaluateur unique (`lib/rules/engine.ts`) lit les règles actives et les applique sur la source de données unique du dossier (`dossier_facts`, voir §6). Voir `CAHIER_DES_CHARGES.md §10`.

## 6. Source de données unique (golden record)

Table `dossier_facts` : une ligne par champ métier (ex. `siege.adresse`, `capital.montant`) avec : valeur brute, valeur normalisée, document source, page source, niveau de confiance, statut de validation, et `dossier_fact_history` pour l'historique de modification (append-only). Une donnée validée alimente tous les documents générés (le générateur de statuts lit `dossier_facts`, jamais directement les documents importés). Toute modification déclenche un recalcul des règles concernées (`dossier_rule_results`) — voir `WORKFLOW.md §Reprise et recalcul`.

## 7. Écart assumé : Tailwind

Le cahier des charges mentionne Tailwind CSS, mais l'existant utilise des tokens CSS natifs déjà fidèles à la charte Légalgo (`globals.css`). Décision : **ne pas migrer vers Tailwind** pour cette première phase — réécrire tout le CSS existant sans bénéfice fonctionnel serait un risque et un coût sans rapport avec la valeur livrée. Les nouvelles pages B2B réutilisent et étendent les tokens existants (bleu nuit, jaune, rouge, lavande). Ce point est documenté pour une décision explicite du client, pas appliqué silencieusement.

## 8. Classification et extraction documentaire (sans IA cette phase)

Pas d'abstraction fournisseur IA branchée cette phase — **aucune clé API IA n'est configurée dans cet environnement**, donc aucun appel à un fournisseur externe n'est fait. Ce qui est réellement implémenté, entièrement déterministe, dans `lib/import/` :

- `detectType.ts` : type réel du fichier par signature binaire (jamais l'extension/le nom).
- `extractText.ts` : extraction de texte *native* (pas d'OCR) pour les conteneurs OOXML lisibles directement (DOCX, XLSX) en lisant leur XML interne.
- `classify.ts` : classification en catégorie métier par correspondance de mots-clés dans le texte extrait, avec repli de confiance faible sur le nom de fichier seulement si aucun contenu n'est exploitable.
- `safeExtractZip.ts` : extraction d'archive bornée (anti zip-bomb), `processImport.ts` : dédoublonnage par empreinte SHA-256.

L'OCR (image/PDF → texte) n'est pas implémenté : un tel document est stocké et marqué `ocr_requis`, jamais son contenu inventé. Si un fournisseur IA/OCR est branché plus tard, il devra s'insérer dans `extractText.ts` derrière la même interface (`{ text, method }`), sans changer `classify.ts` ni le reste du pipeline.

## 9. Connecteurs externes (simulés)

Table `connector_calls` : chaque appel "externe" (INPI Guichet unique, signature électronique, annonce légale, banque, facturation) est enregistré avec son statut, son idempotency key, et un indicateur `simulated = true`. Un connecteur simulé répond de façon déterministe (délai nul, statut "succès" après validation explicite d'un humain) mais **n'effectue jamais d'appel réseau réel** ni de dépôt/paiement réel. Voir `SECURITY.md §Connecteurs` pour la gestion des doubles dépôts/paiements et l'idempotence.

## 10. Organisation du code

```
src/
  app/
    cabinet/                      # back-office (multi-tenant)
      page.tsx                    # tableau de bord
      cabinet.css
      dossiers/[id]/page.tsx      # vue détaillée du dossier (pilote automatique)
      dossiers/[id]/actions.ts
      dossiers/importer/          # importation (création de dossier + dépôt de pièces)
        page.tsx
        ImportDropzone.tsx
        actions.ts
    # portail client (section 16) : non construit cette phase, voir ROADMAP.md
  lib/
    workflow/                     # moteur de workflow (définitions + exécution)
    rules/                        # moteur de règles juridiques
    facts/                        # catalogue des clés de la source de données unique
    import/                       # detectType, classify, extractText, safeExtractZip, processImport
    connectors/                   # connecteurs simulés (inpi, signature, annonce, banque, facturation)
supabase/migrations/
  0004_cabinets_multitenant.sql
  0005_dossier_facts.sql
  0006_workflow_engine.sql
  0007_legal_rules.sql
  0008_import_documents.sql
  0009_connectors.sql
  0010_seed_workflow_creation_sasu.sql
  0011_dossiers_client_column_protection.sql    # bug corrigé, trouvé par les tests (voir REPRISE_PROJET.md)
  0012_associes_identite_complete.sql
  0013_pieces_content_type_docx_xlsx.sql
  0014_dossiers_cabinet_insert.sql               # bug corrigé, trouvé en construisant l'import
scripts/
  seed-cabinet-admin.mjs
  seed-ml0001.mjs                 # dossier de référence ML-0001
```
