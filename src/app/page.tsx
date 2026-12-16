import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <div className="wrap">
          <section className="sec" style={{ textAlign: "center", padding: "6rem 0" }}>
            <h1>Légalgo</h1>
            <p className="lead">Espace réservé aux cabinets comptables.</p>
            <div className="cta" style={{ justifyContent: "center" }}>
              <Link className="btn" href="/cabinet/connexion">
                Se connecter
              </Link>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
