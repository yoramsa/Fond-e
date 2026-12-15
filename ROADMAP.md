# Feuille de route — Légalgo B2B

Statut à la fin de la mission initiale (voir `REPRISE_PROJET.md` pour le bilan détaillé de ce qui est fait/réel/simulé).

## Phase 0 (cette mission) — Fondations

1. Audit de l'existant — fait.
2. Documents de cadrage — fait.
3. Modèle de données multi-tenant + golden record + moteur de workflow + moteur de règles + import/documents + connecteurs simulés — fait (migrations 0004–0014).
4. Authentification et isolation des cabinets — fait.
5. Moteur de workflow persistant (7 étapes, SASU création) — fait pour le périmètre initial.
6. Tableau de bord professionnel — fait.
7. Vue détaillée du dossier (pilote automatique) — fait.
8. Importation sécurisée (`/cabinet/dossiers/importer`) — fait : détection de type réel (signature binaire), extraction ZIP bornée, dédoublonnage par empreinte, classification déterministe, dépôt en stockage privé. **OCR non implémenté** pour PDF/JPG/PNG (voir §Limites) ; extraction de texte réelle seulement pour DOCX/XLSX.
9. Dossier fictif ML-0001 — fait (`scripts/seed-ml0001.mjs`), avec les 3 anomalies volontaires du cahier des charges §19.
10. Premiers tests — fait dans la limite de cet environnement (voir §Limites : tests SQL/RLS exécutés sur Postgres local, pas sur une vraie stack Supabase ; tests TypeScript déterministes réellement exécutés avec le runner natif de Node).

## Limites connues de cette phase (à traiter ensuite)

- **Pas d'extraction automatique de champs dans la source unique** : l'import classe les pièces (quel type de document), mais ne remplit pas automatiquement `dossier_facts`/`associes` à partir de leur contenu (ça supposerait une extraction structurée fiable, hors périmètre sans OCR/IA cadrée). Un écran de saisie/validation manuelle existe désormais (`/cabinet/dossiers/[id]/informations`, lien « Modifier » depuis la fiche dossier) : le cabinet y saisit lui-même société/siège, capital et l'associé unique, ce qui relance les contrôles de conformité et le moteur de workflow (`lib/workflow/facts.ts`). Après un import réel via `/cabinet/dossiers/importer`, le workflow peut donc désormais avancer de bout en bout sans IA, sur un vrai dossier et pas seulement sur ML-0001. Reste hors périmètre : saisie de plusieurs associés (le formulaire ne couvre que la SASU à associé unique), et toute extraction automatique du contenu des pièces vers ces champs.
- **Détection de contradiction entre documents** : aucune règle ne compare le texte de deux pièces entre elles (ex. une adresse différente selon le document). Les contrôles de conformité (`lib/rules/checks.ts`) ne vérifient que la cohérence interne de la source de données unique déjà validée. La démonstration ML-0001 l'illustre honnêtement : la contradiction d'adresse entre le contrat de domiciliation et la fiche client n'est *pas* détectée automatiquement, seulement visible à la lecture des pièces ; la contradiction de capital, elle, *est* détectée, parce qu'elle a été reproduite comme une incohérence réelle dans la source unique (capital déclaré ≠ actions × valeur nominale).
- **OCR** : aucun moteur OCR n'est branché (aucune clé de service IA n'est configurée dans cet environnement). Un document image (JPG/PNG) ou PDF est stocké et marqué `ocr_requis`, sans extraction automatique de son texte. Prochaine étape : brancher un fournisseur (ex. Google Document AI, AWS Textract, ou un modèle Claude avec vision) derrière une interface d'abstraction dédiée, avec cadrage contractuel RGPD (section 18 du cahier des charges) avant tout envoi réel de document.
- **Connecteurs réels** (INPI Guichet unique, signature électronique, annonce légale, banque, facturation) : interfaces posées, aucun appel réseau réel. Prochaine étape : contractualiser chaque fournisseur, obtenir les accès API, remplacer un connecteur à la fois derrière l'abstraction existante sans changer le moteur de workflow.
- **Tests exécutés sur un Postgres local, pas une vraie stack Supabase** : Docker et la CLI Supabase ne sont pas disponibles dans cet environnement. Les tests RLS/multi-tenant (`supabase/tests/*.test.sql`, 27 assertions) ont été validés en recréant localement un stand-in minimal de `auth`/`storage` et un remplaçant de pgTAP — **pas la vraie stack**. Point important découvert en revalidant sur une base vraiment neuve (plutôt qu'une base déjà modifiée au fil des tests manuels) : deux bugs du stand-in local lui-même (une mauvaise définition de `auth.uid()`, RLS non activée sur `storage.objects`) masquaient un faux positif — corrigés, mais cela confirme qu'il faut rejouer la vraie suite via `supabase start && supabase test db` avant toute mise en production, ce stand-in n'étant qu'un filet de sécurité de développement.
- **Import et seed ML-0001 non exécutés de bout en bout contre un vrai backend** : `lib/import/processImport.ts`, l'action serveur de `/cabinet/dossiers/importer` et `scripts/seed-ml0001.mjs` appellent l'API Supabase (PostgREST + Storage + Auth Admin), indisponible dans ce sandbox. Ils sont validés par relecture, par `tsc`/`next build` sans erreur, et par les fonctions pures sous-jacentes (détection de type, classification, extraction de texte, extraction ZIP sécurisée) réellement unit-testées (62 tests). **À exécuter pour de vrai contre un projet Supabase avant la démonstration** : `npm run db:seed:ml0001`.
- **Purge RGPD automatique** (`pieces.purge_at`) : colonne existante, job de purge non construit.
- **Portail client** (section 16) : modèle de données prêt (le client voit déjà son dossier via les politiques RLS existantes), mais l'écran mobile dédié n'est pas construit dans le détail cette phase.
- **Extension aux autres formalités** (SAS, SARL, EURL, SCI, modifications statutaires, transferts de siège, changements de dirigeants, dissolutions, formalités annuelles) : l'architecture (`workflow_definitions` versionnées par `code`) est conçue pour accueillir un nouveau `code` par type de formalité sans changement de schéma — seules les données (étapes, tâches, règles) sont à ajouter.
- **Paiement cabinet (abonnement SaaS)** : hors périmètre de cette phase.
- **Style Tailwind** : écart assumé, voir `ARCHITECTURE.md §7` — décision à confirmer avec le client.

## Décisions à faire valider par le client avant la suite

- Confirmer l'écart Tailwind (§ci-dessus).
- Valider juridiquement la liste des règles du moteur de règles (non exhaustive, cahier des charges §10).
- Choisir le(s) fournisseur(s) pour OCR, signature électronique, annonce légale, avant intégration réelle.
- Prioriser pour la prochaine phase : (a) le portail client, (b) l'extension à la SAS/SARL (plusieurs associés), (c) le durcissement sécurité. (L'écran de saisie/validation de la source de données unique, priorité précédente, est fait — voir ci-dessus.)
