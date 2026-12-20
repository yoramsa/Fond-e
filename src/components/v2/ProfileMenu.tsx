import Link from "next/link";
import Icon from "./Icon";

export default function ProfileMenu({ userName, cabinetName, compact = false }: { userName: string; cabinetName: string; compact?: boolean }) {
  const initials = (userName || "?").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <details className="lg-menu">
      <summary aria-label={`Profil de ${userName || "l'utilisateur"}`}>
        <span className="lg-av">{initials}</span>
        {!compact && (
          <span style={{ display: "grid", lineHeight: 1.2, textAlign: "left" }}>
            <b>{userName || "Mon profil"}</b>
            <small className="mute">{cabinetName}</small>
          </span>
        )}
      </summary>
      <div className="pop">
        <Link href="/cabinet/parametres">
          <Icon n="gear" />&nbsp;Paramètres
        </Link>
        <form action="/auth/deconnexion" method="post">
          <button type="submit">Se déconnecter</button>
        </form>
      </div>
    </details>
  );
}
