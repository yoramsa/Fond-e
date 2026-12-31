# Avant d'ouvrir à un cabinet pilote

Rien ici n'est un avis juridique. Aucun texte définitif n'a été rédigé : ils doivent l'être, ou être validés, par un professionnel.

## 1. Décisions et validations qui bloquent

| Condition | Qui | État |
| --- | --- | --- |
| Règles métier et modèles juridiques validés (`docs/associe`) | Expert-comptable associé | En attente |
| Droit de rédiger les actes et de faire les formalités pour autrui, limites, assurance professionnelle | Avocat, associé | À vérifier |
| Mentions légales, conditions, confidentialité, contrat de sous-traitance | Avocat | À rédiger |
| Sauvegarde automatique et essai de restauration réel | Responsable technique | À faire (`sauvegarde-et-restauration.md`) |
| Offres d'hébergement : voir le point 4 | Responsable technique | Dépense à décider |
| Double authentification de l'équipe et de l'administration | Responsable technique | Faite en local, à mettre en ligne. Prévoir un second administrateur |
| Fin du mode essai des e-mails | Responsable technique | Demande une migration, voulue ainsi |

## 2. Textes à faire rédiger

| Texte | Où il doit se voir | Questions pour le professionnel |
| --- | --- | --- |
| Mentions légales | Pied de la page d'accueil | Société éditrice, responsable de publication, hébergeurs |
| Conditions de service avec le cabinet | À l'ouverture du compte | Mission exacte, délais, frais de tiers, responsabilité en cas de rejet du greffe, fin du contrat |
| Politique de confidentialité | Accueil, connexion, page du client | Qui est responsable du traitement : le cabinet, Légalgo ou les deux ? Fondement, durées, droits |
| Contrat de sous-traitance (RGPD, article 28) | Signé avec chaque cabinet | Instructions, sécurité, sous-traitants, sort des données à la fin |
| Information du client | Avant son premier dépôt | Pourquoi une pièce d'identité, qui la voit, combien de temps |
| Pouvoir donné à Légalgo | Signé dans le dossier | Modèle actuel provisoire |

## 3. Données personnelles traitées

| Donnée | Où | Vue par |
| --- | --- | --- |
| Identité, naissance, nationalité, adresse, filiation du président | Base, documents | Cabinet du dossier, équipe, administration |
| Pièce d'identité, justificatifs, attestation bancaire | Espace de fichiers privé | Cabinet du dossier, équipe, administration |
| Texte lu dans les documents | Base | Équipe, administration |
| E-mail du client, dates d'envoi | Base, Resend | Équipe, administration |
| Comptes : nom, e-mail | Service d'identité de Supabase | La personne, son cabinet, l'équipe |
| Journal d'audit, ineffaçable | Base | Administration |

La lecture des documents se fait dans le navigateur, sans intelligence artificielle extérieure.

**Sous-traitants** : Supabase (base, fichiers, comptes), Vercel (site), Resend (e-mails). Pour chacun : signer son contrat de
sous-traitance, vérifier le pays d'hébergement et les transferts hors de l'Union européenne.

**À décider, puis à développer.** Rien n'est effacé aujourd'hui, car aucune durée n'est fixée :
1. Durée de conservation d'un dossier terminé, d'un dossier abandonné, des pièces d'identité, du journal, des e-mails.
2. Qui peut demander un effacement, et ce que la loi oblige à garder malgré tout.
3. Ce que devient le journal d'audit : il cite les comptes et ne peut pas être modifié. Un compte se ferme, il ne s'efface pas.
4. La procédure en cas de fuite de données : qui prévient, sous quel délai.

## 4. Hébergement

- L'offre gratuite de Vercel est réservée à un usage non commercial : une offre payante est nécessaire dès qu'il y a un but commercial.
- L'offre gratuite de Supabase n'a pas de sauvegarde automatique et met en pause un projet inactif.
- Resend : vérifier le nombre d'e-mails par jour de l'offre choisie avant d'augmenter le plafond de Légalgo.

## 5. Prêt côté technique

- Mode essai : seules les adresses inscrites reçoivent un e-mail, et chacun porte `[ESSAI]`.
- Accès sur invitation seulement ; cabinets cloisonnés dans la base ; documents privés ; journal d'audit.
- Les pages légales ne sont pas créées : une page vide ou inventée tromperait le lecteur. Elles s'ajoutent dès que les textes existent.
