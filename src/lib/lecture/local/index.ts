import "server-only";
import type { TexteDocument } from "@/lib/engine/texte";
import { LectureError } from "../erreurs";
import { lireDocx } from "./docx";
import { avecOcr } from "./ocr";
import { lirePdf } from "./pdf";

/** À augmenter si la façon de lire un fichier change : les textes gardés avant sont alors relus. */
export const LECTEUR = "local-1";

type FormatFichier = "pdf" | "image" | "heic" | "docx" | "doc";

/** Reconnaît le format au contenu du fichier, jamais à son extension. */
function detecterFormat(bytes: Buffer): FormatFichier | null {
  if (bytes.subarray(0, 1024).includes("%PDF-")) return "pdf";
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image";
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image";
  if (
    bytes.subarray(4, 8).toString("latin1") === "ftyp" &&
    /^(hei|hev|mif1|msf1)/.test(bytes.subarray(8, 12).toString("latin1"))
  ) {
    return "heic";
  }
  if (bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) return "docx";
  if (bytes.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) return "doc";
  return null;
}

async function heicVersJpeg(bytes: Buffer): Promise<Uint8Array> {
  const { default: convertir } = await import("heic-convert");
  return new Uint8Array(await convertir({ buffer: bytes, format: "JPEG", quality: 0.95 }));
}

/** Texte d'un fichier, obtenu sans aucun service extérieur. */
export async function extraireTexte(bytes: Buffer): Promise<TexteDocument> {
  const format = detecterFormat(bytes);
  if (format === "doc") {
    throw new LectureError(
      "Ancien format Word (.doc) non lisible. Déposez-le en PDF ou en DOCX.",
      "Format .doc (OLE2)",
      false
    );
  }
  if (format === null) {
    throw new LectureError(
      "Le contenu de ce fichier ne correspond à aucun format lisible.",
      `Signature inconnue : ${bytes.subarray(0, 12).toString("hex")}`,
      false
    );
  }

  let texte: TexteDocument;
  try {
    if (format === "pdf") {
      texte = await lirePdf(bytes);
    } else if (format === "docx") {
      texte = await lireDocx(bytes);
    } else {
      const image = format === "heic" ? await heicVersJpeg(bytes) : bytes;
      // Vérifie l'image avant de mobiliser l'OCR.
      const { default: sharp } = await import("sharp");
      await sharp(image).stats();
      const { lignes } = await avecOcr((ocr) => ocr.lire(image));
      texte = {
        format,
        pages: [{ numero: 1, methode: "ocr", lignes }],
        signatureElectronique: false,
        avertissements: [],
      };
    }
  } catch (error) {
    if (error instanceof LectureError) throw error;
    throw new LectureError(
      "Ce fichier semble abîmé. Déposez-en une autre version.",
      `Extraction ${format} : ${error instanceof Error ? error.message : String(error)}`,
      false
    );
  }

  const caracteres = texte.pages.flatMap((page) => page.lignes).reduce((n, l) => n + l.texte.trim().length, 0);
  if (caracteres < 15) {
    throw new LectureError(
      "Aucun texte lisible dans ce fichier. Déposez une version plus nette ou indiquez son type vous-même.",
      `${caracteres} caractères lus sur ${texte.pages.length} page(s)`,
      false
    );
  }
  return texte;
}
