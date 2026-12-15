export type ConnectorName = "inpi_guichet_unique" | "signature_electronique" | "annonce_legale" | "banque" | "facturation";

export type ConnectorCallInput = {
  cabinetId: string;
  dossierId: string;
  connector: ConnectorName;
  idempotencyKey: string;
  actorId?: string | null;
  requestSummary?: string;
};

export type ConnectorCallOutcome = {
  status: "succes" | "echec";
  responseSummary: string;
  simulated: true;
};
