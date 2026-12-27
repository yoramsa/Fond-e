import "server-only";
import JSZip from "jszip";
import { mimeType } from "@/lib/engine/documents";
import type { ProjetStatuts } from "@/lib/engine/statuts/preparer";
import type { Paragraphe } from "@/lib/engine/statuts/recueil";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const ENTITES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const texteXml = (texte: string) =>
  // Un caractère de contrôle, collé par erreur, rendrait le fichier illisible dans Word.
  texte.replace(/[\u0000-\u001f]/g, " ").replace(/[&<>"]/g, (c) => ENTITES[c]!);

/** Style de chaque genre de paragraphe : identifiant, nom, mise en forme du paragraphe, puis des lettres. */
const STYLES: Record<Paragraphe["genre"], [string, string, string]> = {
  titre: ["Titre", '<w:keepNext/><w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/>', '<w:b/><w:sz w:val="32"/>'],
  centre: ["Centre", '<w:spacing w:after="100"/><w:jc w:val="center"/>', ""],
  avertissement: ["Avertissement", '<w:spacing w:after="360"/><w:jc w:val="center"/>', '<w:i/><w:color w:val="875700"/><w:sz w:val="20"/>'],
  article: ["Article", '<w:keepNext/><w:spacing w:before="360" w:after="140"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="23"/>'],
  sous_titre: ["SousTitre", '<w:keepNext/><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/>', "<w:b/>"],
  liste: ["Liste", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/><w:ind w:left="567" w:hanging="283"/><w:jc w:val="both"/>', ""],
  texte: ["Texte", '<w:spacing w:after="140"/><w:jc w:val="both"/>', ""],
};

const styles = `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Georgia" w:cs="Georgia"/><w:sz w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${Object.values(STYLES)
  .map(([id, p, r]) => `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="Statuts ${id}"/><w:basedOn w:val="Normal"/><w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`)
  .join("")}</w:styles>`;

const numerotation = `${XML}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="–"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

const champ = (code: string) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
const pied = (mention: string) => `${XML}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">${mention} </w:t></w:r>${champ("PAGE")}<w:r><w:t xml:space="preserve"> sur </w:t></w:r>${champ("NUMPAGES")}</w:p></w:ftr>`;

function paragraphe({ genre, fragments }: Paragraphe): string {
  const texte = fragments.map((fragment) => fragment.texte).join("");
  const saut = genre === "article" && texte.startsWith("ANNEXE") ? "<w:pageBreakBefore/>" : "";
  // La place d'une signature manuscrite.
  const place = texte === "Signature :" ? '<w:spacing w:after="1100"/>' : "";
  return `<w:p><w:pPr><w:pStyle w:val="${STYLES[genre][0]}"/>${saut}${place}</w:pPr><w:r><w:t xml:space="preserve">${texteXml(texte)}</w:t></w:r></w:p>`;
}

/** Un texte préparé par Légalgo dans un fichier Word modifiable, mot pour mot ce que l'écran a montré. */
async function ecrireWord({ paragraphes, version }: Pick<ProjetStatuts, "paragraphes" | "version">): Promise<Blob> {
  const type = (partie: string, genre: string) =>
    `<Override PartName="/word/${partie}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${genre}+xml"/>`;
  const lien = (id: number, genre: string, cible: string) => `<Relationship Id="rId${id}" Type="${RELATIONS}/${genre}" Target="${cible}"/>`;
  const relations = (liens: string) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${liens}</Relationships>`;

  const zip = new JSZip();
  const ajouter = (nom: string, contenu: string) => zip.file(nom, contenu, { createFolders: false });
  ajouter(
    "[Content_Types].xml",
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type("document", "document.main")}${type("styles", "styles")}${type("numbering", "numbering")}${type("footer1", "footer")}</Types>`
  );
  ajouter("_rels/.rels", relations(lien(1, "officeDocument", "word/document.xml")));
  ajouter("word/_rels/document.xml.rels", relations(lien(1, "styles", "styles.xml") + lien(2, "numbering", "numbering.xml") + lien(3, "footer", "footer1.xml")));
  ajouter("word/styles.xml", styles);
  ajouter("word/numbering.xml", numerotation);
  ajouter("word/footer1.xml", pied(version === "definitif" ? "Page" : "Projet provisoire, page"));
  ajouter(
    "word/document.xml",
    `${XML}<w:document ${W} xmlns:r="${RELATIONS}"><w:body>${paragraphes.map(paragraphe).join("")}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1304" w:right="1304" w:bottom="1304" w:left="1304" w:header="680" w:footer="680" w:gutter="0"/></w:sectPr></w:body></w:document>`
  );
  return zip.generateAsync({ type: "blob", mimeType: mimeType("statuts.docx"), compression: "DEFLATE" });
}

export const refuser = (texte: string, status: number) => new Response(texte, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Le fichier Word à télécharger. `empreinte`, dans l'adresse, désigne le texte relu à l'écran :
 * si le dossier a changé depuis, rien n'est donné, pour ne jamais sortir un texte que personne n'a relu.
 */
export async function fichierRelu(
  request: Request,
  projet: Pick<ProjetStatuts, "paragraphes" | "version" | "pret" | "empreinte" | "nomFichier">
): Promise<Response> {
  if (!projet.pret || new URL(request.url).searchParams.get("empreinte") !== projet.empreinte) {
    return refuser("Le dossier a changé depuis votre lecture. Relisez le texte mis à jour.", 409);
  }
  const fichier = await ecrireWord(projet);
  // Une apostrophe ou une parenthèse non codée ferait perdre son nom au fichier.
  const nom = encodeURIComponent(projet.nomFichier).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return new Response(fichier, {
    headers: {
      "Content-Type": fichier.type,
      "Content-Disposition": `attachment; filename="document.docx"; filename*=UTF-8''${nom}`,
      "Cache-Control": "no-store",
    },
  });
}
