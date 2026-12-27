"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { demanderLecture } from "@/lib/lecture-demande";

const INTERVALLE_MS = 2500;
/** Quand la base ne répond pas au navigateur, la page est refaite à ce rythme. */
const REPLI_MS = 10_000;
/** Au-delà, la fiche présente la lecture comme interrompue : plus rien à attendre. */
const ABANDON_MS = 6.5 * 60 * 1000;

/**
 * Tant que ces documents sont en cours de lecture et que la page est visible, demande à la base,
 * sans passer par notre serveur, s'il en reste. La fiche n'est refaite que lorsqu'une lecture finit.
 */
export function SuiviLecture({ documentIds }: { documentIds: readonly string[] }) {
  const router = useRouter();
  const liste = documentIds.join(" ");

  useEffect(() => {
    if (!liste) return;
    const ids = liste.split(" ");
    const debut = Date.now();
    let restants = ids.length;
    let minuteur: ReturnType<typeof setTimeout>;
    let arrete = false;

    const verifier = async () => {
      if (document.visibilityState === "visible") {
        const { createClient } = await import("@/lib/supabase/client");
        const { count, error } = await createClient()
          .from("document_analyses")
          .select("document_id", { count: "exact", head: true })
          .in("document_id", ids)
          .eq("status", "en_cours");
        if (arrete) return;
        const expire = Date.now() - debut > ABANDON_MS;
        // Sans réponse de la base, la fiche elle-même dira où en est la lecture.
        const muette = error !== null || count === null;
        if (muette || count < restants || expire) router.refresh();
        if (count === 0 || expire) return;
        if (muette) return programmer(REPLI_MS);
        restants = count;
      }
      programmer();
    };
    const programmer = (delai = INTERVALLE_MS) => {
      if (!arrete) minuteur = setTimeout(() => void verifier().catch(() => programmer(REPLI_MS)), delai);
    };
    programmer();
    return () => {
      arrete = true;
      clearTimeout(minuteur);
    };
  }, [liste, router]);

  return null;
}

const ATTENTES_MS = [3000, 4000, 6000, 9000, 14_000, 20_000] as const;

/** Le client n'a pas de session : sa page est refaite, de moins en moins souvent. */
export function SuiviPortail({ actif }: { actif: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!actif) return;
    let essai = 0;
    let minuteur: ReturnType<typeof setTimeout>;
    const programmer = () => {
      minuteur = setTimeout(() => {
        if (document.visibilityState === "visible") {
          router.refresh();
          essai = Math.min(essai + 1, ATTENTES_MS.length - 1);
        }
        programmer();
      }, ATTENTES_MS[essai]);
    };
    programmer();
    return () => clearTimeout(minuteur);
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
