import Link from "next/link";
import { notFound } from "next/navigation";
import { DossierInfos } from "@/components/dossier/dossier-infos";
import { Journal } from "@/components/journal/journal";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";
import styles from "../../../cabinet/(espace)/dossiers/[id]/page.module.css";

export default async function ConsoleDossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requirePlatformAdmin();

  if (!isUuid(id)) {
    notFound();
  }

  const [dossierResult, eventsResult] = await Promise.all([
    supabase
      .from("dossiers")
      .select("ref, formality_type, client_full_name, client_email, company_name, created_at, cabinet_id")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("dossier_events")
      .select("id, category, message_human, detail, created_at")
      .eq("dossier_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (dossierResult.error || eventsResult.error) {
    throw new Error("Lecture du dossier ou de son journal impossible.");
  }

  const dossier = dossierResult.data;
  if (!dossier) {
    notFound();
  }

  const { data: cabinet } = await supabase
    .from("cabinets")
    .select("name")
    .eq("id", dossier.cabinet_id)
    .maybeSingle();

  return (
    <div>
      <Link href="/console" className={styles.back}>
        ← Supervision
      </Link>
      <div className={styles.header}>
        <div>
          <div className={styles.ref}>{dossier.ref}</div>
          <h1 className={styles.client}>{dossier.client_full_name}</h1>
        </div>
      </div>
      <div className={styles.grid}>
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Journal du dossier</h2>
          <Journal events={eventsResult.data} />
        </div>
        <DossierInfos dossier={dossier} cabinetName={cabinet?.name} />
      </div>
    </div>
  );
}
