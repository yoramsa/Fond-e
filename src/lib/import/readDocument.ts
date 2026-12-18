import type { RealFileType } from "./detectType";

/**
 * Lecture du contenu réel d'un PDF ou d'une image, entièrement sur nos
 * serveurs (aucun document n'est envoyé à un service externe) :
 *  - PDF avec texte : lecture directe du texte ;
 *  - PDF scanné : l'image de chaque page est extraite puis passée en OCR ;
 *  - photo / scan JPG ou PNG : redressée, contrastée, puis OCR (Tesseract, français).
 */
export type ReadMethod = "pdf_texte" | "ocr_pdf" | "ocr_image";
export type ReadResult = {
  text: string;
  method: ReadMethod;
  confidence: number | null;
  pages: number;
  unreadable: boolean;
  reason?: string;
  ms: number;
};
export type OcrFn = (png: Buffer) => Promise<{ text: string; confidence: number }>;

const MAX_PAGES = 6;
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

let workerPromise: Promise<{ recognize: (img: Buffer, opts?: object) => Promise<{ data: { text: string; confidence: number } }> }> | null = null;

/** OCR Tesseract (français), un seul moteur réutilisé tant que le serveur reste chaud. */
export const tesseractOcr: OcrFn = async (png) => {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("fra", 1, { cachePath: "/tmp/tesseract" });
      // Un document = un bloc de texte : évite de couper les lignes des photos prises de biais.
      await worker.setParameters({ tessedit_pageseg_mode: "6" as never });
      return worker as never;
    })();
  }
  const worker = await workerPromise;
  const { data } = await worker.recognize(png, { rotateAuto: true });
  return { text: data.text ?? "", confidence: data.confidence ?? 0 };
};

async function sharpLib() {
  return (await import("sharp")).default;
}

/** Image prête pour l'OCR : orientation EXIF, niveaux de gris, contraste, taille utile. */
export async function prepareForOcr(input: Buffer | { data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: 1 | 3 | 4 }) {
  const sharp = await sharpLib();
  const img = Buffer.isBuffer(input)
    ? sharp(input).rotate()
    : sharp(Buffer.from(input.data.buffer, input.data.byteOffset, input.data.byteLength), { raw: { width: input.width, height: input.height, channels: input.channels } });
  const meta = await img.metadata();
  const width = meta.width ?? 2000;
  const target = Math.max(1600, Math.min(2600, width));
  return img.grayscale().normalize().resize({ width: target, withoutEnlargement: false }).sharpen().png().toBuffer();
}

async function pdfjsLib() {
  return await import("pdfjs-dist/legacy/build/pdf.mjs");
}

type PdfPage = {
  getTextContent: () => Promise<{ items: { str?: string; hasEOL?: boolean }[] }>;
  getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
  objs: { get: (id: string, cb?: (v: unknown) => void) => unknown };
  commonObjs: { get: (id: string, cb?: (v: unknown) => void) => unknown };
};

function getObj(store: PdfPage["objs"], id: string): Promise<unknown> {
  return new Promise((resolve) => {
    try {
      store.get(id, resolve);
    } catch {
      resolve(null);
    }
    setTimeout(() => resolve(null), 4000);
  });
}

/** Plus grande image d'une page de PDF scanné, sous forme de pixels bruts. */
async function largestImage(page: PdfPage, OPS: Record<string, number>) {
  const ops = await page.getOperatorList();
  let best: { data: Uint8ClampedArray; width: number; height: number; kind: number } | null = null;
  for (let i = 0; i < ops.fnArray.length; i++) {
    if (ops.fnArray[i] !== OPS.paintImageXObject && ops.fnArray[i] !== OPS.paintInlineImageXObject) continue;
    const arg = ops.argsArray[i][0];
    const img = (typeof arg === "string" ? (await getObj(page.objs, arg)) ?? (await getObj(page.commonObjs, arg)) : arg) as
      | { data?: Uint8ClampedArray; width: number; height: number; kind?: number }
      | null;
    if (!img?.data || !img.width) continue;
    if (!best || img.width * img.height > best.width * best.height) best = { data: img.data, width: img.width, height: img.height, kind: img.kind ?? 2 };
  }
  if (!best) return null;
  if (best.kind === 1) {
    const gray = new Uint8ClampedArray(best.width * best.height);
    const rowBytes = (best.width + 7) >> 3;
    for (let y = 0; y < best.height; y++)
      for (let x = 0; x < best.width; x++) gray[y * best.width + x] = best.data[y * rowBytes + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0;
    return { data: gray, width: best.width, height: best.height, channels: 1 as const };
  }
  const channels = best.data.length / (best.width * best.height);
  return { data: best.data, width: best.width, height: best.height, channels: (channels >= 4 ? 4 : channels >= 3 ? 3 : 1) as 1 | 3 | 4 };
}

function verdict(text: string, confidence: number | null, method: ReadMethod, pages: number, started: number): ReadResult {
  const clean = text.replace(/[ \t]+/g, " ").replace(/ *\n\s*/g, "\n").trim();
  const n = letters(clean);
  const unreadable = n < 25 || (confidence !== null && confidence < 45);
  return {
    text: clean,
    method,
    confidence,
    pages,
    unreadable,
    reason: unreadable
      ? n < 25
        ? "Aucun texte exploitable : document vide, trop flou ou photo de mauvaise qualité."
        : `Lecture peu fiable (confiance ${Math.round(confidence ?? 0)} %) : document flou ou mal cadré.`
      : undefined,
    ms: Date.now() - started,
  };
}

export async function readDocument(buffer: Buffer, realType: RealFileType, ocr: OcrFn = tesseractOcr): Promise<ReadResult | null> {
  const started = Date.now();
  if (realType === "jpg" || realType === "png") {
    const r = await ocr(await prepareForOcr(buffer));
    return verdict(r.text, r.confidence, "ocr_image", 1, started);
  }
  if (realType !== "pdf") return null;

  const pdfjs = await pdfjsLib();
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const pages = Math.min(doc.numPages, MAX_PAGES);
  const texts: string[] = [];
  for (let p = 1; p <= pages; p++) {
    const page = (await doc.getPage(p)) as unknown as PdfPage;
    const content = await page.getTextContent();
    texts.push(content.items.map((it) => (it.str ?? "") + (it.hasEOL ? "\n" : " ")).join(""));
  }
  const native = texts.join("\n");
  if (letters(native) >= 40 * pages || letters(native) >= 80) {
    await task.destroy();
    return verdict(native, null, "pdf_texte", pages, started);
  }

  const parts: string[] = [];
  const confidences: number[] = [];
  for (let p = 1; p <= pages; p++) {
    const page = (await doc.getPage(p)) as unknown as PdfPage;
    const img = await largestImage(page, pdfjs.OPS as unknown as Record<string, number>);
    if (!img) continue;
    const r = await ocr(await prepareForOcr(img));
    parts.push(r.text);
    confidences.push(r.confidence);
  }
  await task.destroy();
  const conf = confidences.length ? confidences.reduce((a, b) => a + b, 0) / confidences.length : null;
  return verdict(parts.join("\n"), conf ?? 0, "ocr_pdf", pages, started);
}
