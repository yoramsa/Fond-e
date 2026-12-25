"use client";

import { useEffect, useRef, useState } from "react";
import { Icone } from "@/components/ui/icone";
import { Feuille } from "./feuille";
import { ouvrirFichier, type Cadre, type Fichier, type Repere } from "./fichier";
import styles from "./apercu.module.css";

/**
 * Le document lui-même, en petit, cadré sur le passage lu. Il se charge quand il devient visible ;
 * s'il ne peut pas être montré, une simple page le remplace et rien d'autre n'est bloqué.
 */
export function Apercu({
  url,
  nom,
  page = 1,
  reperes = [],
  largeur,
  cadrer = false,
}: {
  url: string;
  nom: string;
  page?: number;
  reperes?: readonly Repere[];
  largeur: number;
  /** Amène le passage lu au centre de la fenêtre. */
  cadrer?: boolean;
}) {
  const boite = useRef<HTMLDivElement>(null);
  const [fichier, setFichier] = useState<Fichier | null>(null);
  /** Passage non situé (photo, page numérisée) : toute la largeur de la page reste visible. */
  const [entiere, setEntiere] = useState<number | null>(null);
  const [decalage, setDecalage] = useState({ x: 0, y: 0 });

  useEffect(() => {
    let abandon = false;
    const observateur = new IntersectionObserver(([entree]) => {
      if (!entree?.isIntersecting) return;
      observateur.disconnect();
      ouvrirFichier(url).then(
        (ouvert) => !abandon && setFichier(ouvert),
        () => !abandon && setFichier({ genre: "autre", pages: 0 })
      );
    });
    if (boite.current) observateur.observe(boite.current);
    return () => {
      abandon = true;
      observateur.disconnect();
    };
  }, [url]);

  function placer(cadre: Cadre | null) {
    const zone = boite.current;
    if (!cadrer || !zone) return;
    const { clientWidth: l, clientHeight: h } = zone;
    if (!cadre) {
      setEntiere(l);
      setDecalage({ x: 0, y: 0 });
      return;
    }
    setDecalage({
      x: Math.min(0, Math.max(l - largeur, l / 2 - cadre.x - cadre.largeur / 2)),
      y: Math.min(0, h / 2 - cadre.y - cadre.hauteur / 2),
    });
  }

  return (
    <div ref={boite} className={styles.apercu}>
      {fichier === null ? (
        <div className={styles.attente} />
      ) : fichier.genre === "autre" ? (
        <div className={styles.absent}>
          <Icone nom="files" />
          <span>{nom}</span>
        </div>
      ) : (
        <div className={styles.page} style={{ transform: `translate(${decalage.x}px, ${decalage.y}px)` }}>
          <Feuille fichier={fichier} numero={Math.min(page, fichier.pages)} largeur={entiere ?? largeur} reperes={reperes} onPlace={placer} nom={nom} />
        </div>
      )}
    </div>
  );
}
