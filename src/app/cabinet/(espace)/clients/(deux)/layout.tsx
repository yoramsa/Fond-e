import type { Metadata } from "next";
import { Zones } from "@/components/espace/zones";

export const metadata: Metadata = { title: "Clients" };

export default function DeuxZones({ liste, children }: { liste: React.ReactNode; children: React.ReactNode }) {
  return (
    <Zones nom="Clients" liste={liste}>
      {children}
    </Zones>
  );
}
