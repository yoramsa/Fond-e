/** Lecture d'un fichier dans le navigateur, pour l'afficher à côté de la question posée. */

type Texte = { str: string; width: number; height: number; transform: number[] };
export type Vue = { width: number; height: number; convertToViewportPoint: (x: number, y: number) => number[] };
export type PagePdf = {
  getViewport: (options: { scale: number; rotation?: number }) => Vue;
  getTextContent: () => Promise<{ items: (Texte | { type: string })[] }>;
  render: (options: { canvas: HTMLCanvasElement; viewport: Vue }) => { promise: Promise<void>; cancel: () => void };
  rotate: number;
};
type DocumentPdf = { numPages: number; getPage: (numero: number) => Promise<PagePdf> };
type Afficheur = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (options: Record<string, unknown>) => { promise: Promise<DocumentPdf> };
};

export type Fichier =
  | { genre: "pdf"; pages: number; page: (numero: number) => Promise<PagePdf> }
  | { genre: "image"; pages: 1; src: string; largeur: number; hauteur: number }
  /** Le navigateur ne sait pas le montrer : Word, photo HEIC hors Safari, ou fichier abîmé. */
  | { genre: "autre"; pages: 0; abime?: boolean };

const DOSSIER = "/visionneuse/";
let afficheur: Promise<Afficheur> | null = null;
function chargerAfficheur(): Promise<Afficheur> {
  const adresse = `${DOSSIER}pdf.min.mjs`;
  afficheur ??= (import(/* turbopackIgnore: true */ /* webpackIgnore: true */ adresse) as Promise<Afficheur>).then(
    (module) => {
      module.GlobalWorkerOptions.workerSrc = `${DOSSIER}pdf.worker.min.mjs`;
      return module;
    },
    (erreur: unknown) => {
      afficheur = null;
      throw erreur;
    }
  );
  return afficheur;
}

async function lire(url: string): Promise<Fichier> {
  const reponse = await fetch(url, { cache: "no-store" });
  if (!reponse.ok) throw new Error(`Fichier non reçu (${reponse.status}).`);
  const contenu = await reponse.blob();
  const debut = new Uint8Array(await contenu.slice(0, 5).arrayBuffer());
  if (String.fromCharCode(...debut) === "%PDF-") {
    const { getDocument } = await chargerAfficheur();
    const pdf = await getDocument({
      data: await contenu.arrayBuffer(),
      cMapUrl: `${DOSSIER}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${DOSSIER}standard_fonts/`,
      wasmUrl: `${DOSSIER}wasm/`,
    }).promise.catch(() => null);
    // Le fichier est bien arrivé : c'est lui qui ne s'ouvre pas, réessayer n'y changerait rien.
    if (!pdf) return { genre: "autre", pages: 0, abime: true };
    return { genre: "pdf", pages: pdf.numPages, page: (numero) => pdf.getPage(numero) };
  }
  const src = URL.createObjectURL(contenu);
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    return { genre: "image", pages: 1, src, largeur: image.naturalWidth, hauteur: image.naturalHeight };
  } catch {
    URL.revokeObjectURL(src);
    return { genre: "autre", pages: 0 };
  }
}

/** Un même fichier n'est téléchargé qu'une fois tant que l'onglet reste ouvert ; un échec se réessaie. */
const ouverts = new Map<string, Promise<Fichier>>();
const GARDES = 6;
export function ouvrirFichier(url: string): Promise<Fichier> {
  const connu = ouverts.get(url);
  if (connu) return connu;
  const nouveau = lire(url).catch((erreur: unknown) => {
    ouverts.delete(url);
    throw erreur;
  });
  ouverts.set(url, nouveau);
  const [ancien] = ouverts.keys();
  if (ouverts.size > GARDES && ancien) {
    void ouverts.get(ancien)?.then((fichier) => fichier.genre === "image" && URL.revokeObjectURL(fichier.src)).catch(() => undefined);
    ouverts.delete(ancien);
  }
  return nouveau;
}

export type Repere = { texte: string; actif?: boolean };
export type Cadre = { x: number; y: number; largeur: number; hauteur: number; actif: boolean };

const reduire = (texte: string) =>
  texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Où se trouvent ces textes dans la page. Une page scannée n'a pas de texte : elle n'a alors
 * aucun repère, plutôt qu'un repère approximatif.
 */
export async function situer(page: PagePdf, vue: Vue, reperes: readonly Repere[]): Promise<Cadre[]> {
  if (reperes.length === 0) return [];
  const { items } = await page.getTextContent();
  const morceaux = items.filter((item): item is Texte => "str" in item && item.str.trim() !== "");
  let tout = "";
  const places = morceaux.map((morceau) => {
    const debut = tout.length;
    tout += reduire(morceau.str);
    return { morceau, debut, fin: tout.length };
  });
  return reperes.flatMap(({ texte, actif = false }) => {
    const cherche = reduire(texte);
    const debut = cherche.length < 2 ? -1 : tout.indexOf(cherche);
    if (debut < 0) return [];
    const fin = debut + cherche.length;
    return places
      .filter((place) => place.fin > debut && place.debut < fin)
      .map(({ morceau, debut: d, fin: f }) => {
        const longueur = Math.max(1, f - d);
        const de = Math.max(0, debut - d) / longueur;
        const a = Math.min(longueur, fin - d) / longueur;
        const [, , , echelle = 0, x = 0, y = 0] = morceau.transform;
        const corps = Math.abs(echelle) || morceau.height;
        const [x1 = 0, y1 = 0] = vue.convertToViewportPoint(x + morceau.width * de, y - corps * 0.25);
        const [x2 = 0, y2 = 0] = vue.convertToViewportPoint(x + morceau.width * a, y + corps * 0.95);
        return { x: Math.min(x1, x2), y: Math.min(y1, y2), largeur: Math.abs(x2 - x1), hauteur: Math.abs(y2 - y1), actif };
      });
  });
}
