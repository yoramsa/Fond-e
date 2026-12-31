// Beaucoup de dossiers : les listes se calculent, restent rapides et ne perdent rien. Les temps sont ceux de cette machine.
const { chromium } = require("playwright");
const { passerCode } = require("../second-code.cjs");
const { BASE, url, key, pw, navigateur } = require("../outils.cjs");
const NOMBRE = 400;
const LIMITE_MS = 2500;
let rates = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) rates += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai ? "" : ` -> ${String(detail).slice(0, 300)}`}`);
};

(async () => {
  const { sql, connecter } = await import("../base.mjs");
  const delta = await connecter({ url, cle: key }, "test.cabinet.delta@legalgo-test.local", pw);
  const { cabinet_id } = (await delta.client.from("cabinet_members").select("cabinet_id").eq("user_id", delta.id).single()).data;
  const { error } = await delta.client.from("dossiers").insert(
    Array.from({ length: NOMBRE }, (_, i) => ({
      cabinet_id, formality_type: "creation_sasu", client_full_name: `Volume ${String(i).padStart(3, "0")}`, client_email: `volume${i}@exemple.fr`,
      company_name: `Société Volume ${i}`, created_by: delta.id, contact_autorise: i % 2 === 0,
    })),
  );
  if (error) throw error;
  const b = await chromium.launch(navigateur);
  try {
    const entrer = async (email, fin) => {
      const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
      p.setDefaultTimeout(30000);
      await p.goto(`${BASE}/connexion`);
      await p.fill("#email", `${email}@legalgo-test.local`);
      await p.fill("#password", pw);
      await p.getByRole("button", { name: "Se connecter" }).click();
      await passerCode(p, pw, `${email}@legalgo-test.local`);
      await p.waitForURL(fin);
      return p;
    };
    const [cabinet, equipe] = await Promise.all([entrer("test.cabinet.delta", "**/cabinet"), entrer("test.equipe.lea", "**/equipe")]);
    const restants = () => Number(sql(`select count(*) from public.dossiers d left join public.suivi_dossiers s on s.dossier_id = d.id where d.cabinet_id = '${cabinet_id}' and coalesce(s.perime, true)`));
    let visites = 0;
    while (restants() > 0 && visites < 40) {
      await cabinet.goto(`${BASE}/cabinet/formalites`);
      visites += 1;
    }
    ok(`${NOMBRE} dossiers classés en quelques visites`, restants() === 0, `${restants()} restants après ${visites} visites`);
    console.log(`  ${visites} visites`);
    for (const [p, chemin] of [[cabinet, "/cabinet"], [cabinet, "/cabinet/formalites"], [cabinet, "/cabinet/formalites?q=Volume+250"], [cabinet, "/cabinet/clients"], [cabinet, "/cabinet/documents"],
      [equipe, "/equipe"], [equipe, "/equipe/attente"], [equipe, "/equipe/dossiers"], [equipe, "/equipe/dossiers?q=Volume+250"]]) {
      const temps = [];
      for (let i = 0; i < 3; i += 1) {
        const debut = Date.now();
        await p.goto(BASE + chemin);
        temps.push(Date.now() - debut);
      }
      const median = temps.sort((x, y) => x - y)[1];
      console.log(`  ${chemin} : ${median} ms`);
      ok(`${chemin} : affichée en moins de ${LIMITE_MS / 1000} s`, median < LIMITE_MS, `${temps.join(", ")} ms`);
    }
    await cabinet.goto(`${BASE}/cabinet/formalites?q=Volume+250`);
    ok("un dossier parmi tous est retrouvé", (await cabinet.locator("main").innerText()).includes("Société Volume 250"));
    await cabinet.goto(`${BASE}/cabinet/formalites`);
    const texte = await cabinet.locator("main").innerText();
    const lignes = await cabinet.locator("main a[href*='/cabinet/dossiers/']").count();
    ok("la liste est découpée en pages, et compte tout", Number(texte.match(/Toutes\s+(\d+)/)?.[1]) >= NOMBRE && lignes < 100 && (await cabinet.locator("main a[href*='page=2']").count()) > 0, `${lignes} lignes`);
  } finally {
    await b.close();
  }
  if (rates) process.exitCode = 1;
})().catch((e) => {
  console.log("FATAL", String(e.stack ?? JSON.stringify(e)).slice(0, 600));
  process.exitCode = 1;
});
