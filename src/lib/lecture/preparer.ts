import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { LectureError } from "./erreurs";

const MAX_COTE_PX = 2400;

function detecter(bytes: Buffer): "pdf" | "image" | "heic" | "docx" | "doc" | null {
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

/** Met un fichier dans une forme lisible. Se fie au contenu du fichier, pas à son extension. */
export async function preparerFichier(
  bytes: Buffer
): Promise<Anthropic.Beta.BetaContentBlockParam> {
  const kind = detecter(bytes);

  if (kind === "pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: bytes.toString("base64") },
    };
  }

  if (kind === "doc") {
    throw new LectureError(
      "Ancien format Word (.doc) non lisible. Déposez-le en PDF ou en DOCX.",
      "Format .doc (OLE2)",
      false
    );
  }

  if (kind === null) {
    throw new LectureError(
      "Le contenu de ce fichier ne correspond à aucun format lisible.",
      `Signature inconnue : ${bytes.subarray(0, 12).toString("hex")}`,
      false
    );
  }

  try {
    if (kind === "docx") {
      const { default: mammoth } = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: bytes });
      if (!value.trim()) throw new Error("Aucun texte dans le document Word");
      return {
        type: "document",
        title: "Document Word (texte seul, signatures non visibles)",
        source: { type: "text", media_type: "text/plain", data: value },
      };
    }

    let image: Uint8Array = bytes;
    if (kind === "heic") {
      const { default: convert } = await import("heic-convert");
      image = new Uint8Array(await convert({ buffer: bytes, format: "JPEG", quality: 0.92 }));
    }
    const { default: sharp } = await import("sharp");
    const jpeg = await sharp(image)
      .rotate()
      .resize({ width: MAX_COTE_PX, height: MAX_COTE_PX, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88 })
      .toBuffer();
    return {
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") },
    };
  } catch (error) {
    throw new LectureError(
      "Ce fichier semble abîmé. Déposez-en une autre version.",
      `Préparation ${kind} : ${error instanceof Error ? error.message : String(error)}`,
      false
    );
  }
}
