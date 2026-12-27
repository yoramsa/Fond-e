import type { Metadata } from "next";
import { Zones } from "@/components/espace/zones";

export const metadata: Metadata = { title: "Sociétés" };

export default function DeuxZones({ liste, children }: { liste: React.ReactNode; children: React.ReactNode }) {
  return (
    <Zones nom="Sociétés" liste={liste}>
      {children}
    </Zones>
  );
}
