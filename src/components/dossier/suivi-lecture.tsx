"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { demanderLecture } from "@/lib/lecture-demande";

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

/**
 * Un document déposé dont la lecture n'a jamais été demandée (page fermée juste après
 * l'envoi, coupure) : la fiche la demande, une fois. La base écarte les doublons.
 */
export function ReprendreLectures({ documentIds }: { documentIds: readonly string[] }) {
  const router = useRouter();
  const demandes = useRef(new Set<string>());
  const liste = documentIds.join(" ");

  useEffect(() => {
    const oublies = liste.split(" ").filter((id) => id && !demandes.current.has(id));
    if (oublies.length === 0) return;
    for (const id of oublies) demandes.current.add(id);
    void Promise.allSettled(oublies.map((id) => demanderLecture(id))).then(() => router.refresh());
  }, [liste, router]);

  return null;
}
