export default function Ring({ state }: { state: "run" | "done" | "err" }) {
  return (
    <span className={`lg-ring ${state === "done" ? "done" : state === "err" ? "err" : ""}`} role="img" aria-label={state === "done" ? "Analyse terminée" : state === "err" ? "Erreur de lecture" : "Analyse en cours"}>
      <span className="orbit" />
      {state === "done" ? (
        <svg viewBox="0 0 32 36"><path d="M7 19l7 7 12-14" /></svg>
      ) : state === "err" ? (
        <svg viewBox="0 0 32 36"><path d="M16 9v12M16 27v.01" /></svg>
      ) : (
        <svg viewBox="0 0 32 36"><path d="M6 3h14l7 7v23H6zM20 3v7h7M11 17h11M11 23h11" /></svg>
      )}
    </span>
  );
}
