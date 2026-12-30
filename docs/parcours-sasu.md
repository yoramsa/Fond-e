# Création de SASU : documents et étapes à valider

À relire avec l'expert-comptable. Les sept étapes viennent de l'organigramme original.
Rien ici n'a encore été validé par un professionnel.

L'état détaillé de chaque élément est dans `etat-des-etapes.md`.

| Étape de l'organigramme | Responsable | Ce qui la termine dans Légalgo |
|---|---|---|
| 1. Ouverture et collecte | Cabinet, client | Lettre de mission signée, pièces et réponses reçues, plus aucun doute |
| 2. Audit et rédaction | Légalgo | Projet de statuts rédigé, relu et rangé |
| 3. Validation et dépôt du capital | Cabinet, client | Accord sur le texte exact, attestation de dépôt des fonds, liste des souscripteurs |
| 4. Finalisation et signatures | Légalgo | Statuts signés comparés au texte accepté, déclaration, pouvoir |
| 5. Publicité et dépôt INPI | Légalgo | Attestation de parution, pièces réunies, référence et preuve du dépôt |
| 6. Instruction du greffe | Greffe, Légalgo | Demandes du greffe traitées (48 heures), acceptation, Kbis |
| 7. Livraison | Légalgo | Statuts enregistrés, justificatif des bénéficiaires si nécessaire, remise au cabinet |

La signature, l'annonce et le dépôt se font hors de Légalgo : l'équipe y note l'envoi, la référence et la preuve.
La facturation reste hors de Légalgo et ne bloque pas la clôture.

## Règles provisoires choisies au lot 2

- La lettre de mission bloque la fin de l'étape 1. Pour changer d'étape : `LETTRE_DE_MISSION_OBLIGATOIRE`, dans `src/lib/engine/formalites.ts`.
- Un seul accord sur les statuts suffit, du cabinet ou du client. L'équipe peut noter un accord reçu ailleurs, en disant de qui et comment.
- Le pouvoir est toujours exigé, puisque Légalgo dépose la formalité.
- Le cabinet prend son Kbis dès qu'il arrive. Le dossier ne se clôt que lorsque tout est réuni.
- Un dossier clos ne change plus. Il se rouvre avec un motif.

## Questions pour l'expert-comptable

1. La lettre de mission signée est-elle obligatoire pour ouvrir le dossier, ou seulement avant le dépôt ?
2. Le pouvoir du mandataire est-il systématique, comme aujourd'hui, ou conditionnel ?
3. Si le siège est chez un tiers, faut-il demander une attestation d'hébergement et la pièce d'identité de l'hébergeant ?
4. Quelle ancienneté maximale accepter pour un justificatif de domicile ? Légalgo applique trois mois.
5. Quels documents conditionnels manquent (président étranger, activité réglementée, apport en nature, conjoint) ?
6. Qui obtient l'attestation de dépôt des fonds : le client, le cabinet ou Légalgo ?
7. Le justificatif des bénéficiaires effectifs est-il toujours à remettre ? L'équipe le décide aujourd'hui dossier par dossier.
8. L'accord d'un seul, cabinet ou client, suffit-il pour les statuts ?

## Informations à demander au client

Légalgo prépare ces questions, mais elles restent provisoires : une personne de l'équipe valide chaque
demande tant que l'expert-comptable n'a pas confirmé la liste.

| Information | Déjà connue si… |
|---|---|
| Dénomination, sigle éventuel | saisie à la création du dossier |
| Activité exercée | jamais |
| Adresse du siège et type d'occupation | lue sur le justificatif du siège |
| Montant du capital, nombre d'actions, part versée | jamais |
| Nature des apports (argent, biens) | jamais |
| Président : l'associé ou une autre personne | jamais |
| Noms et prénoms des parents du président | jamais |
| Situation matrimoniale | jamais |
| Date de clôture du premier exercice | jamais |
| Régime fiscal, TVA | jamais ; demandé au cabinet, à confirmer |
| Rémunération du président | jamais ; demandé au cabinet, à confirmer |
