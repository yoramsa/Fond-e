"use client";

import { useRef, useState } from "react";
import Icon from "./Icon";

type Props = { src: string; name: string; kind: "pdf" | "image" | "other"; closeHref?: string };

export default function Viewer({ src, name, kind }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const full = () => {
    const el = box.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };
  return (
    <div className="lg-viewer" ref={box}>
      <div className="bar">
        <span className="grow" title={name}>{name}</span>
        {kind === "image" && (
          <>
            <button type="button" className="lg-btn sm" aria-label="Réduire" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><Icon n="zoomout" /></button>
            <span className="mute" aria-live="polite">{Math.round(zoom * 100)} %</span>
            <button type="button" className="lg-btn sm" aria-label="Agrandir" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}><Icon n="zoomin" /></button>
          </>
        )}
        {kind !== "other" && <button type="button" className="lg-btn sm" aria-label="Plein écran" onClick={full}><Icon n="full" /></button>}
        <a className="lg-btn sm" href={src} download aria-label="Télécharger"><Icon n="download" /></a>
      </div>
      <div className="stage">
        {kind === "pdf" && !failed && <iframe src={`${src}${src.includes("?") ? "&" : "?"}inline=1`} title={name} onError={() => setFailed(true)} />}
        {kind === "image" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${src}${src.includes("?") ? "&" : "?"}inline=1`} alt={name} style={{ width: `${zoom * 100}%`, maxWidth: zoom > 1 ? "none" : "100%" }} onError={() => setFailed(true)} />
        )}
        {(kind === "other" || failed) && (
          <div className="lg-empty" style={{ border: 0 }}>
            <Icon n="doc" />
            <b>{failed ? "Aperçu indisponible" : "Aperçu non disponible pour ce format"}</b>
            <span>{failed ? "Le document n'a pas pu être affiché ici." : "Les fichiers Word et Excel ne s'affichent pas dans le navigateur."} Téléchargez-le pour l&apos;ouvrir.</span>
            <a className="lg-btn primary" href={src} download>Télécharger</a>
          </div>
        )}
      </div>
    </div>
  );
}
