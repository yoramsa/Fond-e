import styles from "./ui.module.css";

function initiales(nom: string): string {
  const mots = nom.split(/[\s'’.-]+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "") + (mots.length > 1 ? mots.at(-1)![0] : (mots[0]?.[1] ?? ""))).toUpperCase();
}

/** `ton` : « societe » pour un cabinet, « vide » quand personne n'est désigné. */
export function Avatar({ nom, ton }: { nom: string | null; ton?: "societe" }) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.avatar} ${nom === null ? styles.avatarVide : ton === "societe" ? styles.avatarSociete : ""}`}
    >
      {nom === null ? "?" : initiales(nom)}
    </span>
  );
}
