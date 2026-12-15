# Workflow métier — création de SASU

Ce document détaille le moteur de workflow persistant pour le périmètre initial (SASU, création, associé unique personne physique, apports en numéraire, activité non réglementée), conformément à l'organigramme du client (cahier des charges §5).

Chaque étape a : des tâches, des dépendances, une condition d'entrée, une condition de sortie, et génère des événements persistants (`workflow_events`). Rien n'est représenté uniquement en mémoire côté client.

## Modèle

- `workflow_definitions` : une définition versionnée (`code = 'creation_sasu'`, `version`).
- `workflow_step_definitions` : les 7 étapes, ordonnées, avec condition d'entrée/sortie en données (expression simple évaluée par le moteur, pas du code dispersé).
- `workflow_task_definitions` : les tâches de chaque étape, avec `kind` (`auto` exécutée par le moteur, `validation_humaine` bloquante, `attente_externe` dépend d'un événement externe) et leurs dépendances (`depends_on`, tableau de codes de tâches).
- `dossier_workflow_steps` / `dossier_tasks` : l'instanciation pour un dossier donné, avec `status` (`a_faire`, `en_cours`, `bloquee`, `terminee`, `echec`) et horodatage.
- `workflow_events` : append-only, une ligne par transition (`task_code`, `from_status`, `to_status`, `actor` (`system`/`user`/`client`/`connector`), `detail`, `created_at`).

## Les 7 étapes

### Étape 1 — Ouverture et collecte
Tâches : import du dossier client · vérification de la lettre de mission signée · collecte et classement des pièces · identification des documents manquants.
Entrée : dossier créé (import initial reçu, même désorganisé). Sortie : lettre de mission vérifiée **et** liste des pièces manquantes établie (peut être vide).

### Étape 2 — Audit et rédaction
Tâches : extraction des informations · vérification de la cohérence · contrôles de conformité (moteur de règles) · préparation du projet de statuts · préparation des actes complémentaires.
Dépend de : étape 1 terminée. Entrée : pièces classées. Sortie : aucune règle bloquante active **et** projet de statuts généré.

### Étape 3 — Validation et dépôt du capital
Tâches : validation des statuts par les personnes habilitées (validation humaine, bloquante) · suivi de l'ouverture du compte · suivi du dépôt du capital · réception et contrôle de l'attestation de dépôt des fonds.
Dépend de : étape 2 terminée. Entrée : statuts validés par le cabinet. Sortie : attestation de dépôt des fonds reçue et contrôlée.

### Étape 4 — Finalisation et signatures
Tâches : mise au net des statuts définitifs · gestion des dates · préparation des signatures électroniques · préparation du pouvoir du mandataire · contrôle des signatures.
Dépend de : étape 3 terminée. Sortie : statuts signés (connecteur signature — simulé cette phase).

### Étape 5 — Publicité et dépôt INPI
Tâches : préparation de l'annonce légale · publication via un partenaire (simulé) · récupération de l'attestation de parution (simulé) · préparation de la formalité Guichet unique · préparation de la déclaration des bénéficiaires effectifs · autorisation de dépôt et paiement (validation humaine, bloquante — aucun dépôt/paiement réel) · transmission du dossier (simulé).
Sortie : dossier transmis (accusé de réception simulé reçu).

### Étape 6 — Instruction et régularisation
Tâches : suivi de l'instruction du greffe (simulé) · détection des demandes de pièces · analyse des motifs de rejet · préparation des corrections · nouvelle soumission après validation si nécessaire.
Particularité : boucle possible (régularisation → nouvelle soumission → nouvelle instruction). Objectif de régularisation sous 48 h **lorsque les dépendances externes le permettent** — mesuré, pas simulé (horodatage réel entre `demande_pieces_recue` et `correction_soumise`).
Sortie : immatriculation obtenue (Kbis simulé disponible).

### Étape 7 — Livraison et facturation
Tâches : récupération du Kbis (simulé) · récupération des justificatifs bénéficiaires effectifs · livraison des statuts et documents définitifs · constitution du dossier juridique final · archivage · facturation (simulée).
Sortie : dossier clos.

## Reprise après interruption et recalcul

- Chaque tâche automatique est **idempotente** : `runTask(dossierTaskId)` peut être rappelée sans dupliquer d'effet (vérifie l'état courant avant d'agir, journalise un seul événement par transition réelle).
- Une tâche `en_cours` depuis plus d'un seuil (ex. une tentative n'a jamais écrit d'événement de fin) est considérée interrompue et reprise au prochain accès (tableau de bord ou vue dossier), pas automatiquement "terminée" par défaut.
- Toute modification d'un `dossier_fact` validé déclenche une réévaluation des règles concernées (`legal_rules` dont la condition référence ce champ) et, si plus aucune règle bloquante n'est active, une tentative de reprise des tâches en attente dont la condition d'entrée est désormais remplie.

## Modes assisté / autonome

- **Assisté** : chaque tâche `auto` nécessite un déclenchement explicite du comptable (bouton "Lancer").
- **Autonome** : les tâches `auto` dont toutes les dépendances sont satisfaites s'exécutent dès que leur condition d'entrée est vraie (à la prochaine réconciliation), jusqu'à une tâche `validation_humaine` ou `attente_externe`.
- Le mode est un champ par dossier (`dossiers.workflow_mode`), modifiable par le cabinet à tout moment ; un passage en autonome ne rejoue jamais une tâche déjà `terminee`.
