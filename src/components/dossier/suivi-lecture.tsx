"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const INTERVALLE_MS = 3000;

/** Actualise la fiche tant qu'une lecture est en cours et que la page est visible. */
export function SuiviLecture({ actif }: { actif: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!actif) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, INTERVALLE_MS);
    return () => clearInterval(timer);
  }, [actif, router]);

  return null;
}
