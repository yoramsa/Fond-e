# Cahier des charges — Légalgo B2B (refonte stratégique)

Synthèse structurée du besoin exprimé par le client (brief du 2026-12-15), servant de référence pendant le développement. En cas de doute sur une formulation, le brief original fait foi ; ce document l'organise et y ajoute les décisions techniques prises en conséquence (renvois vers `ARCHITECTURE.md`, `WORKFLOW.md`, `SECURITY.md`).

## 1. Positionnement

Légalgo n'est plus un service B2C pour entrepreneurs, mais un SaaS B2B pour cabinets d'expertise comptable français : un formaliste juridique digital qui prend en charge le travail administratif et juridique répétitif.

> « Le comptable importe. Légalgo travaille. Le comptable supervise. »

Objectif produit : un collaborateur digital qui travaille *pour* le comptable, pas un outil de plus qui lui donne du travail.

## 2. Conservation du projet existant

- Branche de travail : voir `REPRISE_PROJET.md §Branche` (contrainte de session documentée).
- Audit complet réalisé : voir `REPRISE_PROJET.md §Audit`.
- Version actuellement en ligne préservée : aucune suppression, aucun déploiement sans autorisation explicite du client ; aucune fusion vers `main` sans autorisation.

## 3. Identité visuelle

Identité Légalgo exclusivement (Mazaly Digital = prestataire technique, jamais la marque du produit). Charte reprise de l'existant : bleu nuit (`--ink: #0f1b3d`), jaune (`--hi: #ffe066`), rouge (`--red: #c9261f`), fonds clairs et lavande (`--bg: #edf0f8`, `--tint: #e3eaff`, `--peri: #c7d0ff`), typographie et logo existants (`src/components/Logo.tsx`). Interface premium, originale, non générique ; priorité desktop avec excellente adaptation mobile.

## 4. Périmètre fonctionnel initial

SASU française classique : associé unique personne physique, également président, apports en numéraire, activité non réglementée. Architecture extensible (sans développement immédiat) vers : SAS, SARL, EURL, SCI, modifications statutaires, transferts de siège, changements de dirigeants, dissolutions/liquidations, formalités annuelles. Voir `ARCHITECTURE.md §4` pour le mécanisme d'extension (workflows versionnés par code).

## 5. Workflow en 7 étapes

Détail complet dans `WORKFLOW.md`. Résumé des étapes : (1) Ouverture et collecte, (2) Audit et rédaction, (3) Validation et dépôt du capital, (4) Finalisation et signatures, (5) Publicité et dépôt INPI, (6) Instruction et régularisation, (7) Livraison et facturation. Chaque étape a tâches, dépendances, conditions d'entrée/sortie, événements persistants.

## 6. Architecture technique

Next.js, TypeScript, Supabase (PostgreSQL, Auth, Storage privé), Vercel, multi-tenant, moteur de workflow persistant, tâches asynchrones, reprise après interruption, connecteurs externes modulaires, abstraction fournisseurs IA. Détail et écarts assumés : `ARCHITECTURE.md`.

## 7. Six modules intelligents

| Module | Rôle | Statut cette phase |
|---|---|---|
| Collecteur | classification documentaire, extraction, doublons | implémenté (déterministe) |
| Auditeur | contrôles, incohérences, pièces manquantes, règles juridiques | implémenté (moteur de règles) |
| Rédacteur | actes à partir de modèles versionnés | implémenté pour les statuts SASU (existant, étendu) |
| Coordinateur | demandes clients, relances, validations, signatures | modèle de données posé, UI minimale |
| Formaliste | annonces légales, formalités, intégrations externes | interfaces simulées |
| Superviseur | suivi, incidents, régularisations, reprise automatique | implémenté (réconciliation du workflow) |

Tous les modules lisent/écrivent la même source de données (`dossier_facts`). Les traitements déterministes sont privilégiés ; l'IA ne décide jamais seule d'un point juridique ni n'invente une information manquante.

## 8. Importation intelligente

Formats : PDF, JPG, PNG, DOCX, XLSX, ZIP. Glisser-déposer, import multiple, extraction sécurisée d'archive, vérification du type réel, détection de doublons (hash), classification indépendante du nom de fichier, extraction du texte (pour les formats textuels ; OCR non implémenté cette phase, voir `ROADMAP.md`), détection des documents illisibles/manquants, contrôle croisé, quarantaine des fichiers suspects. Contenu des fichiers traité comme donnée non fiable (`SECURITY.md §5`).

## 9. Source de données unique

`dossier_facts` : valeur brute, valeur normalisée, document source, page source, confiance, statut de validation, historique. Une donnée validée alimente tous les documents concernés ; toute modification déclenche une analyse d'impact (réévaluation des règles concernées) ; un document signé n'est jamais modifié silencieusement.

## 10. Moteur de règles juridiques

Catalogue versionné (`legal_rules`), indépendant de l'IA. Règles initiales SASU (non exhaustives, à valider juridiquement) : associé unique, capital ≥ 1 €, libération ≥ 50 % des apports en numéraire à la constitution, cohérence capital/actions, président désigné, cohérence des identités, justificatif de domiciliation, justificatif de dépôt du capital, statuts signés avant publication, attestation de parution avant dépôt, informations du bénéficiaire effectif disponibles. Gravités : bloquant / avertissement / recommandation.

## 11. Tableau de bord professionnel

Console de supervision : dossiers actifs, avançant automatiquement, en attente client, à valider, en instruction, à régulariser, terminés. Mise en avant : bouton « Importer un dossier », actions prioritaires, dossiers bloqués, activité réelle du système, prochaines échéances, tâches réalisées automatiquement. Pas de statistiques superflues.

## 12. Pilote automatique (fonctionnalité signature)

Visualisation de ce que Légalgo a fait / traite / attend / va faire ensuite, documents préparés, anomalies, validations nécessaires, historique horodaté. Deux modes : assisté (le comptable déclenche) et autonome (Légalgo avance seul jusqu'à validation obligatoire ou dépendance externe). Correspond à de vrais événements du moteur (`workflow_events`) — aucun pourcentage ou activité simulés.

## 13. Vue détaillée du dossier

Structurée autour des 7 étapes : situation actuelle, prochaine action, informations société, pièces, actes générés, anomalies, échanges clients, validations, formalités externes, historique. Provenance d'une information accessible en un clic.

## 14. Résolution des anomalies

Pour chaque anomalie : problème, documents concernés, informations contradictoires, conséquences, correction proposée, action nécessaire. Après résolution : recalcul des règles et reprise automatique du workflow si les conditions sont réunies. Jamais de recommencement intégral du dossier.

## 15. Validation des actes

Consultation des documents générés, informations utilisées et leurs sources, clauses à vérifier, comparaison de versions, approbation ou demande de correction, traçabilité de chaque validation. Modèles juridiques versionnés, validés professionnellement avant usage réel.

## 16. Portail client

Espace sécurisé mobile : suivi du dossier, transmission de pièce manquante, confirmation d'information, consultation des documents autorisés, demandes de signature. Personnalisation visuelle par cabinet. Jamais les notes internes ni les informations d'un autre client. Modèle de données prêt cette phase ; UI dédiée en phase suivante (`ROADMAP.md`).

## 17. Connecteurs externes (simulés cette phase)

INPI Guichet unique, signature électronique, annonces légales, partenaires bancaires, e-mails/notifications (Resend — réel), facturation, récupération des documents définitifs. Gestion des erreurs, reprise automatique, idempotence, prévention des doubles dépôts/paiements, vérification des événements externes, autorisations explicites pour les actions engageantes. Aucun endpoint ni capacité API inventés. Aucun dépôt, paiement, envoi externe ou signature réel pendant le développement.

## 18. Sécurité et confidentialité

Détail complet : `SECURITY.md`. Isolation stricte entre cabinets, RLS Supabase, permissions côté serveur, rôles, stockage privé, liens temporaires, journal d'audit, validation des fichiers, protection contre les injections, limitation des requêtes, gestion des secrets, chiffrement (TLS + chiffrement au repos Supabase), politique de conservation, préparation RGPD. Aucune pièce d'identité dans les logs techniques. Aucun document sensible transmis à un fournisseur IA sans cadre contractuel (aucun envoi de ce type n'existe dans le code).

## 19. Dossier de référence ML-0001

Horizon Consulting, SASU, Thomas Martin (associé et président, personnage fictif), capital 5 000 €, capital libéré 2 500 €, 500 actions de 10 €, conseil informatique, siège Paris, durée 99 ans, clôture 31 décembre. Huit fichiers de démonstration avec incohérences volontaires (adresse du siège, capital, attestation de dépôt manquante). Détail : `REPRISE_PROJET.md §ML-0001`.

## 20. Tests obligatoires

Liste complète dans le brief original ; couverture réalisée cette phase listée dans `REPRISE_PROJET.md §Tests`.

## 21. Première mission

Voir `ROADMAP.md §Phase 0` pour le détail de ce qui a été livré dans cette mission, et `REPRISE_PROJET.md` pour le bilan précis demandé (conservé / développé / réel / simulé / tests / problèmes / prochaines étapes).
