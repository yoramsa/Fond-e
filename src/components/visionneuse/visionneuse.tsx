"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icone } from "@/components/ui/icone";
import type { NomIcone } from "@/components/ui/noms";
import { Feuille } from "./feuille";
import { ouvrirFichier, type Cadre, type Fichier, type Repere } from "./fichier";
import styles from "./visionneuse.module.css";

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

function Outil({ nom, icone, className, ...bouton }: { nom: string; icone: NomIcone } & React.ComponentProps<"button">) {
  return (
    <button type="button" aria-label={nom} title={nom} className={className} {...bouton}>
      <Icone nom={icone} />
    </button>
  );
}

/** Le document en grand : pages, zoom, rotation, plein écran, et le passage en question surligné. */
export function Visionneuse({ url, nom, page: demandee, reperes }: { url: string; nom: string; page: number; reperes: readonly Repere[] }) {
  const [fichier, setFichier] = useState<Fichier | null>(null);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);
  const [choix, setChoix] = useState({ pour: demandee, page: demandee });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [plein, setPlein] = useState(false);
  const [place, setPlace] = useState({ largeur: 0, hauteur: 0 });
  const zone = useRef<HTMLDivElement>(null);

  // Une nouvelle question ramène à la page où se trouve sa réponse.
  if (choix.pour !== demandee) setChoix({ pour: demandee, page: demandee });
  const total = fichier?.pages ?? 1;
  const page = Math.min(Math.max(1, choix.page), Math.max(1, total));
  const allerA = (numero: number) => setChoix({ pour: demandee, page: numero });

  useEffect(() => {
    let abandon = false;
    ouvrirFichier(url).then(
      (ouvert) => !abandon && setFichier(ouvert),
      () => !abandon && setEchec(true)
    );
    return () => {
      abandon = true;
    };
  }, [url, essai]);

  useEffect(() => {
    if (!zone.current) return;
    const mesure = new ResizeObserver(([entree]) => {
      if (entree) setPlace({ largeur: entree.contentRect.width, hauteur: entree.contentRect.height });
    });
    mesure.observe(zone.current);
    return () => mesure.disconnect();
  }, []);

  useEffect(() => {
    if (!plein) return;
    const fermer = (event: KeyboardEvent) => event.key === "Escape" && setPlein(false);
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [plein]);

  // Sur un téléphone, la page reste lisible : elle dépasse, et s'ouvre sur le passage en question.
  const etroit = place.largeur > 0 && place.largeur < 620;
  const base = etroit ? (reperes.length > 0 ? 600 : place.largeur) : Math.min(place.largeur - 48, 820);
  const largeur = Math.max(0, Math.round(base * zoom));
  const rang = ZOOMS.indexOf(zoom);

  const placer = useCallback((cadre: Cadre | null) => {
    const vue = zone.current;
    if (!vue || !cadre) return;
    vue.scrollTo({
      left: cadre.x + cadre.largeur / 2 - vue.clientWidth / 2 + 24,
      top: cadre.y - vue.clientHeight * 0.42,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, []);

  const affichable = fichier !== null && fichier.genre !== "autre";
  return (
    <section className={`${styles.visionneuse} ${total > 1 ? "" : styles.seule} ${plein ? styles.plein : ""}`} aria-label={`Document : ${nom}`}>
      <div className={styles.pages}>
        {fichier?.genre === "pdf"
          ? Array.from({ length: Math.min(fichier.pages, 60) }, (_, i) => i + 1).map((numero) => (
              <Vignette key={numero} fichier={fichier} numero={numero} actuelle={numero === page} nom={nom} onClick={() => allerA(numero)} />
            ))
          : null}
      </div>
      <div ref={zone} className={styles.zone} tabIndex={0} role="group" aria-label="Page affichée">
        {echec ? (
          <div className={styles.message} role="alert">
            <Icone nom="cloud-slash" />
            <b>Le document ne s&apos;affiche pas</b>
            <p>La connexion a peut-être été coupée.</p>
            <button
              type="button"
              className="btn btna btnp"
              onClick={() => {
                setEchec(false);
                setEssai((n) => n + 1);
              }}
            >
              Réessayer
            </button>
          </div>
        ) : fichier === null ? (
          <div className={styles.message} role="status">
            <span className="tourne" />
            <p>Ouverture du document</p>
          </div>
        ) : fichier.genre === "autre" ? (
          <div className={styles.message}>
            <Icone nom="files" />
            <b>{fichier.abime ? "Ce fichier ne s'ouvre pas" : "Pas d'aperçu pour ce format"}</b>
            <p>{fichier.abime ? "Il est arrivé abîmé ou protégé." : "Téléchargez le fichier pour le regarder."}</p>
          </div>
        ) : largeur > 0 ? (
          <div className={styles.papier}>
            <Feuille fichier={fichier} numero={page} largeur={largeur} rotation={rotation} reperes={rotation === 0 ? reperes : []} onPlace={placer} nom={nom} />
          </div>
        ) : null}
      </div>
      {affichable ? (
        <div className={styles.outils} role="toolbar" aria-label="Affichage du document">
          {total > 1 ? (
            <>
              <Outil nom="Page précédente" icone="caret-left" disabled={page <= 1} onClick={() => allerA(page - 1)} />
              <span className={styles.numero}>
                {page} sur {total}
              </span>
              <Outil nom="Page suivante" icone="caret-right" disabled={page >= total} onClick={() => allerA(page + 1)} />
              <hr />
            </>
          ) : (
            <span className={`${styles.numero} ${styles.large}`}>Page 1 sur 1</span>
          )}
          <Outil nom="Réduire" icone="minus" className={styles.large} disabled={rang <= 0} onClick={() => setZoom(ZOOMS[rang - 1]!)} />
          <span className={`${styles.numero} ${styles.large}`}>{Math.round(zoom * 100)} %</span>
          <Outil nom="Agrandir" icone="plus" disabled={rang >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[rang + 1]!)} />
          <hr className={styles.large} />
          <Outil nom="Tourner" icone="arrow-clockwise" onClick={() => setRotation((r) => (r + 90) % 360)} />
          <Outil
            nom={plein ? "Quitter le plein écran" : "Plein écran"}
            icone={plein ? "x" : "arrows-out"}
            onClick={() => {
              setPlein(!plein);
              if (plein) setZoom(1);
            }}
          />
        </div>
      ) : null}
    </section>
  );
}

function Vignette({
  fichier,
  numero,
  actuelle,
  nom,
  onClick,
}: {
  fichier: Extract<Fichier, { genre: "pdf" }>;
  numero: number;
  actuelle: boolean;
  nom: string;
  onClick: () => void;
}) {
  const bouton = useRef<HTMLButtonElement>(null);
  const [vue, setVue] = useState(false);
  useEffect(() => {
    const observateur = new IntersectionObserver(([entree]) => {
      if (!entree?.isIntersecting) return;
      setVue(true);
      observateur.disconnect();
    });
    if (bouton.current) observateur.observe(bouton.current);
    return () => observateur.disconnect();
  }, []);
  return (
    <button ref={bouton} type="button" onClick={onClick} aria-label={`Page ${numero}`} aria-current={actuelle ? "page" : undefined} className={styles.vignette}>
      {vue ? <Feuille fichier={fichier} numero={numero} largeur={76} nom={nom} /> : null}
    </button>
  );
}
