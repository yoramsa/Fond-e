# Phase 3 : communication avec le client (proposition)

Rien n'est encore développé. Ce document est à valider avant de commencer.

## Le parcours

1. **Légalgo constate ce qui manque.** Seulement ce qui est nécessaire maintenant : un document « à venir » ou « à préciser » n'est jamais demandé.
2. **Légalgo prépare une seule demande groupée**, en français simple.
3. **Le cabinet relit et envoie.** Il peut modifier ou retirer un élément.
4. **Le client reçoit un e-mail** avec un lien personnel. Il répond depuis son téléphone, sans créer de compte : il photographie ses documents et remplit les informations manquantes.
5. **Légalgo lit les documents reçus** avec le moteur actuel. Si une pièce est illisible ou expirée, le client le voit tout de suite.
6. **Le dossier reprend.** Ce qui est clair avance, ce qui est douteux va au cabinet.
7. **Légalgo relance** si le client ne répond pas, puis prévient le cabinet.

## Les états, sans fausse annonce

| État | Qui agit |
|---|---|
| Demande préparée | Cabinet : relire et envoyer |
| Envoi en cours, ou envoi échoué | Légalgo réessaie ; après échec, cabinet |
| Envoyée | Client |
| Remise à la messagerie du client | Client |
| Adresse refusée | Cabinet : corriger l'adresse |
| Réponse partielle | Client, seulement pour ce qui manque encore |
| Réponse à vérifier | Cabinet |
| Complète | Légalgo |

« Envoyée » ne s'affiche qu'après confirmation du service d'e-mail. L'ouverture de l'e-mail n'est pas suivie.

## Supervision humaine

- Aucun premier envoi sans accord du cabinet.
- Une réponse du client est une **déclaration**, jamais une preuve. Si elle contredit un document, une personne tranche.
- Une information incertaine n'est jamais acceptée automatiquement : même règle que pour la lecture.
- Le cabinet peut suspendre les relances d'un dossier à tout moment.
- La supervision voit tous les envois, échecs et réponses, avec leurs détails techniques. Les cabinets voient l'état de la demande, pas le journal.
- Aucune IA : les réponses passent par un formulaire, donc rien n'est à interpréter.

## Sécurité

- Lien personnel à un seul dossier, impossible à deviner, limité dans le temps, révocable ; seule son empreinte est enregistrée.
- La page client n'affiche ni les documents déjà déposés, ni les informations lues dedans. Un lien transféré par erreur ne révèle que la liste des éléments demandés.
- Aucune pièce en pièce jointe : la CNIL juge la messagerie rarement sûre pour transmettre des données personnelles ([fiche CNIL](https://www.cnil.fr/fr/securite-securiser-les-echanges-avec-dautres-organismes)).
- Fichiers envoyés vers le stockage privé actuel, avec une autorisation temporaire par fichier.
- Séparation des cabinets vérifiée comme en phase 2, plus les liens expirés, révoqués, modifiés ou réutilisés.
- **Garde-fou d'essai :** tant que vous ne l'avez pas levé, les e-mails ne partent que vers une liste d'adresses autorisées. Les dossiers de démonstration ne peuvent écrire à personne.

## Incidents prévus

| Incident | Comportement |
|---|---|
| Double clic, coupure pendant l'envoi | Un seul e-mail part |
| Service d'e-mail indisponible | Nouvel essai, puis alerte au cabinet |
| Document reçu juste avant une relance | La relance est recalculée ou annulée |
| Coupure pendant le dépôt sur téléphone | Reprise sans doublon, réponses conservées |
| Deux personnes ouvrent le même lien | Pas d'écrasement silencieux |
| Le besoin change après l'envoi | L'élément devenu inutile disparaît de la page client |

## Technique

- **Moteur :** module indépendant de l'interface, qui calcule la demande à partir de l'évaluation existante. Une autre formalité n'ajoute que ses informations et documents.
- **Informations attendues :** nouveau registre, versionné et visible dans la console comme les règles actuelles. Contenu : [parcours-sasu.md](parcours-sasu.md).
- **Base :** demandes, éléments demandés, envois, liens d'accès, réponses. Le journal reste inaltérable et reçoit un nouvel auteur : le client.
- **Envoi :** Resend. Les confirmations de remise et de refus arrivent par notification signée ([événements](https://resend.com/docs/webhooks/event-types)).
- **Relances :** planificateur de Supabase, déjà installé sur le projet.
- **Réponse directe par e-mail :** Resend sait recevoir des messages ([documentation](https://resend.com/docs/dashboard/receiving/introduction)), mais il faudrait interpréter du texte libre. Proposé plus tard ; d'ici là, l'e-mail invite à utiliser le lien.

## Ordre de réalisation

1. Demande préparée et relue par le cabinet, sans envoi.
2. Page client : informations et documents, lecture, reprise du dossier.
3. Envoi réel vers les seules adresses autorisées, suivi de remise.
4. Relances, alertes et supervision.

Chaque partie est testée sur ordinateur et smartphone. Une prévisualisation est livrée à la fin, puis arrêt pour validation.

## Ce qui bloque

- **Domaine d'envoi :** Resend n'a pas de domaine vérifié pour Légalgo. Les parties 1 et 2 peuvent avancer sans lui, pas la partie 3.
- **Adresse publique :** la prévisualisation est protégée, un vrai client ne peut pas l'ouvrir. Il faudra une adresse publique avant tout essai avec un client.
- **Liste des informations et documents :** à valider avec l'expert-comptable.
