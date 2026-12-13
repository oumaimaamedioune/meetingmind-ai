-- =====================================================================
-- MeetingMind AI : réunions, décisions et tâches (étape 2)
-- À exécuter dans Supabase : SQL Editor > New query > Run
-- Peut être relancé sans danger (idempotent).
-- =====================================================================

-- ---------- Types ----------
do $$ begin
  create type public.task_status as enum ('todo', 'in_progress', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.meeting_status as enum ('draft', 'validated');
exception when duplicate_object then null; end $$;

-- ---------- Tables ----------
create table if not exists public.meetings (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies(id) on delete cascade,
  created_by   uuid not null references public.profiles(id),
  title        text not null check (char_length(title) between 1 and 200),
  meeting_date date,
  file_name    text,
  source_type  text not null default 'text' check (source_type in ('video', 'audio', 'text')),
  transcript   text not null default '',
  summary      text not null default '',
  status       public.meeting_status not null default 'draft',
  created_at   timestamptz not null default now(),
  unique (id, company_id)
);

create table if not exists public.decisions (
  id          uuid primary key default gen_random_uuid(),
  meeting_id  uuid not null,
  company_id  uuid not null,
  text        text not null check (char_length(text) > 0),
  quote       text not null default '',
  position    int not null default 0,
  foreign key (meeting_id, company_id) references public.meetings(id, company_id) on delete cascade
);

create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  meeting_id    uuid not null,
  company_id    uuid not null,
  description   text not null check (char_length(description) > 0),
  assignee_name text,
  due_date      date,
  quote         text not null default '',
  status        public.task_status not null default 'todo',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (meeting_id, company_id) references public.meetings(id, company_id) on delete cascade
);

create index if not exists meetings_company_idx  on public.meetings (company_id, created_at desc);
create index if not exists decisions_meeting_idx on public.decisions (meeting_id, position);
create index if not exists tasks_company_idx     on public.tasks (company_id, status);
create index if not exists tasks_meeting_idx     on public.tasks (meeting_id);

-- Met à jour updated_at à chaque modification d'une tâche
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists tasks_touch_updated_at on public.tasks;
create trigger tasks_touch_updated_at before update on public.tasks
  for each row execute function public.touch_updated_at();

-- ---------- Droits d'accès à l'API ----------
grant select, insert, update, delete on public.meetings  to authenticated;
grant select, insert, update, delete on public.decisions to authenticated;
grant select, insert, update, delete on public.tasks     to authenticated;

-- ---------- Row Level Security : isolation stricte par entreprise ----------
alter table public.meetings  enable row level security;
alter table public.decisions enable row level security;
alter table public.tasks     enable row level security;

-- meetings : tous les membres de l'entreprise lisent et créent ;
-- modification/suppression par l'auteur ou le responsable
drop policy if exists "meetings_select_company" on public.meetings;
create policy "meetings_select_company" on public.meetings
  for select to authenticated using (company_id = public.current_company_id());

drop policy if exists "meetings_insert_company" on public.meetings;
create policy "meetings_insert_company" on public.meetings
  for insert to authenticated
  with check (company_id = public.current_company_id() and created_by = auth.uid());

drop policy if exists "meetings_update_owner_or_admin" on public.meetings;
create policy "meetings_update_owner_or_admin" on public.meetings
  for update to authenticated
  using (company_id = public.current_company_id() and (created_by = auth.uid() or public.is_company_admin()))
  with check (company_id = public.current_company_id());

drop policy if exists "meetings_delete_owner_or_admin" on public.meetings;
create policy "meetings_delete_owner_or_admin" on public.meetings
  for delete to authenticated
  using (company_id = public.current_company_id() and (created_by = auth.uid() or public.is_company_admin()));

-- decisions
drop policy if exists "decisions_select_company" on public.decisions;
create policy "decisions_select_company" on public.decisions
  for select to authenticated using (company_id = public.current_company_id());

drop policy if exists "decisions_insert_company" on public.decisions;
create policy "decisions_insert_company" on public.decisions
  for insert to authenticated with check (company_id = public.current_company_id());

drop policy if exists "decisions_update_company" on public.decisions;
create policy "decisions_update_company" on public.decisions
  for update to authenticated
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists "decisions_delete_company" on public.decisions;
create policy "decisions_delete_company" on public.decisions
  for delete to authenticated using (company_id = public.current_company_id());

-- tasks : tous les membres suivent l'avancement (statut) ; mêmes règles que decisions
drop policy if exists "tasks_select_company" on public.tasks;
create policy "tasks_select_company" on public.tasks
  for select to authenticated using (company_id = public.current_company_id());

drop policy if exists "tasks_insert_company" on public.tasks;
create policy "tasks_insert_company" on public.tasks
  for insert to authenticated with check (company_id = public.current_company_id());

drop policy if exists "tasks_update_company" on public.tasks;
create policy "tasks_update_company" on public.tasks
  for update to authenticated
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists "tasks_delete_company" on public.tasks;
create policy "tasks_delete_company" on public.tasks
  for delete to authenticated using (company_id = public.current_company_id());
