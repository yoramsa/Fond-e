-- Légalgo B2B — Multi-tenant (Phase 0 de la refonte)
--
-- L'existant (migrations 0001-0003) suppose un seul cabinet : tout membre
-- de cabinet voit tous les dossiers. Cette migration introduit les
-- cabinets comme tenants et resserre les politiques RLS en conséquence,
-- sans perdre les données déjà en base (rattachées à un cabinet par
-- défaut, "cabinet-historique").

-- ---------------------------------------------------------------------
-- cabinets
-- ---------------------------------------------------------------------
create table public.cabinets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  brand jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.cabinets is
  'Un cabinet d''expertise comptable = un tenant. Isolation stricte via les politiques RLS ci-dessous.';
comment on column public.cabinets.brand is
  'Personnalisation visuelle du portail client (logo, couleurs) — section 16 du cahier des charges. Non exploité par l''UI cette phase.';

-- Conserve les données déjà en base (version actuellement en ligne) sous
-- un tenant par défaut plutôt que de les perdre ou de bloquer la migration.
insert into public.cabinets (slug, name)
values ('cabinet-historique', 'Cabinet (import historique, à renommer)')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------
-- cabinet_members : un membre appartient à exactement un cabinet
-- ---------------------------------------------------------------------
alter table public.cabinet_members
  add column cabinet_id uuid references public.cabinets (id) on delete cascade;

update public.cabinet_members
  set cabinet_id = (select id from public.cabinets where slug = 'cabinet-historique')
  where cabinet_id is null;

alter table public.cabinet_members
  alter column cabinet_id set not null;

create index cabinet_members_cabinet_id_idx on public.cabinet_members (cabinet_id);

-- ---------------------------------------------------------------------
-- dossiers : rattachés à un cabinet (table pivot pour le scoping des
-- tables enfants : associes, pieces, dossier_log, dossier_notes, messages)
-- ---------------------------------------------------------------------
alter table public.dossiers
  add column cabinet_id uuid references public.cabinets (id) on delete restrict;

update public.dossiers
  set cabinet_id = (select id from public.cabinets where slug = 'cabinet-historique')
  where cabinet_id is null;

alter table public.dossiers
  alter column cabinet_id set not null;

create index dossiers_cabinet_id_idx on public.dossiers (cabinet_id);

-- ---------------------------------------------------------------------
-- fonction utilitaire : cabinet de l'utilisateur authentifié courant
-- ---------------------------------------------------------------------
create function public.current_cabinet_id()
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select cabinet_id from public.cabinet_members
  where user_id = auth.uid() and active
  limit 1;
$$;

revoke execute on function public.current_cabinet_id() from public;
grant execute on function public.current_cabinet_id() to authenticated;

-- ---------------------------------------------------------------------
-- cabinet_members : resserrage des politiques (un membre ne voit/gère
-- que les membres de son propre cabinet)
-- ---------------------------------------------------------------------
alter policy cabinet_members_select on public.cabinet_members
  using (public.is_cabinet_member() and cabinet_id = public.current_cabinet_id());

alter policy cabinet_members_admin_write on public.cabinet_members
  using (public.is_cabinet_admin() and cabinet_id = public.current_cabinet_id())
  with check (public.is_cabinet_admin() and cabinet_id = public.current_cabinet_id());

-- ---------------------------------------------------------------------
-- dossiers : un membre de cabinet ne voit/modifie que les dossiers de
-- son propre cabinet (le client garde l'accès à son propre dossier,
-- inchangé)
-- ---------------------------------------------------------------------
alter policy dossiers_cabinet_select on public.dossiers
  using (public.is_cabinet_member() and cabinet_id = public.current_cabinet_id());

alter policy dossiers_cabinet_update on public.dossiers
  using (public.is_cabinet_member() and cabinet_id = public.current_cabinet_id())
  with check (public.is_cabinet_member() and cabinet_id = public.current_cabinet_id());

-- un client crée son dossier dans un cabinet donné (ex. via un lien
-- d'invitation propre au cabinet) : le cabinet_id doit être renseigné à
-- l'insertion, jamais déduit côté client.
alter policy dossiers_client_insert on public.dossiers
  with check (client_id = auth.uid() and cabinet_id is not null);

-- ---------------------------------------------------------------------
-- associes / pieces / dossier_log / dossier_notes / messages : scoping
-- par cabinet via le dossier parent (pas de colonne cabinet_id dupliquée
-- sur ces tables : une seule source de vérité, le dossier).
-- ---------------------------------------------------------------------
alter policy associes_cabinet_access on public.associes
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = associes.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = associes.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

alter policy pieces_cabinet_access on public.pieces
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = pieces.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  )
  with check (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = pieces.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

alter policy piece_access_log_cabinet_select on public.piece_access_log
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.pieces p
      join public.dossiers d on d.id = p.dossier_id
      where p.id = piece_access_log.piece_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

alter policy dossier_log_cabinet_select on public.dossier_log
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_log.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

alter policy dossier_notes_cabinet_select on public.dossier_notes
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_notes.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

alter policy dossier_notes_cabinet_insert on public.dossier_notes
  with check (
    public.is_cabinet_member()
    and author_id = auth.uid()
    and exists (
      select 1 from public.dossiers d
      where d.id = dossier_notes.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

alter policy messages_cabinet_select on public.messages
  using (
    public.is_cabinet_member()
    and exists (
      select 1 from public.dossiers d
      where d.id = messages.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

alter policy messages_cabinet_insert on public.messages
  with check (
    public.is_cabinet_member()
    and sender_id = auth.uid()
    and sender_role = 'cabinet'
    and exists (
      select 1 from public.dossiers d
      where d.id = messages.dossier_id and d.cabinet_id = public.current_cabinet_id()
    )
  );

-- ---------------------------------------------------------------------
-- storage.objects (bucket "pieces") : nouvelle convention de chemin
-- "<cabinet_id>/<dossier_id>/<piece_id>/<nom>" — ajoute le cabinet au
-- premier segment pour que le scoping s'applique aussi au stockage.
-- ---------------------------------------------------------------------
alter policy pieces_bucket_client_select on storage.objects
  using (
    bucket_id = 'pieces'
    and exists (
      select 1 from public.dossiers d
      where d.id::text = (storage.foldername(name))[2]
        and d.client_id = auth.uid()
    )
  );

alter policy pieces_bucket_client_insert on storage.objects
  with check (
    bucket_id = 'pieces'
    and exists (
      select 1 from public.dossiers d
      where d.id::text = (storage.foldername(name))[2]
        and d.client_id = auth.uid()
    )
  );

alter policy pieces_bucket_cabinet_select on storage.objects
  using (
    bucket_id = 'pieces'
    and public.is_cabinet_member()
    and (storage.foldername(name))[1] = public.current_cabinet_id()::text
  );

comment on column public.cabinets.active is
  'Un cabinet désactivé perd tout accès (ses membres restent en base pour l''audit, mais is_cabinet_member() doit être combiné à cabinets.active côté applicatif si besoin de blocage immédiat).';
