"use client";

export default function Erreur({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="lg-page">
      <div className="lg-empty" role="alert">
        <b>Impossible d&apos;afficher cette page</b>
        <span>Vérifiez votre connexion puis réessayez. Vos données n&apos;ont pas été modifiées.</span>
        <button type="button" className="lg-btn primary" onClick={reset}>Réessayer</button>
      </div>
    </div>
  );
}
