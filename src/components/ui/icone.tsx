import sprite from "./icones.svg";
import type { NomIcone } from "./noms";

/** Icônes Phosphor (licence MIT), réunies dans un seul fichier gardé en mémoire par le navigateur. */

export function Icone({ nom, className, titre }: { nom: NomIcone; className?: string; titre?: string }) {
  return (
    <svg
      className={className ? `i ${className}` : "i"}
      role={titre ? "img" : undefined}
      aria-label={titre}
      aria-hidden={titre ? undefined : true}
      focusable="false"
    >
      <use href={`${sprite.src}#${nom}`} />
    </svg>
  );
}
