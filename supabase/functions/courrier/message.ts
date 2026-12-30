/**
 * Le texte des e-mails. Il dit quoi fournir et où, jamais ce qui a été lu ou répondu : tout ce qui est
 * confidentiel reste dans l'espace sécurisé. Aucune pièce jointe.
 */
export type Envoi = {
  id: string;
  essai: number;
  /** Mode essai : le message le dit, dans l'objet et en tête. */
  test: boolean;
  genre: "demande" | "relance" | "fin";
  destinataire: "client" | "cabinet";
  adresse: string;
  prenom: string;
  cabinet: string;
  /** Lien du client. Absent pour un cabinet, qui a son compte. */
  jeton: string | null;
  dossiers: { id: string; ref: string; nom: string; formalite: string; elements: string[] }[];
};

const sansSaut = (texte: string) => texte.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
const html = (texte: string) =>
  texte.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const nombre = (n: number) => (n > 1 ? `${n} éléments` : "un élément");

/** Les questions libres de l'équipe sont comptées, pas citées. */
function lister(elements: readonly string[]): string[] {
  const questions = elements.filter((element) => element.startsWith("Une question de l'équipe")).length;
  const autres = [...new Set(elements.filter((element) => !element.startsWith("Une question de l'équipe")).map(sansSaut))];
  return questions === 0 ? autres : [...autres, questions > 1 ? `${questions} questions de l'équipe, à lire en ligne` : "Une question de l'équipe, à lire en ligne"];
}

const MARQUE = "Message d'essai de Légalgo. Aucune formalité réelle n'est concernée.";
const paragraphe = (contenu: string, style = "") => `<p style="margin:0 0 16px;font:16px/1.55 Arial,sans-serif;color:#15261f;${style}">${contenu}</p>`;
const bouton = (label: string, lien: string) =>
  `<p style="margin:0 0 28px"><a href="${html(lien)}" style="display:inline-block;padding:14px 24px;background:#123c32;color:#ffffff;font:bold 16px Arial,sans-serif;text-decoration:none;border-radius:8px">${label}</a></p>`;
/** Le cadre commun à tous les e-mails. `contenu` est déjà en HTML. */
const encadrer = (sujet: string, test: boolean, contenu: string) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${html(sujet)}</title></head>
<body style="margin:0;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td>
${paragraphe("Légalgo", "font-size:20px;font-weight:bold;margin-bottom:28px")}
${test ? paragraphe(MARQUE, "font-size:14px;color:#5f3e00;background:#fbe6b8;padding:10px 14px;border-radius:8px") : ""}${contenu}
</td></tr></table></td></tr></table></body></html>`;

export type EnvoiCode = { id: string; test: boolean; adresse: string; prenom: string; cabinet: string; code: string };

/** Le code du portail. Il n'est pas dans l'objet, qui s'affiche sur un téléphone verrouillé. Aucun lien : rien à confondre avec un piège. */
export function composerCode({ test, prenom, cabinet: brut, code }: EnvoiCode) {
  const cabinet = sansSaut(brut);
  const sujet = `${test ? "[ESSAI] " : ""}Votre code pour ouvrir votre formalité`;
  const bonjour = `Bonjour${prenom ? ` ${sansSaut(prenom)}` : ""},`;
  const intro = "Voici votre code. Saisissez-le sur la page où vous l'avez demandé.";
  const fin = [
    "Il est valable 15 minutes. Si vous en demandez un autre, seul le dernier fonctionne.",
    "Ne le donnez à personne, même à quelqu'un qui dit travailler chez Légalgo ou dans votre cabinet.",
    "Vous n'avez rien demandé ? Ignorez ce message : sans ce code, votre formalité reste fermée.",
  ];
  const lisible = `${code.slice(0, 3)} ${code.slice(3)}`;
  return {
    sujet,
    texte: [...(test ? [MARQUE, ""] : []), bonjour, "", intro, "", lisible, "", ...fin, "", `Légalgo, pour le compte de ${cabinet}`].join("\n"),
    html: encadrer(sujet, test, `${paragraphe(html(bonjour))}${paragraphe(html(intro))}
${paragraphe(html(lisible), "font-size:34px;font-weight:bold;letter-spacing:4px;margin:24px 0 28px")}
${fin.map((ligne) => paragraphe(html(ligne), "font-size:14px;color:#4c5c54;margin-bottom:8px")).join("")}`),
    expediteur: `Légalgo, pour le compte de ${cabinet}`,
  };
}

export type EnvoiMotDePasse = { id: string; test: boolean; adresse: string };

/** Le lien pour choisir un nouveau mot de passe. Il ne dit rien du compte ni du cabinet. */
export function composerMotDePasse({ test }: EnvoiMotDePasse, lien: string) {
  const sujet = `${test ? "[ESSAI] " : ""}Votre nouveau mot de passe Légalgo`;
  const intro = "Vous avez demandé à choisir un nouveau mot de passe.";
  const fin = ["Ce lien est valable une heure et ne sert qu'une fois. Ne le transmettez à personne.", "Vous n'avez rien demandé ? Ignorez ce message : votre mot de passe ne change pas."];
  return {
    sujet,
    texte: [...(test ? [MARQUE, ""] : []), "Bonjour,", "", intro, "", `Choisir un mot de passe : ${lien}`, "", ...fin, "", "L'équipe Légalgo"].join("\n"),
    html: encadrer(sujet, test, `${paragraphe("Bonjour,")}${paragraphe(html(intro))}
${bouton("Choisir un mot de passe", lien)}
${fin.map((ligne) => paragraphe(html(ligne), "font-size:14px;color:#4c5c54;margin-bottom:8px")).join("")}`),
    expediteur: "Légalgo",
  };
}

/** La formalité est terminée. Les documents restent dans l'espace du cabinet : aucun n'est joint. */
function composerFin({ test, prenom, dossiers }: Envoi, site: string) {
  const [dossier] = dossiers;
  const nom = sansSaut(dossier!.nom);
  const sujet = `${test ? "[ESSAI] " : ""}${nom}, ${dossier!.ref} : la formalité est terminée`;
  const bonjour = `Bonjour${prenom ? ` ${sansSaut(prenom)}` : ""},`;
  const lignes = [`La formalité ${dossier!.ref} pour ${nom} est terminée.`, "Les documents officiels sont à télécharger dans votre espace Légalgo. Vous n'avez plus rien à faire."];
  const lien = `${site}/cabinet/dossiers/${dossier!.id}`;
  return {
    sujet,
    texte: [...(test ? [MARQUE, ""] : []), bonjour, "", ...lignes, "", `Voir les documents : ${lien}`, "", "L'équipe Légalgo"].join("\n"),
    html: encadrer(sujet, test, `${[bonjour, ...lignes].map((ligne) => paragraphe(html(ligne))).join("")}
${bouton("Voir les documents", lien)}`),
    expediteur: "Légalgo",
  };
}

export function composer(envoi: Envoi, site: string) {
  if (envoi.genre === "fin") return composerFin(envoi, site);
  const cabinet = sansSaut(envoi.cabinet);
  const client = envoi.destinataire === "client";
  const relance = envoi.genre === "relance";
  const dossiers = envoi.dossiers.map((dossier) => ({
    ...dossier,
    nom: sansSaut(dossier.nom),
    elements: lister(dossier.elements),
    lien: client ? `${site}/portail#${envoi.jeton}` : `${site}/cabinet/dossiers/${dossier.id}/repondre`,
  }));
  const total = envoi.dossiers.reduce((n, { elements }) => n + elements.length, 0);
  const seul = dossiers.length === 1 ? dossiers[0]! : null;

  const objet = client
    ? `${relance ? "Rappel : il manque encore" : "Il manque"} ${nombre(total)} pour votre formalité ${seul!.ref}`
    : seul
      ? `${relance ? "Rappel, " : ""}${seul.nom}, ${seul.ref} : ${nombre(total)} à nous donner`
      : `Rappel : ${dossiers.length} formalités attendent votre réponse`;
  const sujet = envoi.test ? `[ESSAI] ${objet}` : objet;
  const intro = client
    ? relance
      ? `Il nous manque encore ${nombre(total)} pour avancer sur votre formalité.`
      : `${cabinet} nous a confié votre formalité. Pour avancer, il nous manque ${nombre(total)}.`
    : seul
      ? `Pour avancer sur ${seul.nom}, il nous manque ${relance ? "encore " : ""}${nombre(total)}.`
      : "Ces formalités ne peuvent pas avancer sans votre réponse.";
  const action = client ? "Répondre en ligne" : "Répondre";
  const fin = client
    ? [
        "Vous n'avez pas de compte à créer. Déposez vos documents en ligne, ne les envoyez pas par e-mail.",
        "Ce lien est personnel : ne le transmettez à personne. À la première ouverture, un code vous sera envoyé à cette adresse.",
        `Une question ? Contactez ${cabinet}.`,
      ]
    : ["Vos documents se déposent en ligne, pas par e-mail."];
  const bonjour = `Bonjour${envoi.prenom ? ` ${sansSaut(envoi.prenom)}` : ""},`;

  const texte = [
    ...(envoi.test ? [MARQUE, ""] : []), bonjour, "", intro, "",
    ...dossiers.flatMap(({ nom, ref, elements, lien }) => [
      ...(seul ? [] : [`${nom} (${ref})`]),
      ...elements.map((element) => `- ${element}`), "", `${action} : ${lien}`, "",
    ]),
    ...fin, "", client ? `Légalgo, pour le compte de ${cabinet}` : "L'équipe Légalgo",
  ].join("\n");

  const corps = encadrer(sujet, envoi.test, `${paragraphe(html(bonjour))}${paragraphe(html(intro))}
${dossiers
  .map(
    ({ nom, ref, elements, lien }) => `${seul ? "" : paragraphe(`<b>${html(nom)}</b>, ${html(ref)}`, "margin-top:28px")}
<ul style="margin:0 0 22px;padding-left:20px;font:16px/1.7 Arial,sans-serif;color:#15261f">${elements.map((element) => `<li>${html(element)}</li>`).join("")}</ul>
${bouton(action, lien)}`
  )
  .join("")}
${fin.map((ligne) => paragraphe(html(ligne), "font-size:14px;color:#4c5c54;margin-bottom:8px")).join("")}`);

  return { sujet, texte, html: corps, expediteur: client ? `Légalgo, pour le compte de ${cabinet}` : "Légalgo" };
}
