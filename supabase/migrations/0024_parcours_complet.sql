-- 0024 : le parcours complet d'une SASU, du texte validé à la livraison.
-- Ce qui n'existait nulle part : les versions des textes et chaque décision prise dessus, le dépôt à l'INPI, les demandes
-- du greffe, et la clôture. Le reste (pièces, réponses, signatures) passe par ce qui existe déjà.
-- Légalgo n'est relié à aucun organisme : ces lignes disent ce qu'une personne de l'équipe a fait et constaté.

-- 1. Une version de texte : ce qui a été soumis, mot pour mot. Jamais modifiée.
create table public.versions_textes (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  code text not null check (code ~ '^[a-z_]{2,60}$'),
  numero smallint not null check (numero > 0),
  empreinte text not null check (empreinte ~ '^[0-9a-f]{16}$'),
  texte text not null check (char_length(texte) between 1 and 200000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (dossier_id, code, numero),
  unique (dossier_id, code, empreinte)
);
create index versions_textes_cabinet_id_idx on public.versions_textes (cabinet_id);
create index versions_textes_created_by_idx on public.versions_textes (created_by);

-- 2. Chaque décision sur un texte, dans l'ordre. `informations` ne garde que la dernière : ici, rien ne s'efface.
create table public.decisions_textes (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  code text not null,
  valeur text not null,
  origine text not null check (origine in ('client', 'cabinet', 'equipe')),
  auteur uuid references auth.users (id) on delete set null,
  le timestamptz not null default clock_timestamp()
);
create index decisions_textes_dossier_id_idx on public.decisions_textes (dossier_id, le);
create index decisions_textes_cabinet_id_idx on public.decisions_textes (cabinet_id);
create index decisions_textes_auteur_idx on public.decisions_textes (auteur);

create function interne.garder_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.code = 'statuts_valides' or new.code ~ '^(valide|envoi)_' or new.code in ('signature_envoi', 'statuts_conformes', 'accord_recu_de') then
    insert into public.decisions_textes (dossier_id, cabinet_id, code, valeur, origine, auteur)
    values (new.dossier_id, new.cabinet_id, new.code, new.valeur, new.origine, new.updated_by);
  end if;
  return null;
end;
$$;
create trigger informations_decisions after insert or update on public.informations
  for each row execute function interne.garder_decision();

-- Les décisions déjà prises : leur dernière valeur, à leur date.
insert into public.decisions_textes (dossier_id, cabinet_id, code, valeur, origine, auteur, le)
select dossier_id, cabinet_id, code, valeur, origine, updated_by, updated_at from public.informations
where code in ('statuts_valides', 'signature_envoi') or code ~ '^valide_';

-- 3. Le dépôt à l'INPI, et ce que le greffe en a fait. Un rejet oblige à déposer de nouveau : le premier reste.
create table public.depots (
  id uuid primary key,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  reference text not null check (char_length(trim(reference)) between 2 and 100),
  depose_le date not null,
  etat text not null default 'en_cours' check (etat in ('en_cours', 'accepte', 'rejete')),
  decide_le date,
  motif text check (char_length(motif) <= 1000),
  -- La preuve remise par le Guichet unique. Chaque dépôt a la sienne.
  document_id uuid unique references public.documents (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((etat = 'en_cours') = (decide_le is null)),
  check (etat <> 'rejete' or motif is not null)
);
create index depots_dossier_id_idx on public.depots (dossier_id);
create index depots_cabinet_id_idx on public.depots (cabinet_id);
create index depots_created_by_idx on public.depots (created_by);
create unique index depots_un_seul on public.depots (dossier_id) where etat <> 'rejete';

-- Une demande du greffe. L'objectif de 48 heures est compté à partir de sa réception.
create table public.regularisations (
  id uuid primary key,
  depot_id uuid not null references public.depots (id) on delete cascade,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  recue_le timestamptz not null,
  objectif_le timestamptz not null,
  motif text not null check (char_length(trim(motif)) between 1 and 1000),
  repondue_le timestamptz,
  reponse text check (char_length(reponse) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((repondue_le is null) = (reponse is null))
);
create index regularisations_depot_id_idx on public.regularisations (depot_id);
create index regularisations_dossier_id_idx on public.regularisations (dossier_id);
create index regularisations_cabinet_id_idx on public.regularisations (cabinet_id);
create index regularisations_created_by_idx on public.regularisations (created_by);
create unique index regularisations_une_ouverte on public.regularisations (depot_id) where repondue_le is null;

-- 4. La livraison au cabinet, qui clôt le dossier. Une réouverture la garde, avec son motif.
create table public.clotures (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  documents uuid[] not null check (cardinality(documents) > 0),
  cloture_le timestamptz not null default now(),
  par uuid references auth.users (id) on delete set null,
  rouverte_le timestamptz,
  motif text check (char_length(motif) <= 500),
  check ((rouverte_le is null) = (motif is null))
);
create index clotures_dossier_id_idx on public.clotures (dossier_id);
create index clotures_cabinet_id_idx on public.clotures (cabinet_id);
create index clotures_par_idx on public.clotures (par);
create unique index clotures_une_seule on public.clotures (dossier_id) where rouverte_le is null;

-- 5. Lecture seule, chacun chez soi. Tout s'écrit par les fonctions ci-dessous.
do $$
declare
  t text;
begin
  foreach t in array array['versions_textes', 'decisions_textes', 'depots', 'regularisations', 'clotures'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()))', t || '_select', t);
  end loop;
  foreach t in array array['depots', 'regularisations', 'clotures'] loop
    execute format('create trigger %I after insert or update on public.%I for each row execute function interne.perimer_suivi(''dossier_id'')', t || '_suivi', t);
  end loop;
end;
$$;

-- 6. Un dossier clos ne change plus. Il faut d'abord le rouvrir, avec un motif.
create function interne.dossier_clos(p_dossier_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clotures where dossier_id = p_dossier_id and rouverte_le is null);
$$;
create function interne.refuser_si_clos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if interne.dossier_clos(new.dossier_id) then
    raise exception 'Ce dossier est clos. Rouvrez-le pour le modifier.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger documents_clos before insert or update of manual_type on public.documents for each row execute function interne.refuser_si_clos();
create trigger informations_clos before insert or update of valeur, origine on public.informations for each row execute function interne.refuser_si_clos();
create trigger verifications_clos before insert or update of valeur, empreinte, cible on public.verifications for each row execute function interne.refuser_si_clos();
create trigger demandes_clos before insert on public.demandes for each row execute function interne.refuser_si_clos();
create trigger depots_clos before insert or update of etat, decide_le, motif, reference, depose_le on public.depots for each row execute function interne.refuser_si_clos();
create trigger regularisations_clos before insert or update of repondue_le, reponse, motif on public.regularisations for each row execute function interne.refuser_si_clos();

-- Annuler une vérification change aussi le dossier. Sa suppression avec le dossier entier reste possible.
create function interne.refuser_annulation_si_clos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if interne.dossier_clos(old.dossier_id) and exists (select 1 from public.dossiers where id = old.dossier_id) then
    raise exception 'Ce dossier est clos. Rouvrez-le pour le modifier.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger verifications_annulation_clos before delete on public.verifications for each row execute function interne.refuser_annulation_si_clos();

-- 7. Garder la version d'un texte au moment où il est soumis, validé ou envoyé. Le texte vient de notre serveur, signé.
create function public.garder_version(p_ordre text, p_signature text)
returns smallint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'garder_version');
  v_dossier public.dossiers;
  v_numero smallint;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select * into strict v_dossier from public.dossiers where id = (v ->> 'dossier_id')::uuid for update;
  select numero into v_numero from public.versions_textes
  where dossier_id = v_dossier.id and code = v ->> 'code' and empreinte = v ->> 'empreinte';
  if found then
    return v_numero;
  end if;
  insert into public.versions_textes (dossier_id, cabinet_id, code, numero, empreinte, texte, created_by)
  select v_dossier.id, v_dossier.cabinet_id, v ->> 'code', coalesce(max(numero), 0) + 1, v ->> 'empreinte', v ->> 'texte', auth.uid()
  from public.versions_textes where dossier_id = v_dossier.id and code = v ->> 'code'
  returning numero into v_numero;
  perform interne.journaliser(v_dossier.cabinet_id, v_dossier.id, 'utilisateur', 'metier', 'version_gardee',
    'Version ' || v_numero || ' du texte « ' || (v ->> 'code') || ' » gardée par l''équipe Légalgo.',
    jsonb_build_object('code', v ->> 'code', 'numero', v_numero, 'empreinte', v ->> 'empreinte'));
  return v_numero;
end;
$$;

-- 8. Le dépôt. L'identifiant choisi par la page évite tout doublon.
create function public.noter_depot(p_id uuid, p_dossier_id uuid, p_reference text, p_depose_le date, p_document_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select cabinet_id into strict v_cabinet from public.dossiers where id = p_dossier_id for update;
  if p_depose_le > (now() at time zone 'Europe/Paris')::date then
    raise exception 'La date du dépôt est dans le futur.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.depots where id = p_id) then
    return;
  end if;
  if exists (select 1 from public.depots where dossier_id = p_dossier_id and etat <> 'rejete') then
    raise exception 'Un dépôt est déjà en cours dans ce dossier.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.documents where id = p_document_id and dossier_id = p_dossier_id)
    or exists (select 1 from public.depots where document_id = p_document_id) then
    raise exception 'Ajoutez la preuve de ce dépôt.' using errcode = 'P0001';
  end if;
  insert into public.depots (id, dossier_id, cabinet_id, reference, depose_le, document_id, created_by)
  values (p_id, p_dossier_id, v_cabinet, trim(p_reference), p_depose_le, p_document_id, auth.uid());
  perform interne.journaliser(v_cabinet, p_dossier_id, 'utilisateur', 'metier', 'depot_note',
    'Dépôt à l''INPI noté par l''équipe Légalgo, référence ' || trim(p_reference) || '.', jsonb_build_object('depot_id', p_id));
end;
$$;

create function public.noter_regularisation(p_id uuid, p_depot_id uuid, p_recue_le timestamptz, p_motif text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.depots;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select * into strict d from public.depots where id = p_depot_id for update;
  if exists (select 1 from public.regularisations where id = p_id) then
    return;
  end if;
  if d.etat <> 'en_cours' then
    raise exception 'Le greffe a déjà rendu sa décision sur ce dépôt.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.regularisations where depot_id = d.id and repondue_le is null) then
    raise exception 'Une demande du greffe attend déjà votre réponse.' using errcode = 'P0001';
  end if;
  if p_recue_le > now() + interval '5 minutes' or p_recue_le < d.depose_le::timestamp at time zone 'Europe/Paris' then
    raise exception 'La demande du greffe arrive après le dépôt, et pas dans le futur.' using errcode = 'P0001';
  end if;
  insert into public.regularisations (id, depot_id, dossier_id, cabinet_id, recue_le, objectif_le, motif, created_by)
  values (p_id, d.id, d.dossier_id, d.cabinet_id, p_recue_le, p_recue_le + interval '48 hours', trim(p_motif), auth.uid());
  perform interne.journaliser(d.cabinet_id, d.dossier_id, 'utilisateur', 'metier', 'greffe_demande',
    'Le greffe demande une correction. Noté par l''équipe Légalgo.', jsonb_build_object('depot_id', d.id, 'regularisation_id', p_id));
end;
$$;

create function public.repondre_regularisation(p_id uuid, p_reponse text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.regularisations;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  if nullif(trim(p_reponse), '') is null then
    raise exception 'Dites ce que vous avez répondu au greffe.' using errcode = 'P0001';
  end if;
  update public.regularisations set repondue_le = now(), reponse = trim(p_reponse) where id = p_id and repondue_le is null returning * into r;
  if found then
    perform interne.journaliser(r.cabinet_id, r.dossier_id, 'utilisateur', 'metier', 'greffe_reponse',
      'Réponse au greffe notée par l''équipe Légalgo' || case when r.repondue_le <= r.objectif_le then ', dans les 48 heures.' else ', après les 48 heures.' end,
      jsonb_build_object('depot_id', r.depot_id, 'regularisation_id', r.id));
  end if;
end;
$$;

create function public.decider_depot(p_id uuid, p_etat text, p_decide_le date, p_motif text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.depots;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select * into strict d from public.depots where id = p_id for update;
  if d.etat = p_etat then
    return;
  end if;
  if d.etat <> 'en_cours' or p_etat not in ('accepte', 'rejete') then
    raise exception 'La décision du greffe est déjà notée.' using errcode = 'P0001';
  end if;
  if p_decide_le < d.depose_le or p_decide_le > (now() at time zone 'Europe/Paris')::date then
    raise exception 'La décision arrive après le dépôt, et pas dans le futur.' using errcode = 'P0001';
  end if;
  if p_etat = 'rejete' and nullif(trim(p_motif), '') is null then
    raise exception 'Notez le motif du rejet.' using errcode = 'P0001';
  end if;
  if p_etat = 'accepte' and exists (select 1 from public.regularisations where depot_id = d.id and repondue_le is null) then
    raise exception 'Une demande du greffe attend encore votre réponse.' using errcode = 'P0001';
  end if;
  update public.depots set etat = p_etat, decide_le = p_decide_le, motif = nullif(trim(p_motif), '') where id = d.id;
  if p_etat = 'rejete' then
    update public.regularisations set repondue_le = now(), reponse = 'Dépôt rejeté avant la réponse.' where depot_id = d.id and repondue_le is null;
  end if;
  perform interne.journaliser(d.cabinet_id, d.dossier_id, 'utilisateur', 'metier', case p_etat when 'accepte' then 'depot_accepte' else 'depot_rejete' end,
    case p_etat when 'accepte' then 'Le greffe a accepté le dossier.' else 'Le greffe a rejeté le dossier.' end || ' Noté par l''équipe Légalgo.',
    jsonb_build_object('depot_id', d.id));
end;
$$;

-- 9. Clore : le serveur a vérifié tout le parcours et signe la liste des documents remis. La base revérifie l'essentiel.
create function public.cloturer_dossier(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'cloturer');
  v_dossier public.dossiers;
  v_documents uuid[] := array(select jsonb_array_elements_text(v -> 'documents')::uuid);
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select * into strict v_dossier from public.dossiers where id = (v ->> 'dossier_id')::uuid for update;
  if interne.dossier_clos(v_dossier.id) then
    return;
  end if;
  -- Un fait arrivé depuis la vérification l'annule.
  if (select revision from public.suivi_dossiers where dossier_id = v_dossier.id) is distinct from (v ->> 'revision')::bigint then
    raise exception 'Le dossier a changé entre-temps.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.depots where dossier_id = v_dossier.id and etat = 'accepte')
    or cardinality(v_documents) = 0
    or (select count(*) from public.documents where dossier_id = v_dossier.id and id = any (v_documents)) <> cardinality(v_documents) then
    raise exception 'Il manque un élément pour clore ce dossier.' using errcode = 'P0001';
  end if;
  insert into public.clotures (dossier_id, cabinet_id, documents, par) values (v_dossier.id, v_dossier.cabinet_id, v_documents, auth.uid());
  -- Plus rien n'est attendu de personne : aucune relance ne doit partir.
  perform interne.reviser_relances(v_dossier.id);
  perform interne.journaliser(v_dossier.cabinet_id, v_dossier.id, 'utilisateur', 'metier', 'dossier_cloture',
    'Dossier remis au cabinet et clos par l''équipe Légalgo : ' || cardinality(v_documents) || ' documents.', jsonb_build_object('documents', to_jsonb(v_documents)));
end;
$$;

create function public.rouvrir_dossier(p_dossier_id uuid, p_motif text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.clotures;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  if nullif(trim(p_motif), '') is null then
    raise exception 'Dites pourquoi vous rouvrez ce dossier.' using errcode = 'P0001';
  end if;
  update public.clotures set rouverte_le = now(), motif = trim(p_motif) where dossier_id = p_dossier_id and rouverte_le is null returning * into c;
  if found then
    perform interne.journaliser(c.cabinet_id, c.dossier_id, 'utilisateur', 'metier', 'dossier_rouvert',
      'Dossier rouvert par l''équipe Légalgo.', jsonb_build_object('cloture_id', c.id));
  end if;
end;
$$;

-- 10. Une personne extérieure peut avoir la main : banque, journal, greffe. Ni l'équipe ni le client n'ont rien à faire.
alter table public.suivi_dossiers drop constraint suivi_dossiers_attendu_check;
alter table public.suivi_dossiers add constraint suivi_dossiers_attendu_check
  check (attendu in ('equipe', 'client', 'cabinet', 'legalgo', 'organisme', 'personne'));
create or replace function public.compter_formalites(p_mots text[] default '{}', p_etape text default null)
returns table (toutes bigint, vous bigint, legalgo bigint, client bigint, termine bigint, sans_reponse bigint, echeances bigint, delai smallint)
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*),
    count(*) filter (where f.demandes_cabinet > 0),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu in ('equipe', 'legalgo', 'cabinet', 'organisme')),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'client'),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'personne'),
    count(*) filter (where f.sans_reponse),
    (select count(*) from public.echeances e
     where e.cabinet_id = (select public.current_cabinet_id()) and e.faite_le is null
       and e.le <= (now() at time zone 'Europe/Paris')::date + 30),
    (select c.delai_sans_reponse from public.cabinets c where c.id = (select public.current_cabinet_id()))
  from public.file_de_travail f
  where f.cabinet_id = (select public.current_cabinet_id())
    and (p_etape is null or f.etape = p_etape)
    and not exists (select 1 from unnest(p_mots) mot where position(mot in f.mots) = 0);
$$;

-- 11. Un dossier clos n'a plus rien à demander : ses relances se terminent.
create or replace function interne.elements_restants(p_demande_id uuid)
returns setof public.demande_elements
language sql
stable
security definer
set search_path = ''
as $$
  select e.* from public.demandes q
  join public.demande_elements e on e.demande_id = q.id
  join public.suivi_dossiers s on s.dossier_id = q.dossier_id
  where q.id = p_demande_id and q.annulee_le is null
    and not interne.dossier_clos(q.dossier_id)
    and not e.id = any (s.acquis)
    and case e.genre
      when 'document' then not exists (select 1 from public.documents d where d.element_id = e.id)
      else not exists (
        select 1 from public.informations i
        where i.dossier_id = e.dossier_id and i.code = e.code and i.updated_at >= e.created_at)
    end
    and not exists (
      select 1 from public.demande_elements p join public.demandes r on r.id = p.demande_id
      where p.dossier_id = e.dossier_id and p.code = e.code and r.destinataire = q.destinataire
        and r.annulee_le is null and r.id <> q.id and (r.created_at, r.id) > (q.created_at, q.id));
$$;

-- 12. Le client voit où en est son dossier, sans le détail des échanges avec le greffe.
create or replace function public.portail_ouvrir(p_ordre text, p_signature text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_ouvrir');
  v record;
  d public.dossiers;
begin
  select * into v from interne.etat_lien(v_ordre);
  if v.etat = 'code' then
    -- Rien du dossier avant le code : ni nom, ni cabinet, ni adresse entière.
    return jsonb_build_object('etat', 'code') || interne.suivi_code(v.lien_id, v_ordre ->> 'appareil')
      || jsonb_build_object('adresse', interne.masquer_adresse((v.dossier).client_email));
  end if;
  if v.etat <> 'ouvert' then
    return jsonb_build_object('etat', v.etat);
  end if;
  d := v.dossier;
  return jsonb_build_object(
    'etat', 'ouvert',
    'cabinet', (select name from public.cabinets where id = d.cabinet_id),
    'dossier', jsonb_build_object(
      'id', d.id, 'cabinet_id', d.cabinet_id, 'formality_type', d.formality_type,
      'client_full_name', d.client_full_name, 'company_name', d.company_name, 'contact_autorise', d.contact_autorise,
      'documents', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'original_filename', x.original_filename, 'manual_type', x.manual_type,
          'size_bytes', x.size_bytes, 'created_at', x.created_at, 'origine', x.origine, 'element_id', x.element_id,
          'document_analyses', (
            select jsonb_build_object('status', a.status, 'started_at', a.started_at, 'result', a.result,
                                      'error_human', a.error_human, 'retryable', a.retryable)
            from public.document_analyses a where a.document_id = x.id)))
        from public.documents x where x.dossier_id = d.id), '[]'),
      'verifications', coalesce((
        select jsonb_agg(jsonb_build_object('document_id', x.document_id, 'cible', x.cible, 'empreinte', x.empreinte, 'valeur', x.valeur))
        from public.verifications x where x.dossier_id = d.id), '[]'),
      'informations', coalesce((
        select jsonb_agg(jsonb_build_object('code', x.code, 'valeur', x.valeur, 'origine', x.origine, 'updated_at', x.updated_at))
        from public.informations x where x.dossier_id = d.id), '[]'),
      'demandes', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'destinataire', x.destinataire, 'message', x.message, 'created_at', x.created_at, 'annulee_le', x.annulee_le,
          'demande_elements', (
            select jsonb_agg(jsonb_build_object('id', e.id, 'genre', e.genre, 'code', e.code, 'libelle', e.libelle, 'aide', e.aide,
                                                'provisoire', e.provisoire, 'rang', e.rang, 'created_at', e.created_at))
            from public.demande_elements e where e.demande_id = x.id)))
        from public.demandes x where x.dossier_id = d.id and x.destinataire = 'client'), '[]'),
      'liens_client', '[]'::jsonb,
      -- Ce qu'il faut pour situer le dossier dans ses étapes : ni référence, ni motif, ni document remis.
      'depots', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.id, 'etat', x.etat, 'document_id', x.document_id, 'regularisations', '[]'::jsonb))
        from public.depots x where x.dossier_id = d.id), '[]'),
      'clotures', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.id, 'rouverte_le', x.rouverte_le, 'documents', '[]'::jsonb))
        from public.clotures x where x.dossier_id = d.id and x.rouverte_le is null), '[]')
    )
  );
end;
$$;

-- 13. Le cabinet suit le dépôt et la remise dans son historique. Les versions gardées restent le travail de l'équipe.
create or replace function public.historique_cabinet(
  p_dossier_id uuid default null, p_client_id uuid default null, p_societe_id uuid default null,
  p_avant timestamptz default null, p_avant_id uuid default null, p_limite integer default 40)
returns table (
  id uuid, dossier_id uuid, le timestamptz, role text, auteur text, type text, nom text,
  document_id uuid, document text, destinataire text, elements text[], informations text[])
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.dossier_id, e.created_at, coalesce(e.actor_role, case e.actor_type when 'systeme' then 'systeme' else 'cabinet' end),
    case when e.actor_role = 'cabinet' then m.nom end,
    e.event_type, coalesce(nullif(d.company_name, ''), d.client_full_name),
    doc.id, doc.original_filename, dem.destinataire,
    (select array_agg(x.libelle order by x.rang) from public.demande_elements x where x.demande_id = dem.id),
    case when e.event_type = 'reponses_recues'
      then array(select jsonb_array_elements_text(case jsonb_typeof(e.detail -> 'informations') when 'array' then e.detail -> 'informations' else '[]' end)) end
  from public.dossiers d
  join public.dossier_events e on e.dossier_id = d.id
  left join public.cabinet_members m on m.user_id = e.actor_user_id and m.cabinet_id = d.cabinet_id
  left join public.documents doc on doc.dossier_id = d.id and doc.id::text = e.detail ->> 'document_id'
  left join public.demandes dem on dem.dossier_id = d.id and dem.id::text = e.detail ->> 'demande_id'
  where d.cabinet_id = (select public.current_cabinet_id())
    and num_nonnulls(p_dossier_id, p_client_id, p_societe_id) = 1
    and (p_dossier_id is null or d.id = p_dossier_id)
    and (p_client_id is null or d.client_id = p_client_id)
    and (p_societe_id is null or d.societe_id = p_societe_id)
    and e.category = 'metier'
    and e.event_type in ('dossier_cree', 'contact_client_autorise', 'contact_client_refuse', 'document_depose', 'document_lu',
      'verification_humaine', 'demande_validee', 'demande_annulee', 'lien_client_cree', 'lien_client_coupe',
      'lien_client_ouvert', 'reponses_recues', 'dossier_affecte',
      'courriel_envoye', 'relance_envoyee', 'courriel_echec', 'adresse_client_corrigee', 'collaborateur_designe',
      'depot_note', 'greffe_demande', 'greffe_reponse', 'depot_accepte', 'depot_rejete', 'dossier_cloture', 'dossier_rouvert')
    and (p_avant is null or (e.created_at, e.id) < (p_avant, p_avant_id))
  order by e.created_at desc, e.id desc
  limit least(greatest(p_limite, 1), 200);
$$;

-- 14. Droits.
revoke execute on function
  public.garder_version(text, text), public.noter_depot(uuid, uuid, text, date, uuid), public.noter_regularisation(uuid, uuid, timestamptz, text),
  public.repondre_regularisation(uuid, text), public.decider_depot(uuid, text, date, text), public.cloturer_dossier(text, text),
  public.rouvrir_dossier(uuid, text)
  from public, anon;
grant execute on function
  public.garder_version(text, text), public.noter_depot(uuid, uuid, text, date, uuid), public.noter_regularisation(uuid, uuid, timestamptz, text),
  public.repondre_regularisation(uuid, text), public.decider_depot(uuid, text, date, text), public.cloturer_dossier(text, text),
  public.rouvrir_dossier(uuid, text)
  to authenticated;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
