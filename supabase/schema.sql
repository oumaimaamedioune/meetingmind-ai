-- =====================================================================
-- MeetingMind AI : schéma de base de données (étape 1)
-- À exécuter dans Supabase : SQL Editor > New query > Run
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- Types ----------
do $$ begin
  create type public.user_role as enum ('admin', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.invitation_status as enum ('pending', 'accepted');
exception when duplicate_object then null; end $$;

-- ---------- Tables ----------
create table if not exists public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 100),
  created_at timestamptz not null default now()
);

-- Un profil = un utilisateur (auth.users) rattaché à UNE entreprise
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text,
  role       public.user_role not null default 'member',
  company_id uuid not null references public.companies(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists profiles_company_idx on public.profiles(company_id);

-- Liste blanche des emails autorisés, gérée par le responsable (admin)
create table if not exists public.invitations (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  email      text not null,
  status     public.invitation_status not null default 'pending',
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint invitations_email_lowercase check (email = lower(email)),
  constraint invitations_email_unique unique (email)  -- un email = une seule entreprise
);
create index if not exists invitations_company_idx on public.invitations(company_id);

-- ---------- Fonctions utilitaires (utilisées par les politiques RLS) ----------
create or replace function public.current_company_id()
returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_company_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  )
$$;

-- ---------- Règle clé du projet : contrôle à l'inscription ----------
-- Deux modes, passés par l'application dans les métadonnées de signUp :
--   signup_mode = 'admin'  : le responsable crée son entreprise
--   signup_mode = 'member' : un salarié rejoint SA entreprise, uniquement si
--                            son email a été ajouté par le responsable
-- Si l'email n'est pas dans la liste, l'exception annule la création du compte.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_mode         text := coalesce(new.raw_user_meta_data->>'signup_mode', 'member');
  v_name         text := nullif(trim(new.raw_user_meta_data->>'full_name'), '');
  v_company_name text := nullif(trim(new.raw_user_meta_data->>'company_name'), '');
  v_company_id   uuid;
  v_invitation   public.invitations%rowtype;
begin
  if v_mode = 'admin' then
    if v_company_name is null then
      raise exception 'COMPANY_NAME_REQUIRED';
    end if;

    insert into public.companies (name) values (v_company_name)
    returning id into v_company_id;

    insert into public.profiles (id, email, full_name, role, company_id)
    values (new.id, lower(new.email), v_name, 'admin', v_company_id);
  else
    select * into v_invitation
    from public.invitations
    where email = lower(new.email) and status = 'pending'
    limit 1;

    if not found then
      raise exception 'EMAIL_NOT_INVITED';
    end if;

    insert into public.profiles (id, email, full_name, role, company_id)
    values (new.id, lower(new.email), v_name, 'member', v_invitation.company_id);

    update public.invitations set status = 'accepted' where id = v_invitation.id;
  end if;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Row Level Security : isolation stricte par entreprise ----------
alter table public.companies   enable row level security;
alter table public.profiles    enable row level security;
alter table public.invitations enable row level security;

-- companies : on ne voit que la sienne
drop policy if exists "companies_select_own" on public.companies;
create policy "companies_select_own" on public.companies
  for select to authenticated
  using (id = public.current_company_id());

drop policy if exists "companies_update_admin" on public.companies;
create policy "companies_update_admin" on public.companies
  for update to authenticated
  using (id = public.current_company_id() and public.is_company_admin())
  with check (id = public.current_company_id() and public.is_company_admin());

-- profiles : on voit les collègues de son entreprise
drop policy if exists "profiles_select_company" on public.profiles;
create policy "profiles_select_company" on public.profiles
  for select to authenticated
  using (company_id = public.current_company_id());

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Un utilisateur ne peut modifier que son nom (jamais son rôle ni son entreprise)
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- invitations : réservées au responsable de l'entreprise
drop policy if exists "invitations_select_admin" on public.invitations;
create policy "invitations_select_admin" on public.invitations
  for select to authenticated
  using (company_id = public.current_company_id() and public.is_company_admin());

drop policy if exists "invitations_insert_admin" on public.invitations;
create policy "invitations_insert_admin" on public.invitations
  for insert to authenticated
  with check (
    company_id = public.current_company_id()
    and public.is_company_admin()
    and status = 'pending'
  );

drop policy if exists "invitations_delete_admin" on public.invitations;
create policy "invitations_delete_admin" on public.invitations
  for delete to authenticated
  using (
    company_id = public.current_company_id()
    and public.is_company_admin()
    and status = 'pending'
  );
