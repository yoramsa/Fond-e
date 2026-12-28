"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styles from "./progression.module.css";

/** Au-delà, un nouvel appui sur le même lien recommence : la première demande s'est peut-être perdue. */
const PATIENCE_MS = 8000;

/**
 * Un filet en haut de l'écran entre l'appui sur un lien et l'arrivée de la page. Il suit la vraie
 * navigation : rien ne s'affiche si la page arrive aussitôt, et rien n'est retardé pour lui.
 * Un second appui sur le même lien est ignoré : il annulait la page en route et la redemandait en entier.
 */
export function Progression() {
  const chemin = usePathname();
  const parametres = useSearchParams().toString();
  const ici = `${chemin}?${parametres}`;
  const [depart, setDepart] = useState<string | null>(null);
  const attente = useRef<{ lien: HTMLElement; vers: string; le: number } | null>(null);
  // Arrivé : revenir plus tard à la page de départ ne doit pas faire croire qu'elle charge encore.
  if (depart !== null && depart !== ici) setDepart(null);

  useEffect(() => {
    const finir = () => {
      attente.current?.lien.removeAttribute("data-appui");
      attente.current = null;
    };
    const partir = (event: MouseEvent) => {
      const lien = (event.target as Element | null)?.closest?.("a");
      if (!lien || !lien.href || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const vers = new URL(lien.href, window.location.href);
      const memePage = vers.pathname === window.location.pathname && vers.search === window.location.search;
      if (lien.target || lien.hasAttribute("download") || vers.origin !== window.location.origin || vers.pathname.startsWith("/fichiers/") || memePage) return;
      if (attente.current?.vers === vers.href && Date.now() - attente.current.le < PATIENCE_MS) {
        event.preventDefault();
        return;
      }
      finir();
      attente.current = { lien, vers: vers.href, le: Date.now() };
      lien.setAttribute("data-appui", "");
      setDepart(`${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`);
    };
    const revenir = () => {
      finir();
      setDepart(null);
    };
    // Avant le lien lui-même, pour pouvoir écarter un second appui.
    document.addEventListener("click", partir, true);
    window.addEventListener("popstate", revenir);
    return () => {
      finir();
      document.removeEventListener("click", partir, true);
      window.removeEventListener("popstate", revenir);
    };
  }, [ici]);

  return depart === ici ? <span className={styles.progression} role="progressbar" aria-label="Ouverture de la page" /> : null;
}
