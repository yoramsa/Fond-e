import { Liste, type Parametres } from "./liste";

export default async function ListePage({ searchParams }: { searchParams: Promise<Parametres> }) {
  return <Liste parametres={await searchParams} />;
}
