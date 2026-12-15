import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ImportDropzone from "./ImportDropzone";
import "../../cabinet.css";

export const dynamic = "force-dynamic";

export default function ImporterDossierPage() {
  return (
    <>
      <Header />
      <main className="wrap cab-import-page">
        <p className="sub">
          <Link href="/cabinet">&larr; Retour au tableau de bord</Link>
        </p>
        <h1>Importer un dossier</h1>
        <p className="sub">
          Déposez les pièces du client : Légalgo les classe, détecte les doublons et les incohérences, puis démarre
          automatiquement le parcours de création SASU. Vous pourrez compléter les pièces manquantes par la suite.
        </p>
        <section className="cab-section">
          <ImportDropzone />
        </section>
      </main>
      <Footer />
    </>
  );
}
