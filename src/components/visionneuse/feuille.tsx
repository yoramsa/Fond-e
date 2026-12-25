"use client";

import { useEffect, useRef, useState } from "react";
import { situer, type Cadre, type Fichier, type Repere } from "./fichier";
import styles from "./feuille.module.css";

/** Une page, à la largeur demandée, avec les passages lus par Légalgo surlignés à leur place. */
export function Feuille({
  fichier,
  numero = 1,
  largeur,
  rotation = 0,
  reperes = [],
  onPlace,
  nom,
}: {
  fichier: Exclude<Fichier, { genre: "autre" }>;
  numero?: number;
  largeur: number;
  rotation?: number;
  reperes?: readonly Repere[];
  /** Appelé quand la page est dessinée, avec la place du passage en cours s'il a été retrouvé. */
  onPlace?: (cadre: Cadre | null) => void;
  nom: string;
}) {
  const toile = useRef<HTMLCanvasElement>(null);
  const [cadres, setCadres] = useState<readonly Cadre[]>([]);
  const [prete, setPrete] = useState(false);
  const placer = useRef(onPlace);
  useEffect(() => {
    placer.current = onPlace;
  });
  const cherche = JSON.stringify(reperes);

  useEffect(() => {
    if (fichier.genre !== "pdf" || largeur <= 0) return;
    let abandon = false;
    let arreter = () => {};
    void (async () => {
      const page = await fichier.page(numero);
      const tourne = (page.rotate + rotation) % 360;
      const echelle = largeur / page.getViewport({ scale: 1, rotation: tourne }).width;
      const densite = Math.min(window.devicePixelRatio || 1, 2.5);
      const vue = page.getViewport({ scale: echelle, rotation: tourne });
      const fine = page.getViewport({ scale: echelle * densite, rotation: tourne });
      const canvas = toile.current;
      if (abandon || !canvas) return;
      // Dessinée à part, puis posée d'un coup : la page ne clignote pas en changeant de taille.
      const brouillon = document.createElement("canvas");
      brouillon.width = Math.floor(fine.width);
      brouillon.height = Math.floor(fine.height);
      const rendu = page.render({ canvas: brouillon, viewport: fine });
      arreter = () => rendu.cancel();
      await rendu.promise;
      const trouves = await situer(page, vue, JSON.parse(cherche) as Repere[]);
      if (abandon) return;
      canvas.width = brouillon.width;
      canvas.height = brouillon.height;
      canvas.style.width = `${vue.width}px`;
      canvas.style.height = `${vue.height}px`;
      canvas.getContext("2d")?.drawImage(brouillon, 0, 0);
      setCadres(trouves);
      setPrete(true);
      placer.current?.(trouves.find(({ actif }) => actif) ?? null);
    })().catch(() => undefined);
    return () => {
      abandon = true;
      arreter();
    };
  }, [fichier, numero, largeur, rotation, cherche]);

  if (fichier.genre === "image") {
    const couchee = rotation % 180 !== 0;
    const rapport = fichier.hauteur / fichier.largeur;
    const l = couchee ? largeur / rapport : largeur;
    return (
      <div className={styles.feuille} style={{ width: largeur, height: couchee ? l : largeur * rapport }}>
        {/* Fichier local au navigateur : rien à optimiser côté serveur. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fichier.src}
          alt={nom}
          onLoad={() => placer.current?.(null)}
          className={styles.image}
          style={{ width: l, transform: `translate(-50%, -50%) rotate(${rotation}deg)` }}
        />
      </div>
    );
  }
  return (
    <div className={`${styles.feuille} ${prete ? styles.prete : ""}`}>
      <canvas ref={toile} role="img" aria-label={`${nom}, page ${numero}`} />
      {cadres.map((cadre, i) => (
        <span
          key={`${cherche}${i}`}
          className={cadre.actif ? styles.actif : styles.lu}
          style={{ left: cadre.x - 3, top: cadre.y - 1, width: cadre.largeur + 6, height: cadre.hauteur + 2 }}
        />
      ))}
    </div>
  );
}
