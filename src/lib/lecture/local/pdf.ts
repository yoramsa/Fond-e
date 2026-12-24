import "server-only";
import path from "node:path";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import type { LigneLue, PageLue, TexteDocument } from "@/lib/engine/texte";
import { LectureError } from "../erreurs";
import { avecOcr, type Ocr } from "./ocr";

const RACINE = path.join(process.cwd(), "node_modules/pdfjs-dist");
const PAGES_MAX = 60;
/** Reconnaître une page prend quelques secondes : au-delà, on le dit au cabinet. */
const PAGES_OCR_MAX = 25;
const RESOLUTION = 300 / 72;
const PIXELS_MAX = 12_000_000;
const TEXTE_MINIMAL = 40;
/** Écarts entre fragments, en hauteur de caractère. */
const ESPACE_MOT = 0.15;
const ESPACE_COLONNE = 1.8;
const TEXTE_INVISIBLE = 3;

/** Remet les fragments d'une page en lignes, de haut en bas et de gauche à droite. */
export function assemblerLignes(items: readonly TextItem[]): LigneLue[] {
  type Fragment = { x: number; y: number; fin: number; hauteur: number; texte: string };
  const fragments: Fragment[] = items
    .filter((item) => item.str.trim())
    .map((item) => ({
      x: item.transform[4] as number,
      y: item.transform[5] as number,
      fin: (item.transform[4] as number) + item.width,
      hauteur: item.height || Math.abs(item.transform[3] as number) || 10,
      texte: item.str,
    }))
    .sort((a, b) => b.y - a.y);

  const lignes: Fragment[][] = [];
  for (const fragment of fragments) {
    const ligne = lignes.at(-1);
    if (ligne && Math.abs(ligne[0]!.y - fragment.y) < Math.max(2, fragment.hauteur * 0.4)) {
      ligne.push(fragment);
    } else {
      lignes.push([fragment]);
    }
  }
  const droite = Math.max(0, ...fragments.map(({ fin }) => fin));
  const gauche = Math.min(droite, ...fragments.map(({ x }) => x));
  return lignes.map((ligne, index) => {
    ligne.sort((a, b) => a.x - b.x);
    let texte = "";
    let fin: number | null = null;
    for (const fragment of ligne) {
      const espace = fin === null ? 0 : (fragment.x - fin) / fragment.hauteur;
      if (espace > ESPACE_COLONNE && !/:\s*$/.test(texte)) texte += " | ";
      else if (espace > ESPACE_MOT && !texte.endsWith(" ")) texte += " ";
      texte += fragment.texte;
      fin = fragment.fin;
    }
    // Une ligne qui touche la marge droite et que la suivante serre de près continue la phrase.
    const suivante = lignes[index + 1]?.[0];
    const hauteur = ligne[0]!.hauteur;
    const suite =
      suivante !== undefined &&
      fin! > droite - (droite - gauche) * 0.12 &&
      ligne[0]!.y - suivante.y < hauteur * 2 &&
      Math.abs(suivante.hauteur - hauteur) < 1;
    return { texte, confiance: null, suite };
  });
}

/** Un texte vide, invisible ou au codage cassé ne vaut pas une lecture native. */
function texteFiable(lignes: LigneLue[]): boolean {
  const texte = lignes.map((ligne) => ligne.texte).join("").replace(/\s/g, "");
  if (texte.length < TEXTE_MINIMAL) return false;
  const lisibles = texte.match(/[\p{L}\p{N}.,;:!?'’"«»()/€%°&@+<>*=_–—-]/gu)?.length ?? 0;
  const lettres = texte.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return lisibles / texte.length > 0.85 && lettres / texte.length > 0.3;
}

export async function lirePdf(bytes: Buffer): Promise<TexteDocument> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  let document: PDFDocumentProxy;
  try {
    document = await pdfjs.getDocument({
      data: new Uint8Array(bytes),
      cMapUrl: `${RACINE}/cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${RACINE}/standard_fonts/`,
      wasmUrl: `${RACINE}/wasm/`,
      verbosity: 0,
    }).promise;
  } catch (error) {
    const nom = error instanceof Error ? error.name : "";
    throw new LectureError(
      nom === "PasswordException"
        ? "Ce PDF est protégé par un mot de passe. Déposez une version sans mot de passe."
        : "Ce fichier semble abîmé. Déposez-en une autre version.",
      `PDF : ${error instanceof Error ? `${error.name} ${error.message}` : String(error)}`,
      false
    );
  }

  try {
    const avertissements: string[] = [];
    const total = Math.min(document.numPages, PAGES_MAX);
    if (document.numPages > PAGES_MAX) {
      avertissements.push(`Seules les ${PAGES_MAX} premières pages sur ${document.numPages} ont été lues.`);
    }

    const pages: PageLue[] = [];
    const aReconnaitre: number[] = [];
    for (let numero = 1; numero <= total; numero += 1) {
      const page = await document.getPage(numero);
      const contenu = await page.getTextContent();
      const lignes = assemblerLignes(contenu.items.filter((item): item is TextItem => "str" in item));
      const { fnArray, argsArray } = await page.getOperatorList();
      const invisible = fnArray.some(
        (fn: number, index: number) =>
          fn === pdfjs.OPS.setTextRenderingMode && argsArray[index]?.[0] === TEXTE_INVISIBLE
      );
      const dessinee = fnArray.length > 5;
      const natif = texteFiable(lignes) && !invisible;
      pages.push({ numero, methode: natif ? "texte_natif" : "ocr", lignes: natif ? lignes : [] });
      if (!natif && dessinee) aReconnaitre.push(numero);
      page.cleanup();
    }

    if (aReconnaitre.length > PAGES_OCR_MAX) {
      avertissements.push(
        `${aReconnaitre.length - PAGES_OCR_MAX} pages scannées n'ont pas été lues : déposez le document en plusieurs fichiers.`
      );
    }
    const retenues = aReconnaitre.slice(0, PAGES_OCR_MAX);
    if (retenues.length > 0) {
      await avecOcr(async (ocr) => {
        for (const numero of retenues) {
          pages[numero - 1]!.lignes = await reconnaitrePage(await document.getPage(numero), ocr);
        }
      });
    }

    return {
      format: "pdf",
      pages,
      signatureElectronique: /\/ByteRange\s*\[/.test(bytes.toString("latin1")),
      avertissements,
    };
  } finally {
    await document.loadingTask.destroy();
  }
}

async function reconnaitrePage(page: PDFPageProxy, ocr: Ocr): Promise<LigneLue[]> {
  const { createCanvas } = await import("@napi-rs/canvas");
  const base = page.getViewport({ scale: 1 });
  const echelle = Math.min(RESOLUTION, Math.sqrt(PIXELS_MAX / (base.width * base.height)));
  const viewport = page.getViewport({ scale: echelle });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({
    canvas: canvas as unknown as HTMLCanvasElement,
    canvasContext: canvas.getContext("2d") as unknown as CanvasRenderingContext2D,
    viewport,
    background: "#ffffff",
  }).promise;
  const image = canvas.toBuffer("image/png");
  page.cleanup();
  return (await ocr.lire(image)).lignes;
}

