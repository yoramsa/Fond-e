"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./progression.module.css";

/**
 * Un filet en haut de l'écran entre l'appui sur un lien et l'arrivée de la page. Il suit la vraie
 * navigation : rien ne s'affiche si la page arrive aussitôt, et rien n'est retardé pour lui.
 */
export function Progression() {
  const chemin = usePathname();
  const parametres = useSearchParams().toString();
  const ici = `${chemin}?${parametres}`;
  const [depart, setDepart] = useState<string | null>(null);

  useEffect(() => {
    const partir = (event: MouseEvent) => {
      const lien = (event.target as Element | null)?.closest?.("a");
      if (!lien || !lien.href || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const vers = new URL(lien.href, window.location.href);
      const memePage = vers.pathname === window.location.pathname && vers.search === window.location.search;
      if (lien.target || lien.hasAttribute("download") || vers.origin !== window.location.origin || vers.pathname.startsWith("/fichiers/") || memePage) return;
      setDepart(`${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`);
    };
    document.addEventListener("click", partir);
    return () => document.removeEventListener("click", partir);
  }, []);

  return depart === ici ? <span className={styles.progression} role="progressbar" aria-label="Ouverture de la page" /> : null;
}
