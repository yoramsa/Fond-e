import Link from "@/components/ui/lien";
import { PageSimple } from "@/components/ui/page-simple";

export default function NotFound() {
  return (
    <PageSimple icone="magnifying-glass" titre="Page introuvable">
      <p>Cet élément n&apos;existe pas ou ne vous est pas accessible.</p>
      <Link href="/" className="btn btn1">
        Retour à l&apos;accueil
      </Link>
    </PageSimple>
  );
}
