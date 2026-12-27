/**
 * Modèles des documents préparés avec les statuts. Provisoires : rédigés par Légalgo, aucun professionnel ne les
 * a encore validés. Même écriture que `modele.ts`. Pour en changer un, modifier son texte et augmenter la version :
 * les validations déjà données tombent. `npm test` vérifie que le moteur relit chaque document sans erreur.
 */
export const VERSION_ACTES = 1;

const PROVISOIRE = "[provisoire] ~ Modèle provisoire, préparé par Légalgo à partir du dossier. Il doit encore être validé par un professionnel.";
const SOCIETE = `= {{denomination}}
= Société par actions simplifiée unipersonnelle en cours de constitution
= Au capital de {{capital}}
= Siège social : {{siege_adresse}}`;
const FAIT = "Fait à ……………………, le ……………………";

export const MODELES = {
  souscripteurs: `${PROVISOIRE}
! LISTE DES SOUSCRIPTEURS
${SOCIETE}

L'associé unique a souscrit la totalité des actions de la société.
Souscripteur : {{associe_nom_complet}}, {{associe_naissance}}, demeurant {{associe_adresse}}, de nationalité {{associe_nationalite}}
Nombre d'actions souscrites : {{nombre_actions}} actions de {{valeur_action}} chacune
Somme versée : {{montant_verse}}

${FAIT}
Certifié exact par {{associe_nom_complet}}, associé unique
Signature :
`,

  nomination: `${PROVISOIRE}
! ACTE DE NOMINATION DU PRÉSIDENT
= Décision de l'associé unique
${SOCIETE}

Je {{associe_soussigne}} {{associe_nom_complet}}, {{associe_naissance}}, demeurant {{associe_adresse}}, de nationalité {{associe_nationalite}}, associé unique de la société {{denomination}}, prends la décision suivante.

# 1. Nomination
Est nommé premier président de la société :
[personne] Président : {{president_nom_complet}}, {{president_naissance}}, demeurant {{president_adresse}}, de nationalité {{president_nationalite}}.
[societe] Président : {{presidente_nom}}, {{presidente_forme}} au capital de {{presidente_capital}}, dont le siège est {{presidente_siege}}, immatriculée au Registre du commerce et des sociétés {{du_rcs}} sous le numéro {{presidente_siren}}, représentée par {{presidente_representant}}, en qualité de {{presidente_qualite}}.
Cette nomination vaut pour la durée fixée par les statuts, soit {{duree_mandat}}.

# 2. Rémunération
Le président {{remuneration_president}}.

# 3. Acceptation
[personne] Le président accepte ses fonctions. Il déclare n'être atteint d'aucune incompatibilité ni d'aucune interdiction susceptibles d'empêcher sa nomination et l'exercice de ses fonctions.
[societe] La société nommée accepte ces fonctions par son représentant, qui déclare que ni elle ni lui ne sont atteints d'une incompatibilité ou d'une interdiction susceptible d'empêcher cette nomination et l'exercice de ces fonctions.

${FAIT}
{{associe_nom_complet}}, associé unique
Signature :
[personne] {{president_nom_complet}}, avec la mention « Bon pour acceptation des fonctions de président »
[societe] {{presidente_nom}}, représentée par {{presidente_representant}}, avec la mention « Bon pour acceptation des fonctions de président »
Signature :
`,

  non_condamnation: `${PROVISOIRE}
! DÉCLARATION DE NON-CONDAMNATION ET DE FILIATION

Je {{declarant_soussigne}} {{declarant_nom_complet}}, {{declarant_naissance}}, demeurant {{declarant_adresse}}, de nationalité {{declarant_nationalite}},
[personne] président de la société {{denomination}}, société par actions simplifiée unipersonnelle en cours de constitution, dont le siège est {{siege_adresse}},
[societe] agissant en qualité de {{presidente_qualite}} de la société {{presidente_nom}}, elle-même présidente de la société {{denomination}}, société par actions simplifiée unipersonnelle en cours de constitution, dont le siège est {{siege_adresse}},
déclare sur l'honneur, conformément à l'article A. 123-51 du Code de commerce, n'avoir fait l'objet d'aucune condamnation pénale ni de sanction civile ou administrative de nature à m'interdire de gérer, d'administrer ou de diriger une personne morale.

Je déclare également ma filiation :
Père : {{pere}}
Mère : {{mere}}

${FAIT}
{{declarant_nom_complet}}
Signature :
`,

  procuration: `${PROVISOIRE}
! PROCURATION

Je {{associe_soussigne}} {{associe_nom_complet}}, {{associe_naissance}}, demeurant {{associe_adresse}}, de nationalité {{associe_nationalite}}, associé unique de la société :
${SOCIETE}
donne pouvoir à {{formaliste_nom}}, {{formaliste_adresse}}, d'accomplir en mon nom et pour le compte de la société les formalités nécessaires à son immatriculation, et notamment :
- préparer, signer et déposer la demande d'immatriculation au guichet unique des formalités des entreprises ;
- joindre les pièces demandées et les certifier conformes ;
- recevoir les demandes du greffe et y répondre.
Cette procuration prend fin une fois la société immatriculée.

${FAIT}
{{associe_nom_complet}}, avec la mention « Bon pour pouvoir »
Signature :
`,

  // L'admission aux assemblées, le vote et la cession reprennent les articles 15 et 20 du modèle de statuts.
  annonce_legale: `${PROVISOIRE}
! AVIS DE CONSTITUTION
Par acte sous seing privé en date du {{date_statuts}}, il a été constitué une société présentant les caractéristiques suivantes :
Dénomination : {{denomination}}
[sigle] Sigle : {{sigle}}
Forme : société par actions simplifiée unipersonnelle
Capital : {{capital}}
Siège social : {{siege_adresse}}
Objet : {{objet}}
Durée : 99 ans à compter de son immatriculation
[personne] Président : {{president_nom_complet}}, demeurant {{president_adresse}}
[societe] Président : {{presidente_nom}}, {{presidente_forme}} au capital de {{presidente_capital}}, dont le siège est {{presidente_siege}}, immatriculée au RCS {{du_rcs}} sous le numéro {{presidente_siren}}, représentée par {{presidente_representant}}, {{presidente_qualite}}
Admission aux assemblées et droit de vote : tout associé participe aux décisions collectives et dispose d'autant de voix que d'actions
Cession des actions : libre
La société sera immatriculée au Registre du commerce et des sociétés {{du_tribunal}}.
`,
} as const;
