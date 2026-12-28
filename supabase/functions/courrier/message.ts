/**
 * Le texte des e-mails. Il dit quoi fournir et où, jamais ce qui a été lu ou répondu : tout ce qui est
 * confidentiel reste dans l'espace sécurisé. Aucune pièce jointe.
 */
export type Envoi = {
  id: string;
  essai: number;
  /** Mode essai : le message le dit, dans l'objet et en tête. */
  test: boolean;
  genre: "demande" | "relance";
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

export function composer(envoi: Envoi, site: string) {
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
  const marque = "Message d'essai de Légalgo. Aucune formalité réelle n'est concernée.";
  const intro = client
    ? relance
      ? `Il nous manque encore ${nombre(total)} pour avancer sur votre formalité.`
      : `${cabinet} nous a confié votre formalité. Pour avancer, il nous manque ${nombre(total)}.`
    : seul
      ? `Pour avancer sur ${seul.nom}, il nous manque ${relance ? "encore " : ""}${nombre(total)}.`
      : "Ces formalités ne peuvent pas avancer sans votre réponse.";
  const bouton = client ? "Répondre en ligne" : "Répondre";
  const fin = client
    ? [
        "Vous n'avez pas de compte à créer. Déposez vos documents en ligne, ne les envoyez pas par e-mail.",
        "Ce lien est personnel : ne le transmettez à personne.",
        `Une question ? Contactez ${cabinet}.`,
      ]
    : ["Vos documents se déposent en ligne, pas par e-mail."];
  const bonjour = `Bonjour${envoi.prenom ? ` ${sansSaut(envoi.prenom)}` : ""},`;

  const texte = [
    ...(envoi.test ? [marque, ""] : []), bonjour, "", intro, "",
    ...dossiers.flatMap(({ nom, ref, elements, lien }) => [
      ...(seul ? [] : [`${nom} (${ref})`]),
      ...elements.map((element) => `- ${element}`), "", `${bouton} : ${lien}`, "",
    ]),
    ...fin, "", client ? `Légalgo, pour le compte de ${cabinet}` : "L'équipe Légalgo",
  ].join("\n");

  const paragraphe = (contenu: string, style = "") => `<p style="margin:0 0 16px;font:16px/1.55 Arial,sans-serif;color:#15261f;${style}">${contenu}</p>`;
  const corps = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${html(sujet)}</title></head>
<body style="margin:0;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td>
${paragraphe("Légalgo", "font-size:20px;font-weight:bold;margin-bottom:28px")}
${envoi.test ? paragraphe(marque, "font-size:14px;color:#5f3e00;background:#fbe6b8;padding:10px 14px;border-radius:8px") : ""}${paragraphe(html(bonjour))}${paragraphe(html(intro))}
${dossiers
  .map(
    ({ nom, ref, elements, lien }) => `${seul ? "" : paragraphe(`<b>${html(nom)}</b>, ${html(ref)}`, "margin-top:28px")}
<ul style="margin:0 0 22px;padding-left:20px;font:16px/1.7 Arial,sans-serif;color:#15261f">${elements.map((element) => `<li>${html(element)}</li>`).join("")}</ul>
<p style="margin:0 0 28px"><a href="${html(lien)}" style="display:inline-block;padding:14px 24px;background:#123c32;color:#ffffff;font:bold 16px Arial,sans-serif;text-decoration:none;border-radius:8px">${bouton}</a></p>`
  )
  .join("")}
${fin.map((ligne) => paragraphe(html(ligne), "font-size:14px;color:#4c5c54;margin-bottom:8px")).join("")}
</td></tr></table></td></tr></table></body></html>`;

  return { sujet, texte, html: corps, expediteur: client ? `Légalgo, pour le compte de ${cabinet}` : "Légalgo" };
}
