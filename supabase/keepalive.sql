-- Anti-pause Supabase : petite fonction appelée automatiquement tous les 2 jours.
-- À exécuter une seule fois dans Supabase > SQL Editor > Run.
create or replace function public.keepalive()
returns timestamptz
language sql
security definer
set search_path = public
as $$ select now(); $$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
