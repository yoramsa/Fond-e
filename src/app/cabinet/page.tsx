import Link from "next/link";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SignOutButton from "@/components/auth/SignOutButton";
import { createClient } from "@/lib/supabase/server";
import { getDashboardSummary, type DossierBoardCategory } from "@/lib/workflow/dashboard";
import "./cabinet.css";

export const dynamic = "force-dynamic";

const CATEGORY_LABELS: Record<DossierBoardCategory, string> = {
  avance_automatiquement: "Avancent automatiquement",
  attente_client: "Attendent le client",
  a_valider: "Nécessitent une validation",
  en_instruction: "En instruction",
  a_regulariser: "À régulariser",
  termine: "Terminés",
  actif_sans_action: "Actifs (en cours)",
};

export default async function CabinetPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // L'espace cabinet exige l'aal2 (politiques RLS, migration 0002) : tant
  // que la session n'a pas atteint ce niveau — jamais enrôlée, ou enrôlée
  // mais pas encore vérifiée cette session —, rediriger vers l'écran de
  // double authentification plutôt que d'afficher un tableau de bord vide
  // (cabinet_members_require_aal2 bloquerait silencieusement la lecture).
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.currentLevel !== "aal2") {
    redirect("/cabinet/verification");
  }

  const { data: member } = await supabase
    .from("cabinet_members")
    .select("full_name, role, cabinet_id, cabinets(name)")
    .eq("user_id", user?.id ?? "")
    .maybeSingle();

  const cabinetId = member?.cabinet_id as string | undefined;
  const summary = cabinetId ? await getDashboardSummary(supabase, cabinetId) : { rows: [], counts: null };

  const priorityRows = summary.rows.filter((r) => r.category === "a_valider" || r.category === "a_regulariser");

  return (
    <>
      <Header />
      <main>
        <div className="wrap">
          <div className="cab-top">
            <div>
              <h1>Bonjour {member?.full_name ?? ""}</h1>
              <p className="sub">
                {(member as unknown as { cabinets?: { name: string } })?.cabinets?.name ?? "Cabinet"} ·{" "}
                {member?.role === "admin" ? "Compte administrateur" : "Compte agent"}
              </p>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <Link href="/cabinet/dossiers/importer" className="btn">
                Importer un dossier
              </Link>
              <SignOutButton />
            </div>
          </div>

          {!cabinetId ? (
            <div className="cab-empty" style={{ marginTop: 28 }}>
              Aucun cabinet associé à ce compte.
            </div>
          ) : (
            <>
              <div className="cab-counts">
                <div className="cab-count">
                  <div className="n">{summary.counts!.actifs}</div>
                  <div className="l">Dossiers actifs</div>
                </div>
                <div className="cab-count ok">
                  <div className="n">{summary.counts!.avance_automatiquement}</div>
                  <div className="l">Avancent automatiquement</div>
                </div>
                <div className="cab-count">
                  <div className="n">{summary.counts!.attente_client}</div>
                  <div className="l">Attendent le client</div>
                </div>
                <div className="cab-count warn">
                  <div className="n">{summary.counts!.a_valider}</div>
                  <div className="l">À valider</div>
                </div>
                <div className="cab-count">
                  <div className="n">{summary.counts!.en_instruction}</div>
                  <div className="l">En instruction</div>
                </div>
                <div className="cab-count danger">
                  <div className="n">{summary.counts!.a_regulariser}</div>
                  <div className="l">À régulariser</div>
                </div>
                <div className="cab-count">
                  <div className="n">{summary.counts!.termine}</div>
                  <div className="l">Terminés</div>
                </div>
              </div>

              {priorityRows.length > 0 && (
                <section className="cab-section">
                  <h2>Actions prioritaires</h2>
                  <table className="cab-table">
                    <thead>
                      <tr>
                        <th>Dossier</th>
                        <th>Étape actuelle</th>
                        <th>Action attendue</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {priorityRows.map((r) => (
                        <tr key={r.id}>
                          <td>
                            {r.societeNom || r.ref} <span style={{ color: "var(--ink2)" }}>({r.ref})</span>
                          </td>
                          <td>{r.currentStepTitle ?? "—"}</td>
                          <td>{r.nextActionLabel ?? "—"}</td>
                          <td>
                            <Link href={`/cabinet/dossiers/${r.id}`}>Ouvrir →</Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              <section className="cab-section">
                <h2>Tous les dossiers</h2>
                {summary.rows.length === 0 ? (
                  <div className="cab-empty">Aucun dossier pour l&apos;instant. Importez votre premier dossier pour commencer.</div>
                ) : (
                  <table className="cab-table">
                    <thead>
                      <tr>
                        <th>Dossier</th>
                        <th>Forme</th>
                        <th>Mode</th>
                        <th>Statut</th>
                        <th>Étape actuelle</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.rows.map((r) => (
                        <tr key={r.id}>
                          <td>
                            {r.societeNom || r.ref} <span style={{ color: "var(--ink2)" }}>({r.ref})</span>
                          </td>
                          <td>{r.forme ?? "—"}</td>
                          <td>{r.workflowMode === "autonome" ? "Autonome" : "Assisté"}</td>
                          <td>
                            <span className={`cab-badge ${r.category}`}>{CATEGORY_LABELS[r.category]}</span>
                          </td>
                          <td>{r.currentStepTitle ?? "—"}</td>
                          <td>
                            <Link href={`/cabinet/dossiers/${r.id}`}>Ouvrir →</Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
