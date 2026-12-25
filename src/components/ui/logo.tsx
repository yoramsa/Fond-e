import styles from "./ui.module.css";

export function Logo({ clair, signe }: { clair?: boolean; signe?: boolean }) {
  const fond = clair ? "#BDE6A3" : "#183D34";
  const trait = clair ? "#0D261F" : "#BDE6A3";
  return (
    <span className={`${styles.logo} ${clair ? styles.logoClair : ""}`}>
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill={fond} />
        <path d="M9.5 7v11.2c0 1.5 1 2.3 2.3 2.3H20" fill="none" stroke={trait} strokeWidth="3" strokeLinecap="round" />
        <circle cx="19" cy="9" r="2" fill={trait} />
      </svg>
      <span className={signe ? "masque" : undefined}>Légalgo</span>
    </span>
  );
}
