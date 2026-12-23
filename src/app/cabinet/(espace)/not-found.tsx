import Link from "next/link";

export default function NotFound() {
  return (
    <div className="lg-page">
      <div className="lg-empty">
        <b>Élément introuvable</b>
        <span>Il n&apos;existe pas, ou vous n&apos;y avez pas accès.</span>
        <Link href="/cabinet" className="lg-btn primary">Retour à l&apos;accueil</Link>
      </div>
    </div>
  );
}
