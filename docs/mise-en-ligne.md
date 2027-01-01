# Mettre en ligne la V1

Fait le 31 décembre 2026, avec l'accord du responsable : base à 0027, site `c05e6ad`. Reste l'étape 7 et les vérifications avec de vrais comptes (étape 8).
Depuis le 1er janvier 2027 : base à 0028, site `3962a67` (voir `suivi.md`). Pour tout défaire, commencer par `avant_0028.sql`.
Le retour en arrière ci-dessous remet la base à 0023, le site et la fonction à `2e33e81`.

## Ce qui change

| | |
| --- | --- |
| Base | `0024_parcours_complet`, `0025_comptes`, `0026_annonce_de_fin`, `0027_double_authentification`, dans cet ordre |
| Fonction | `courrier` : mot de passe oublié et e-mail de fin |
| Site | un seul déploiement de `developpement` |
| Supabase | vérifier que les codes par application (« TOTP ») sont permis dans Authentication ; ils le sont d'office |
| Réglages | aucun nouveau secret. Le mode essai reste actif |

## Ordre

Choisir un moment sans utilisateur. Avoir déjà une application de codes sur son téléphone.
Entre 3 et 6, l'ancien site tourne avec la nouvelle base : quelques minutes, sans rien y saisir. L'équipe
et l'administration n'y voient plus rien : c'est voulu, l'ancien site ne sait pas demander leur code.

1. Relever l'état : nombre de dossiers, documents, cabinets, comptes, demandes, et empreinte du journal d'audit.
2. Sauvegarder la base, puis vérifier la copie table par table. **Sans copie vérifiée, on s'arrête.**
3. Suspendre les envois (Supervision, Journal technique).
4. Appliquer les quatre migrations. En cas d'erreur, une migration ne laisse rien derrière elle.
5. Publier la fonction `courrier`, sans vérification de session.
6. Déployer le site.
7. Installer aussitôt le téléphone de chaque membre de l'équipe et de l'administration : tant que ce n'est pas fait, le mot de passe suffit à
   installer le téléphone de quelqu'un d'autre.
8. Vérifier : `/api/sante`, connexion de chaque rôle, le vrai dossier, un document, le lien client actuel ; les relevés de l'étape 1 doivent être identiques.
9. Reprendre les envois.

## À savoir

- Le vrai dossier déjà ouvert peut redemander la lettre de mission signée, et la comparaison de statuts déjà signés. Rien n'y est effacé.
- Les personnes déjà inscrites deviennent responsables de leur cabinet : c'est déjà leur rôle dans la base.
- Le mot de passe oublié n'écrit qu'aux adresses autorisées tant que le mode essai est actif.

## Revenir en arrière

Suspendre les envois, remettre le site précédent dans Vercel, publier l'ancienne fonction, puis lancer dans cet ordre
`avant_0027.sql`, `avant_0026.sql`, `avant_0025.sql`, `avant_0024.sql`. Lire l'en-tête de chacun : ce qui a été saisi avec les nouvelles fonctions
(dépôts, clôtures, versions, invitations de collaborateurs) est perdu, les dossiers et documents restent.
