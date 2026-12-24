import "server-only";
import path from "node:path";
import type { LigneLue } from "@/lib/engine/texte";

/**
 * OCR français exécuté sur notre serveur (Tesseract). Aucune image ne sort de
 * l'infrastructure ; le modèle de langue est livré avec l'application.
 */
const MODELE = path.join(process.cwd(), "node_modules/@tesseract.js-data/fra/4.0.0_best_int");
const COTE_MIN = 2000;
const COTE_MAX = 3600;
/** En dessous, la page est peut-être couchée, à l'envers ou mal éclairée. */
const CONFIANCE_SUSPECTE = 70;
const CONFIANCE_CORRECTE = 80;
const TEXTE_SUSPECT = 40;
/** Seuil de noir calculé localement : résiste aux ombres d'une photo. */
const SEUIL_LOCAL = "2";
const SEUIL_GLOBAL = "0";

const MARGE_DROITE = 0.12;

type Page = {
  lignes: LigneLue[];
  caracteres: number;
  confiance: number;
  /** Lue alors qu'elle était couchée : le texte est bon, sa mise en page ne l'est pas. */
  couchee: boolean;
};

/** Beaucoup de texte sûr vaut mieux que quelques mots sûrs. */
function qualite({ lignes, couchee }: Page): number {
  const total = lignes.reduce(
    (n, { texte, confiance }) => n + texte.length * Math.max(0, (confiance ?? 0) - 40),
    0
  );
  return couchee ? total * 0.8 : total;
}

// L'OCR occupe un processeur entier : une seule lecture à la fois par instance.
let file: Promise<unknown> = Promise.resolve();

export type Ocr = { lire: (image: Uint8Array) => Promise<Page> };

export function avecOcr<T>(travail: (ocr: Ocr) => Promise<T>): Promise<T> {
  const suivant = file.then(() => executer(travail));
  file = suivant.catch(() => undefined);
  return suivant;
}

async function executer<T>(travail: (ocr: Ocr) => Promise<T>): Promise<T> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const { default: sharp } = await import("sharp");
  const worker = await createWorker("fra", OEM.LSTM_ONLY, {
    langPath: MODELE,
    cacheMethod: "none",
    gzip: true,
    // Sans cela, une erreur de l'OCR arrête tout le serveur au lieu d'être rendue à l'appelant.
    errorHandler: () => undefined,
  });

  async function reconnaitre(image: Buffer): Promise<Page> {
    const { data } = await worker.recognize(image, { rotateAuto: true }, { text: true, blocks: true });
    const brutes = (data.blocks ?? []).flatMap(({ paragraphs }) => paragraphs.flatMap(({ lines }) => lines));
    const droite = Math.max(0, ...brutes.map(({ bbox }) => bbox.x1));
    const gauche = Math.min(droite, ...brutes.map(({ bbox }) => bbox.x0));
    const limite = droite - (droite - gauche) * MARGE_DROITE;
    const lignes = brutes.map((ligne, index): LigneLue => {
      // Les bordures de tableau sont lues comme des barres verticales.
      const texte = ligne.text.trim().replace(/^[|\s]+/, "");
      const suivante = brutes[index + 1];
      const hauteur = ligne.bbox.y1 - ligne.bbox.y0;
      return {
        texte,
        confiance: ligne.confidence,
        mots: ligne.words.map((mot) => ({ texte: mot.text, confiance: mot.confidence })),
        // Une ligne qui touche la marge droite sans finir sa phrase continue sur la suivante.
        suite:
          suivante !== undefined &&
          ligne.bbox.x1 > limite &&
          !/[.:;]$/.test(texte) &&
          suivante.bbox.y0 - ligne.bbox.y1 < hauteur,
      };
    });
    const lues = lignes.filter(({ texte }) => texte.trim());
    const caracteres = lues.reduce((total, { texte }) => total + texte.length, 0);
    const longues = brutes.filter(({ text }) => text.trim().length > 12);
    const couchees = longues.filter(({ bbox }) => bbox.y1 - bbox.y0 > bbox.x1 - bbox.x0);
    return {
      lignes: lues,
      caracteres,
      confiance: caracteres > 0 ? data.confidence : 0,
      couchee: couchees.length > longues.length / 2,
    };
  }

  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    return await travail({
      async lire(image) {
        const { width = 0, height = 0 } = await sharp(image).metadata();
        const cote = Math.min(COTE_MAX, Math.max(COTE_MIN, width, height));
        const preparee = await sharp(image)
          .rotate()
          .flatten({ background: "#ffffff" })
          .grayscale()
          .resize({ width: cote, height: cote, fit: "inside" })
          .png({ compressionLevel: 1 })
          .toBuffer();

        let meilleure = await reconnaitre(preparee);
        const suspecte = () =>
          meilleure.couchee ||
          meilleure.confiance < CONFIANCE_SUSPECTE ||
          meilleure.caracteres < TEXTE_SUSPECT;
        const retenir = (essai: Page) => {
          if (qualite(essai) > qualite(meilleure)) meilleure = essai;
        };
        if (suspecte() && !meilleure.couchee) {
          await worker.setParameters({ thresholding_method: SEUIL_LOCAL });
          retenir(await reconnaitre(preparee));
          await worker.setParameters({ thresholding_method: SEUIL_GLOBAL });
        }
        for (const angle of [90, 270, 180]) {
          if (!suspecte() || (!meilleure.couchee && meilleure.confiance >= CONFIANCE_CORRECTE)) break;
          retenir(await reconnaitre(await sharp(preparee).rotate(angle).png().toBuffer()));
        }
        return meilleure;
      },
    });
  } finally {
    await worker.terminate();
  }
}
