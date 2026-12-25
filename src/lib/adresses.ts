import type { Route } from "next";

/** Une page d'un dossier, dans l'espace de l'équipe. */
export const adresseDossier = (id: string, suite = ""): Route => `/equipe/dossiers/${id}${suite}` as Route;

/** Sous quel nom parler d'un dossier : la société si elle est connue, sinon la personne. */
export const nomDossier = ({ company_name, client_full_name }: { company_name: string | null; client_full_name: string }): string =>
  company_name || client_full_name;
