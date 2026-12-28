# E-mails et relances

État : développé et essayé en local. **Pas en service**, aucun prestataire réel n'est branché.

## Principe

1. L'équipe valide une demande. Dans la même transaction, la base prépare l'e-mail et le lien (`communications`).
2. La base appelle la fonction `supabase/functions/courrier`, qui prend l'e-mail, le compose et le remet au prestataire.
3. Le prestataire accepte : le délai de la première relance commence à cet instant, jamais avant.
4. Ses événements (remis, refusé, indésirable) sont signés, enregistrés une seule fois, et acceptés dans n'importe quel ordre.
5. À l'échéance, une relance part sur ce qui manque encore. Après la dernière, l'équipe est alertée.

Vercel n'intervient pas. La base ne cherche que les échéances passées, une fois par heure et seulement si les envois sont en
service ; toutes les cinq minutes seulement s'il reste un envoi à finir.

## Les états

| État | Veut dire |
| --- | --- |
| `preparee` | Dans la file |
| `en_cours` | Pris par la fonction, réponse du prestataire attendue |
| `envoyee` | Accepté par le prestataire |
| `remise` | Accepté par le serveur du destinataire. Ne dit pas qu'il a été lu |
| `echec` | Refusé |
| `incertaine` | Interrompu, et trop tard pour que le prestataire reconnaisse un doublon : une personne décide |
| `annulee` | Devenu inutile avant de partir |

Une réponse est un fait du dossier (`relances.repondue_le`), pas un état de l'e-mail.

## Ce qui arrête les relances

Tout est reçu, demande annulée, autorisation retirée, lien coupé, adresse refusée, réponse par e-mail signalée, pause (demande
ou dossier), interrupteur général. Un e-mail déjà remis au prestataire ne peut pas être rappelé ; son lien, lui, est suspendu.

## Qui règle quoi

| | Mettre en service | Suspendre, reprendre | Délais | Pauses, alertes | Adresse du client | Collaborateur destinataire |
| --- | --- | --- | --- | --- | --- | --- |
| Administration | oui | oui | oui | | | |
| Équipe | | oui | oui | oui | oui | oui |
| Cabinet | | | | | la sienne | le sien |

## Changer de prestataire

Écrire un adaptateur conforme à `prestataire.ts` (envoyer, lire un événement, durée pendant laquelle un doublon est reconnu) et
le choisir dans `index.ts`. Rien d'autre ne change. `simulateur.ts` refuse de fonctionner ailleurs que sur cette machine.

## Mise en service

Chaque étape demande l'accord du responsable.

1. Choisir le prestataire, le domaine et l'adresse publique du site. Écrire l'adaptateur et l'essayer.
2. Appliquer `0022_communications.sql`, puis publier le site. Retour possible : `supabase/retour/avant_0022.sql`.
3. Publier la fonction `courrier` sans vérification de session (elle vérifie ses propres signatures) avec ses variables.
4. Créer dans le coffre `legalgo_courrier` et `legalgo_courrier_url`.
5. Supervision, Journal technique : « Mettre en service ». Les demandes antérieures ne déclenchent aucun e-mail.
