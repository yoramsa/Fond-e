import Link from "@/components/ui/lien";
import { FileATraiter, type LigneATraiter } from "@/components/equipe/file";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { Filtres } from "@/components/espace/filtres";
import liste from "@/components/espace/liste.module.css";
import { adresse, lirePage, Pagination } from "@/components/espace/pagination";
import { rangEtape } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import { Vide } from "@/components/ui/vide";
import { nomDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import { chargerDossiers } from "@/lib/dossiers";
import { ACTIONS, type Action } from "@/lib/engine/demandes";
import { isUuid } from "@/lib/engine/documents";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { anciennete, pluriel } from "@/lib/format";
import { BLOQUANTES, prochainPas, travailFait } from "@/lib/points";
import { compterFile, lireFile, PAR_PAGE, suiviAJour } from "@/lib/suivi";

type Parametres = { a?: string; action?: string; cabinet?: string; bloques?: string; q?: string; page?: string };

export default async function ATraiterPage({ searchParams }: { searchParams: Promise<Parametres> }) {
  const personne = await requireEquipe();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const moi = parametres.a === "moi" ? personne.user.id : undefined;
  const bloques = parametres.bloques === "oui";
  const action = parametres.action && parametres.action in ACTIONS ? (parametres.action as Action) : undefined;
  const cabinet = parametres.cabinet && isUuid(parametres.cabinet) ? parametres.cabinet : undefined;
  const page = lirePage(parametres.page);

  const aCalculer = await suiviAJour();
  const [comptes, miens, { lignes, total }, cabinets] = await Promise.all([
    compterFile(personne, { responsable: moi, cabinet }),
    compterFile(personne, { responsable: personne.user.id, cabinet }),
    lireFile(
      personne,
      { attendu: ["equipe", "legalgo"], action: bloques ? BLOQUANTES : action, cabinet, responsable: moi, recherche: q, page },
      "priorite"
    ),
    personne.supabase.from("cabinets").select("id, name").order("name").limit(1000),
  ]);
  const charges = await chargerDossiers(personne.supabase, lignes.map(({ id }) => id));
  const compter = (source: typeof comptes, garder: (action: Action) => boolean = () => true) =>
    source.filter((c) => c.attendu === "equipe" && garder(c.action)).reduce((somme, { nombre }) => somme + nombre, 0);
  const aTraiter = compter(comptes);
  const arretes = compter(comptes, (a) => BLOQUANTES.includes(a));
  const enLecture = [...charges.values()].flatMap(({ evaluation }) => documentsEnLecture(evaluation));

  const presentees: LigneATraiter[] = lignes.flatMap((ligne) => {
    const charge = charges.get(ligne.id);
    if (!charge) return [];
    const { action: titre, raison, texte, lien, bloque, valeurs } = prochainPas(charge);
    return [
      {
        id: ligne.id,
        nom: nomDossier(ligne),
        client: ligne.company_name ? ligne.client_full_name : ligne.ref,
        cabinet: ligne.cabinet,
        age: anciennete(ligne.depuis),
        responsable: ligne.responsable_nom,
        occupe: ligne.attendu === "legalgo",
        rang: rangEtape(ligne.formality_type, ligne.etape),
        titre, raison, texte, lien, bloque, valeurs,
        fait: travailFait(charge).map((fait) => fait.texte),
      },
    ];
  });
  const garder = { a: parametres.a, action: parametres.action, cabinet: parametres.cabinet, q: q || undefined };
  const filtre = Boolean(q || action || cabinet || bloques);

  return (
    <>
      <SuiviLecture documentIds={enLecture} />
      <FileATraiter key={`${q}|${parametres.a}|${parametres.action}|${parametres.cabinet}|${bloques}|${page}`} lignes={presentees}>
        <div className={liste.tete}>
          <h1>{q ? pluriel(total, "dossier trouvé", "dossiers trouvés") : aTraiter === 0 ? "Rien à traiter" : pluriel(aTraiter, "dossier à traiter", "dossiers à traiter")}</h1>
          <nav className={liste.onglets} aria-label="Quels dossiers">
            <Link href={adresse("/equipe", { ...garder, a: undefined })} aria-current={moi ? undefined : "page"}>
              Toute l&apos;équipe
            </Link>
            <Link href={adresse("/equipe", { ...garder, a: "moi" })} aria-current={moi ? "page" : undefined}>
              Les miens {compter(miens)}
            </Link>
          </nav>
        </div>
        <div className={liste.barre}>
          <Filtres
            valeur={q}
            placeholder="Client, société, cabinet"
            gardes={{ a: parametres.a, bloques: bloques ? "oui" : undefined }}
            choix={[
              {
                nom: "action",
                label: "Toutes les actions",
                valeur: bloques ? "" : (action ?? ""),
                options: Object.entries(ACTIONS)
                  .filter(([cle]) => comptes.some((c) => c.attendu === "equipe" && c.action === cle) || cle === action)
                  .map(([valeur, label]) => ({ valeur, label })),
              },
              {
                nom: "cabinet",
                label: "Tous les cabinets",
                valeur: cabinet ?? "",
                options: (cabinets.data ?? []).map(({ id, name }) => ({ valeur: id, label: name })),
              },
            ]}
          />
          {arretes > 0 || bloques ? (
            <Link
              className={liste.puce}
              href={adresse("/equipe", { ...garder, action: undefined, bloques: bloques ? undefined : "oui" })}
              aria-current={bloques ? "true" : undefined}
            >
              <Icone nom="prohibit" />
              Bloqués {arretes}
            </Link>
          ) : null}
        </div>
        {aCalculer > 0 ? (
          <p className={liste.note} role="status">
            {aCalculer} dossiers sont encore en cours de mise à jour. Actualisez la page pour les classer.
          </p>
        ) : null}
        {presentees.length > 0 ? null : filtre ? (
          <Vide icone="magnifying-glass" titre="Aucun dossier trouvé">
            <p>Rien à traiter avec ces filtres.</p>
            <Link href={adresse("/equipe/dossiers", { q: q || undefined })} className="lien">
              Chercher dans tous les dossiers
            </Link>
          </Vide>
        ) : (
          <Vide icone="check-circle" titre={moi ? "Vos dossiers sont à jour" : "Tout est à jour"}>
            <p>Les prochaines actions apparaîtront ici, la plus urgente en premier.</p>
            <Link href="/equipe/attente" className="lien">
              Voir les dossiers en attente
            </Link>
          </Vide>
        )}
      </FileATraiter>
      <div className={liste.page} hidden={total <= PAR_PAGE}>
        <Pagination
          page={page}
          total={total}
          parPage={PAR_PAGE}
          lien={(cible) => adresse("/equipe", { ...parametres, page: cible > 1 ? String(cible) : undefined })}
        />
      </div>
    </>
  );
}
