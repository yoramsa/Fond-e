# E-mails et relances

État : en service, en mode essai. Le code du client (0023) est en ligne depuis le 29 décembre 2026.

## Principe

1. L'équipe valide une demande. Dans la même transaction, la base prépare l'e-mail et le lien (`communications`).
2. La base appelle la fonction `supabase/functions/courrier`, qui prend l'e-mail, le compose et le remet au prestataire.
3. Le prestataire accepte : le délai de la première relance commence à cet instant, jamais avant.
4. Ses événements (remis, refusé, indésirable) sont signés, enregistrés une seule fois, et acceptés dans n'importe quel ordre.
5. À l'échéance, une relance part sur ce qui manque encore. Après la dernière, l'équipe est alertée.

Vercel n'intervient pas. La base ne cherche que les échéances passées, une fois par heure et seulement si les envois sont en
service ; toutes les cinq minutes seulement s'il reste un envoi à finir.

Le cabinet reçoit aussi un e-mail à la clôture (migration 0026) : la formalité est terminée, ses documents sont à télécharger. Aucune
pièce jointe, aucune relance, rien si le dossier est rouvert avant l'envoi. S'il n'arrive pas, l'équipe le voit sur le dossier et copie le
message ; la liste des incidents de la supervision, elle, ne le montre pas. Le mot de passe oublié passe par la même fonction.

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

## Le mode essai

Actif dès la migration. Aucun écran ni aucune fonction ne le retire : l'ouvrir à de vrais clients demandera une migration.

1. La base n'accepte que les adresses de la liste (20 au plus), vide au départ. L'administration seule la change.
2. La fonction d'envoi vérifie une seconde liste, dans ses propres réglages (`COURRIER_DESTINATAIRES`).
3. Le plafond du jour (10 au départ) compte chaque nouvel e-mail. Au-delà, le reste attend le prochain jour ouvré.
4. Chaque e-mail porte `[ESSAI]` dans son objet et une phrase en tête.

Une adresse absente de la liste ne reçoit rien : l'équipe en est prévenue sur le dossier.

## Le code du client

Le lien seul s'ouvre chez n'importe qui le reçoit. Avant d'afficher le dossier, la page demande donc un code envoyé à l'adresse du client.

| Règle | Valeur |
| --- | --- |
| Envoi | Sur un geste du client, à toute heure, jamais à la simple ouverture du lien |
| Durée | 15 minutes, 5 essais |
| Nouveau code | Après 1 minute ; il annule le précédent. 5 par heure et 10 par jour pour un lien |
| Navigateur | Le code ne vaut que là où il a été demandé. Ce navigateur est ensuite reconnu tant que le lien vaut |
| Conservé | Ni le code, ni le secret du navigateur : une graine et une empreinte. Rien dans le journal |
| Envois suspendus | Aucun code ne part. Les navigateurs déjà reconnus continuent |
| Mode manuel | Aucun e-mail n'est possible : le lien suffit |

Le mode essai et ses deux listes s'appliquent. Le plafond du jour aussi, compté à part. Un envoi refusé est dit au client et
signalé à l'équipe. Un envoi douteux n'est jamais refait seul : le client demande un autre code.
La limite : une personne qui a aussi accès à la boîte e-mail du client peut ouvrir le dossier.

## Resend

`resend.ts` appelle directement l'API, sans dépendance. Chaque envoi porte son identifiant comme clé d'idempotence.

| Réponse | Suite |
| --- | --- |
| Acceptée | Envoyé, les délais commencent |
| Pas de réponse, 5xx, 409 | En doute : nouvel essai avec la même clé pendant 23 heures, puis une personne décide |
| 429, trop vite | Nouvel essai plus tard |
| 429, quota épuisé | Toute la file attend le prochain jour ouvré |
| 401, 403 | Clé ou domaine en cause : nouveaux essais, puis alerte. L'adresse n'est pas accusée |
| Autre 4xx | Refusé, alerte |

Un webhook reçoit les événements de tout le compte Resend. Seuls ceux qui portent notre étiquette `communication` sont
traités ; les autres sont ignorés sans être enregistrés. Le suivi des ouvertures et des clics doit rester désactivé : il
ferait passer le lien confidentiel par une redirection.

## Changer de prestataire

Écrire un adaptateur conforme à `prestataire.ts` (envoyer, lire un événement, durée pendant laquelle un doublon est reconnu) et
le choisir dans `index.ts`. Rien d'autre ne change. `simulateur.ts` refuse de fonctionner ailleurs que sur cette machine.

## Réglages de la fonction

Dans les secrets des fonctions Supabase, jamais dans le dépôt : `COURRIER_PRESTATAIRE` (`resend` ou `simulateur`, aucun choix par
défaut), `RESEND_LEGALGO`, `COURRIER_SECRET_EVENEMENTS`, `COURRIER_SECRET` (le même que `legalgo_courrier` dans le coffre),
`COURRIER_SITE`, `COURRIER_EXPEDITEUR`, `COURRIER_DESTINATAIRES` (adresses, ou `tous` au lancement), `COURRIER_REPONSES` (facultatif).

## Mise en service

Chaque étape demande l'accord du responsable.

1. Sauvegarder la base et les fichiers.
2. Appliquer `0022_communications.sql`. Le site d'avant continue de fonctionner. Retour possible : `supabase/retour/avant_0022.sql`.
3. Mettre en production la version de `developpement` depuis Vercel, en un seul déploiement. Les poussées ne publient rien : `developpement` est à `false` dans `vercel.json`.
4. Vérifier le domaine d'envoi dans Resend, créer une clé réservée à Légalgo, limitée à l'envoi et à ce domaine.
5. Publier la fonction `courrier` sans vérification de session (elle vérifie ses propres signatures), avec ses réglages.
6. Créer dans le coffre `legalgo_courrier` et `legalgo_courrier_url`.
7. Supervision, Journal technique : inscrire les adresses d'essai, puis « Mettre en service ». Les demandes antérieures ne
   déclenchent aucun e-mail.

### Ajouter le code du client (0023)

Dans cet ordre, sans pause entre 3 et 4, pour qu'aucune page ne casse :

1. Sauvegarder la base.
2. Mettre le site en production, en un seul déploiement. Il fonctionne aussi avec la base d'avant.
3. Appliquer `0023_code_client.sql`. Tous les navigateurs devront demander un code, même ceux qui avaient déjà ouvert un lien.
4. Publier la fonction `courrier`.

Retour possible : `supabase/retour/avant_0023.sql`, puis la fonction, puis le site d'avant.
