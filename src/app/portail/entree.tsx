"use client";

import { useCallback, useEffect, useState } from "react";
import { entrerAction } from "./[acces]/actions";

export function Entree() {
  const [echec, setEchec] = useState(false);
  const entrer = useCallback(() => {
    entrerAction(window.location.hash.slice(1))
      // Remplace l'adresse : le secret ne reste pas dans l'historique.
      .then((acces) => window.location.replace(`/portail/${acces}`))
      .catch(() => setEchec(true));
  }, []);
  useEffect(() => {
    entrer();
    // Un autre lien ouvert dans le même onglet ne change que la fin de l'adresse.
    window.addEventListener("hashchange", entrer);
    return () => window.removeEventListener("hashchange", entrer);
  }, [entrer]);

  if (!echec) return <p role="status">Quelques secondes…</p>;
  return (
    <>
      <p role="alert">La connexion a été interrompue.</p>
      <button
        type="button"
        className="btn btn1"
        onClick={() => {
          setEchec(false);
          entrer();
        }}
      >
        Réessayer
      </button>
    </>
  );
}
