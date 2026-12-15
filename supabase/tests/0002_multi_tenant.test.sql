-- Tests d'isolation multi-cabinet (Phase 0 de la refonte B2B)
--
-- À exécuter avec la stack Supabase locale :
--   supabase start
--   supabase test db
--
-- Deux cabinets fictifs, chacun avec son propre dossier ; vérifie
-- qu'aucun des deux ne voit, ne modifie ni ne peut créer de contenu
-- rattaché à l'autre — dossiers, pièces, notes, journal, événements de
-- workflow, résultats de règles, stockage.

begin;
select plan(13);

-- ---------------------------------------------------------------------
-- fixtures : deux cabinets, un dossier chacun
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a001', 'admin-a@cabinet-a.example'),
  ('00000000-0000-0000-0000-00000000b001', 'admin-b@cabinet-b.example'),
  ('00000000-0000-0000-0000-00000000c001', 'client-a@example.com');

insert into public.cabinets (id, slug, name) values
  ('90000000-0000-0000-0000-00000000a001', 'cabinet-a-test', 'Cabinet A (test)'),
  ('90000000-0000-0000-0000-00000000b001', 'cabinet-b-test', 'Cabinet B (test)');

insert into public.cabinet_members (user_id, cabinet_id, full_name, role) values
  ('00000000-0000-0000-0000-00000000a001', '90000000-0000-0000-0000-00000000a001', 'Admin A', 'admin'),
  ('00000000-0000-0000-0000-00000000b001', '90000000-0000-0000-0000-00000000b001', 'Admin B', 'admin');

set local role postgres;
insert into public.dossiers (id, client_id, client_email, type, forme, societe_nom, cabinet_id)
values ('10000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000c001', 'client-a@example.com', 'creation', 'SASU', 'Dossier Cabinet A', '90000000-0000-0000-0000-00000000a001');

insert into public.dossier_notes (dossier_id, author_id, body)
values ('10000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000a001', 'Note interne cabinet A');

insert into public.dossier_log (dossier_id, actor_id, label, visible_to_client)
values ('10000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000a001', 'Dossier reçu', true);

insert into public.workflow_events (dossier_id, task_code, to_status, actor)
values ('10000000-0000-0000-0000-00000000a001', 't1_import_dossier', 'terminee', 'system');

insert into public.legal_rules (code, description, severity, check_key)
values ('test_rule_isolation', 'Règle de test isolation', 'avertissement', 'test_only')
on conflict (code) do nothing;

insert into public.dossier_rule_results (dossier_id, legal_rule_id, status, message)
select '10000000-0000-0000-0000-00000000a001', id, 'conforme', 'ok'
from public.legal_rules where code = 'test_rule_isolation';

insert into storage.buckets (id, name, public) values ('pieces', 'pieces', false) on conflict do nothing;
insert into storage.objects (bucket_id, name)
values ('pieces', '90000000-0000-0000-0000-00000000a001/10000000-0000-0000-0000-00000000a001/piece-a/id.pdf');

create or replace function test_as(p_uid text, p_aal text default 'aal2')
returns void language plpgsql as $$
begin
  execute format(
    'set local role authenticated; set local request.jwt.claims = %L;',
    json_build_object('sub', p_uid, 'aal', p_aal)::text
  );
end;
$$;

-- ---------------------------------------------------------------------
-- cabinet B (aal2) : ne voit RIEN de ce qui appartient au cabinet A
-- ---------------------------------------------------------------------
select test_as('00000000-0000-0000-0000-00000000b001');

select is((select count(*) from public.dossiers)::int, 0, 'Cabinet B ne voit pas le dossier du cabinet A');
select is((select count(*) from public.dossier_notes)::int, 0, 'Cabinet B ne voit pas les notes du cabinet A');
select is((select count(*) from public.dossier_log)::int, 0, 'Cabinet B ne voit pas le journal du cabinet A');
select is((select count(*) from public.workflow_events)::int, 0, 'Cabinet B ne voit pas les événements de workflow du cabinet A');
select is((select count(*) from public.dossier_rule_results)::int, 0, 'Cabinet B ne voit pas les résultats de règles du cabinet A');
select is((select count(*) from public.cabinet_members)::int, 1, 'Cabinet B ne voit que ses propres membres');
select is((select count(*) from storage.objects where bucket_id = 'pieces')::int, 0, 'Cabinet B ne voit pas les pièces stockées du cabinet A');

-- cabinet B ne peut pas écrire sur le dossier du cabinet A
select throws_ok(
  $$ insert into public.dossier_notes (dossier_id, author_id, body)
     values ('10000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000b001', 'intrusion') $$,
  '42501',
  null,
  'Cabinet B ne peut pas écrire une note sur le dossier du cabinet A'
);

update public.dossiers set societe_nom = 'intrusion' where id = '10000000-0000-0000-0000-00000000a001';

reset role;
set local role postgres;
select is(
  (select societe_nom from public.dossiers where id = '10000000-0000-0000-0000-00000000a001'),
  'Dossier Cabinet A',
  'Cabinet B ne voit/modifie aucune ligne du dossier du cabinet A (RLS filtre avant l''update, vérifié hors RLS)'
);

-- ---------------------------------------------------------------------
-- cabinet A (aal2) : voit normalement ses propres données
-- ---------------------------------------------------------------------
reset role;
select test_as('00000000-0000-0000-0000-00000000a001');

select is((select count(*) from public.dossiers)::int, 1, 'Cabinet A voit son propre dossier');
select is((select count(*) from public.dossier_notes)::int, 1, 'Cabinet A voit ses propres notes');
select is((select count(*) from storage.objects where bucket_id = 'pieces')::int, 1, 'Cabinet A voit ses propres pièces stockées');

-- un membre de cabinet n'appartient qu'à un seul cabinet : vérifie que
-- current_cabinet_id() renvoie bien celui de l'appelant, pas l'autre
select is(public.current_cabinet_id(), '90000000-0000-0000-0000-00000000a001'::uuid, 'current_cabinet_id() renvoie le cabinet de l''appelant');

select * from finish();
rollback;
