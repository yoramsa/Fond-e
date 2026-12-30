/**
 * Le document Word à faire relire par l'expert-comptable : npm run document-associe
 * Documents, questions, contrôles et modèles viennent du registre du moteur, mot pour mot. Après un changement
 * de règle, on relance : le document ne peut pas dire autre chose que le logiciel.
 */
import { writeFileSync } from "node:fs";
import JSZip from "jszip";
import { formalite, type AttenteDefinition } from "../src/lib/engine/formalites";
import { REGLES_COMPARAISON } from "../src/lib/engine/regles/comparaisons";
import { REGLES_CONTROLE } from "../src/lib/engine/regles/controles";
import { SOURCES, type RegleMeta } from "../src/lib/engine/regles/types";
import { MODELE, VERSION_MODELE } from "../src/lib/engine/statuts/modele";
import { MODELES, VERSION_ACTES } from "../src/lib/engine/statuts/modeles-actes";
import { CORRESPONDANCE, DANS_ORGANIGRAMME, DECISIONS, ECARTS, MANQUES_DES_MODELES, PARCOURS } from "./document-associe-textes";

const SORTIE = "docs/associe/Legalgo - Creation de SASU - document a valider.docx";
const sasu = formalite("creation_sasu")!;

// ----- Écriture Word ---------------------------------------------------------------------------------------------
const VERT = "1F4D3A";
const xml = (texte: string) => texte.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
type Style = "Titre" | "Heading1" | "Heading2" | "Normal" | "Petit" | "Liste" | "Centre" | "Note";

/** `**gras**` dans le texte ; un retour à la ligne reste un retour à la ligne. */
const lettres = (texte: string) =>
  texte
    .split(/(\*\*.+?\*\*)/)
    .filter(Boolean)
    .map((bout) => {
      const gras = bout.startsWith("**");
      const contenu = (gras ? bout.slice(2, -2) : bout).split("\n").map((l) => `<w:t xml:space="preserve">${xml(l)}</w:t>`).join("<w:br/>");
      return `<w:r>${gras ? "<w:rPr><w:b/></w:rPr>" : ""}${contenu}</w:r>`;
    })
    .join("");
const p = (texte: string, style: Style = "Normal", plus = "") => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${plus}</w:pPr>${lettres(texte)}</w:p>`;
const saut = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

/** Une vraie case à cocher de Word, cliquable. */
let numero = 0;
const coche = (label: string) =>
  `<w:p><w:pPr><w:pStyle w:val="Petit"/></w:pPr><w:sdt><w:sdtPr><w:id w:val="${++numero}"/><w14:checkbox><w14:checked w14:val="0"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/></w:rPr><w:t>☐</w:t></w:r></w:sdtContent></w:sdt><w:r><w:t xml:space="preserve"> ${label}</w:t></w:r></w:p>`;
const AVIS = Symbol("avis");
const cases = () => ["Validé", "À modifier", "À discuter"].map(coche).join("");

type Cellule = string | typeof AVIS;
const LARGEUR = 9860;
/** `colonnes` : titres et largeurs en pour cent. L'entête se répète et une ligne n'est jamais coupée. */
function tableau(colonnes: readonly (readonly [string, number])[], lignes: readonly (readonly Cellule[])[]): string {
  const largeur = (i: number) => Math.round((LARGEUR * colonnes[i]![1]) / 100);
  const cellule = (contenu: string, i: number, fond = "") =>
    `<w:tc><w:tcPr><w:tcW w:w="${largeur(i)}" w:type="dxa"/>${fond}</w:tcPr>${contenu}</w:tc>`;
  const entete = colonnes
    .map(([titre], i) => cellule(`<w:p><w:pPr><w:pStyle w:val="Petit"/><w:keepNext/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t>${xml(titre)}</w:t></w:r></w:p>`, i, `<w:shd w:val="clear" w:color="auto" w:fill="${VERT}"/>`))
    .join("");
  const corps = lignes.map(
    (ligne) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${ligne.map((c, i) => cellule(c === AVIS ? cases() : p(c as string, "Petit"), i)).join("")}</w:tr>`
  );
  return `<w:tbl><w:tblPr><w:tblStyle w:val="Grille"/><w:tblW w:w="${LARGEUR}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${colonnes
    .map((_, i) => `<w:gridCol w:w="${largeur(i)}"/>`)
    .join("")}</w:tblGrid><w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${entete}</w:tr>${corps.join("")}</w:tbl>${p("", "Petit")}`;
}

// ----- D'où vient chaque point -----------------------------------------------------------------------------------
const SOURCES_PUBLIQUES: readonly RegleMeta["source"][] = [SOURCES.infogreffe, SOURCES.inpi, SOURCES.annexe, SOURCES.bpifrance, SOURCES.cni, SOURCES.liberation, SOURCES.apports, SOURCES.icao, SOURCES.siren];
function origine({ source }: Pick<RegleMeta, "source">): string {
  if (source === SOURCES.organigramme) return "**Vos documents** (organigramme)";
  if (SOURCES_PUBLIQUES.includes(source)) return `**Code**, d'après : ${source.texte}`;
  return source === SOURCES.domicile || source === SOURCES.usage || source === SOURCES.parcours ? "**Hypothèse**" : "**Code** : choix de Légalgo";
}

// ----- Contenu tiré du registre ----------------------------------------------------------------------------------
const titreDe = (code: string) => sasu.attentes.find((a) => a.code === code)?.label.toLowerCase() ?? code;
const quand = (a: AttenteDefinition) =>
  [
    `${a.quand}.`,
    a.condition ? `Seulement si : ${a.condition.question}` : "Toujours.",
    a.signee ? "Doit être signé." : "",
    a.apres ? `Attend : ${a.apres.map(titreDe).join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
const documents = () =>
  tableau(
    [["Document", 23], ["Quand et à quelle condition", 28], ["Fourni par", 13], ["D'où vient la règle", 20], ["Votre avis", 16]],
    sasu.attentes.map((a) => [`**${a.label}**\n${a.description}`, quand(a), a.qui, DANS_ORGANIGRAMME.includes(a.code) ? `**Vos documents** (organigramme)` : origine(a), AVIS])
  );
const questions = (qui: "client" | "cabinet") =>
  tableau(
    [["Question posée", 38], ["Réponses proposées", 24], ["Posée quand", 22], ["Votre avis", 16]],
    sasu.informations
      .filter((i) => i.qui === qui)
      .map((i) => [
        `**${i.question}**${i.aide ? `\n${i.aide}` : ""}`,
        i.choix ? i.choix.map((c) => `– ${c}`).join("\n") : { montant: "Un montant", date: "Une date", entier: "Un nombre", nom: "Un nom et des prénoms", adresse: "Une adresse", texte: "Texte court", texte_long: "Texte libre", oui_non: "Oui ou non", siren: "Un numéro SIREN", choix: "" }[i.type],
        `${i.connue ? "Si aucune pièce ne donne déjà la réponse." : "Toujours."}${i.facultative ? " Facultative." : ""}`,
        AVIS,
      ])
  );
const regles = (liste: readonly RegleMeta[]) =>
  tableau(
    [["Contrôle", 22], ["Ce que fait Légalgo", 40], ["D'où vient la règle", 22], ["Votre avis", 16]],
    liste.map((r) => [`**${r.titre}**`, r.description, origine(r), AVIS])
  );

/** Un modèle tel qu'il est dans le logiciel : les cases du dossier entre crochets, les options signalées. */
function modele(texte: string): string {
  const OPTIONS: Record<string, string> = { provisoire: "tant que le modèle est provisoire", personne: "si le président est une personne", societe: "si le président est une société", sigle: "s'il y a un sigle" };
  return texte
    .split("\n")
    .filter((ligne) => ligne.trim() && !ligne.startsWith("[provisoire]"))
    .map((brute) => {
      const [, option, reste] = /^(?:\[(\w+)\] )?(.*)$/.exec(brute)!;
      const genre = /^(#|##|!|=|~|-) /.exec(reste!)?.[1] ?? "";
      const nu = reste!.slice(genre ? genre.length + 1 : 0).replace(/\{\{(\w+)\}\}/g, (_, c: string) => `[${c.replaceAll("_", " ")}]`);
      const propre = `${option ? `(${OPTIONS[option] ?? `cas : ${option.replaceAll("_", " ")}`}) ` : ""}${nu}`;
      if (genre === "#" || genre === "##" || genre === "!") return p(`**${propre}**`, genre === "!" ? "Centre" : "Normal", "<w:keepNext/>");
      return p(propre, genre === "=" ? "Centre" : genre === "-" ? "Liste" : "Petit");
    })
    .join("");
}

const NOMS_ACTES: Record<keyof typeof MODELES, string> = {
  souscripteurs: "Liste des souscripteurs",
  nomination: "Acte de nomination du président",
  non_condamnation: "Déclaration de non-condamnation et de filiation",
  procuration: "Procuration (pouvoir)",
  annonce_legale: "Avis de constitution (annonce légale)",
};

const corps = [
  p("Création de SASU", "Titre"),
  p("Ce que Légalgo fait à chaque étape, et ce que nous vous demandons de valider"),
  p(`Version du ${new Date().toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" })}. Ce document est tiré du logiciel : les règles, les questions et les modèles sont ceux qu'il applique. « Règle prévue » : en cours d'ajout.`, "Petit"),
  p("Comment répondre", "Heading1"),
  p("Pour chaque point, cochez une case : **Validé**, **À modifier** ou **À discuter**. Écrivez directement dans le document pour corriger un texte."),
  p("**Commencez par la partie 1.** Ce sont les décisions qui changent le plus le logiciel. Le reste peut suivre."),
  p("Chaque point indique d'où il vient :"),
  p("**Vos documents** : l'organigramme ou l'offre commerciale que vous nous avez remis.", "Liste"),
  p("**Code** : une règle que le logiciel applique déjà. Quand elle vient d'une source publique, la source est citée. Elle n'a pas été vérifiée par un professionnel.", "Liste"),
  p("**Hypothèse** : un choix provisoire de notre part, en attendant votre réponse.", "Liste"),
  p("Tant que vous n'avez pas validé un modèle, il porte la mention « provisoire »."),

  p("1. Les décisions à prendre", "Heading1"),
  ...DECISIONS.flatMap(({ question, pourquoi, enAttendant, origine: d }, i) => [
    p(`${i + 1}. ${question}`, "Heading2"),
    tableau([["Pourquoi cette question", 32], ["Ce que fait Légalgo en attendant", 34], ["Origine", 18], ["Votre avis", 16]], [[pourquoi, enAttendant, d, AVIS]]),
    p("Votre réponse : ……………………………………………………………………………………………………………", "Normal"),
  ]),

  saut,
  p("2. Le parcours en sept étapes", "Heading1"),
  p("Les étapes et leurs responsables viennent de votre organigramme. Une étape ne se termine que si toutes ses conditions sont remplies : un clic ne suffit jamais."),
  ...PARCOURS.flatMap(({ titre, qui, commence, faits, finit, dehors }, i) => [
    p(`Étape ${i + 1} : ${titre}`, "Heading2"),
    tableau(
      [["Qui fait quoi", 44], ["Commence quand, finit quand", 40], ["Votre avis", 16]],
      [[qui.map(([role, action]) => `**${role}** : ${action}`).join("\n"), `**Commence** : ${commence}\n**Finit** : ${finit}`, AVIS]]
    ),
    ...faits.map((fait) => p(fait, "Liste")),
    ...(dehors ? [p(`**Fait à la main, en dehors de Légalgo** : ${dehors}`, "Note")] : []),
  ]),
  p("Vos sept étapes et celles du logiciel", "Heading2"),
  ...CORRESPONDANCE.map((ligne) => p(ligne, "Liste")),

  saut,
  p("3. Les documents attendus", "Heading1"),
  p("Un document n'est réclamé que s'il est nécessaire, et jamais deux fois."),
  documents(),

  p("4. Les questions posées", "Heading1"),
  p("Légalgo ne pose une question que si aucune pièce ne donne déjà la réponse. L'équipe relit et valide chaque demande avant l'envoi. Le client n'est contacté que si le cabinet l'a autorisé ; sinon, tout passe par le cabinet."),
  p("Au client", "Heading2"),
  questions("client"),
  p("Au cabinet", "Heading2"),
  questions("cabinet"),

  p("5. Les contrôles", "Heading1"),
  p("Un contrôle ne refuse jamais un document tout seul. Il dit ce qui est conforme, et ce qu'une personne de l'équipe doit regarder."),
  p("Sur chaque document", "Heading2"),
  regles(REGLES_CONTROLE),
  p("Entre les documents", "Heading2"),
  regles(REGLES_COMPARAISON),

  p("6. Les modèles juridiques", "Heading1"),
  p("Aucun modèle n'est validé à ce jour. Le modèle de statuts nous a été fourni ; les cinq autres ont été rédigés par Légalgo. Leur texte complet est en annexe : corrigez-le directement."),
  tableau(
    [["Modèle", 40], ["Origine", 24], ["Version", 20], ["Votre avis", 16]],
    [
      ["**Statuts de SASU** (annexe A)", "**Code** : modèle fourni par l'équipe", String(VERSION_MODELE), AVIS],
      ...Object.values(NOMS_ACTES).map((nom, i) => [`**${nom}** (annexe ${"BCDEF"[i]})`, "**Hypothèse** : rédigé par Légalgo", String(VERSION_ACTES), AVIS] as const),
    ]
  ),
  p("Ce que les modèles ne prévoient pas", "Heading2"),
  ...MANQUES_DES_MODELES.map((ligne) => p(ligne, "Liste")),

  p("7. Votre offre commerciale et le logiciel", "Heading1"),
  tableau([["Point de l'offre", 30], ["Aujourd'hui dans Légalgo", 54], ["Votre avis", 16]], ECARTS.map(([a, b]) => [`**${a}**`, b, AVIS])),

  saut,
  p("Annexe A : statuts de SASU", "Heading1"),
  p("Les mots entre crochets sont remplis avec les informations du dossier. « Cas » signale une ligne gardée seulement dans cette situation.", "Note"),
  modele(MODELE),
  ...(Object.keys(NOMS_ACTES) as (keyof typeof MODELES)[]).flatMap((code, i) => [saut, p(`Annexe ${"BCDEF"[i]} : ${NOMS_ACTES[code].toLowerCase()}`, "Heading1"), modele(MODELES[code])]),
].join("");

// ----- Fichier ---------------------------------------------------------------------------------------------------
const ENTETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w14"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const style = (id: string, nom: string, ppr: string, rpr: string, base = "Normal") =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nom}"/><w:basedOn w:val="${base}"/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
const styles = `${ENTETE}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:style>${[
  style("Titre", "Title", '<w:spacing w:after="60"/>', `<w:b/><w:color w:val="${VERT}"/><w:sz w:val="44"/>`),
  style("Heading1", "heading 1", '<w:keepNext/><w:spacing w:before="360" w:after="140"/><w:outlineLvl w:val="0"/>', `<w:b/><w:color w:val="${VERT}"/><w:sz w:val="32"/>`),
  style("Heading2", "heading 2", '<w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/>', `<w:b/><w:color w:val="${VERT}"/><w:sz w:val="25"/>`),
  style("Petit", "Petit", '<w:spacing w:before="30" w:after="30" w:line="250" w:lineRule="auto"/>', '<w:sz w:val="19"/>'),
  style("Centre", "Centre", '<w:spacing w:after="80"/><w:jc w:val="center"/>', '<w:sz w:val="20"/>'),
  style("Note", "Note", '<w:spacing w:before="60" w:after="160"/>', '<w:i/><w:color w:val="444444"/><w:sz w:val="20"/>'),
  style("Liste", "Liste", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/><w:ind w:left="425" w:hanging="283"/>', '<w:sz w:val="21"/>'),
].join("")}<w:style w:type="table" w:styleId="Grille"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"]
  .map((cote) => `<w:${cote} w:val="single" w:sz="4" w:space="0" w:color="B8C4BD"/>`)
  .join("")}</w:tblBorders><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
const champ = (code: string) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const partie = (nom: string, genre: string) => `<Override PartName="/word/${nom}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${genre}+xml"/>`;
const relations = (liens: readonly [string, string][]) =>
  `${ENTETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${liens.map(([genre, cible], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${genre}" Target="${cible}"/>`).join("")}</Relationships>`;

const zip = new JSZip();
zip.file("[Content_Types].xml", `${ENTETE}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${partie("document", "document.main")}${partie("styles", "styles")}${partie("numbering", "numbering")}${partie("footer1", "footer")}</Types>`);
zip.file("_rels/.rels", relations([["officeDocument", "word/document.xml"]]));
zip.file("word/_rels/document.xml.rels", relations([["styles", "styles.xml"], ["numbering", "numbering.xml"], ["footer", "footer1.xml"]]));
zip.file("word/styles.xml", styles);
zip.file("word/numbering.xml", `${ENTETE}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="–"/><w:lvlJc w:val="left"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
zip.file("word/footer1.xml", `${ENTETE}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Petit"/><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">Légalgo, création de SASU, document à valider. Page </w:t></w:r>${champ("PAGE")}<w:r><w:t xml:space="preserve"> sur </w:t></w:r>${champ("NUMPAGES")}</w:p></w:ftr>`);
zip.file("word/document.xml", `${ENTETE}<w:document ${W} xmlns:r="${REL}"><w:body>${corps}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020" w:header="600" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`);
void zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }).then((fichier) => {
  writeFileSync(SORTIE, fichier);
  console.log(`${SORTIE} : ${sasu.attentes.length} documents, ${sasu.informations.filter(({ qui }) => qui !== "equipe").length} questions, ${REGLES_CONTROLE.length + REGLES_COMPARAISON.length} contrôles, ${DECISIONS.length} décisions.`);
});
