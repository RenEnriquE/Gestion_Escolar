-- GestiónEscolar — Sección "Archivos" (subir y bajar archivos pequeños)
-- Acceso: SOLO administradores y directivos (aprobados). Ejecutar una vez en:
-- Supabase Dashboard → SQL Editor (antes de publicar esta versión).

-- 0. Verificación: este script solo corre en el proyecto de GestiónEscolar (hnoooloxrbpovvcaxdhr)
do $$ begin
  if to_regclass('public.accesos') is null then
    raise exception 'No existe la tabla accesos: este no es el proyecto de GestiónEscolar (hnoooloxrbpovvcaxdhr) o falta ejecutar supabase_auth_setup.sql';
  end if;
end $$;

-- 1. Funciones auxiliares ------------------------------------------------------------------
create or replace function public.es_directivo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from accesos where email = mi_email() and estado = 'aprobado' and rol = 'directivo')
$$;

create or replace function public.es_admin_o_directivo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from accesos where email = mi_email() and estado = 'aprobado' and rol in ('admin','directivo'))
$$;

-- 2. Tabla con los datos de cada archivo --------------------------------------------------
create table if not exists public.archivos (
  id             uuid primary key default gen_random_uuid(),
  ruta           text not null unique,          -- nombre del objeto en el bucket
  nombre         text not null,                 -- nombre original
  tipo           text not null,                 -- imagen | audio | texto | documento
  mime           text,
  tamano         bigint,
  nota           text,
  subido_por     text not null,                 -- email
  subido_nombre  text,
  subido_en      timestamptz not null default now()
);
alter table public.archivos enable row level security;

drop policy if exists "archivos_leer"     on public.archivos;
drop policy if exists "archivos_subir"    on public.archivos;
drop policy if exists "archivos_eliminar" on public.archivos;

create policy "archivos_leer"  on public.archivos for select to authenticated
  using (es_admin_o_directivo());
create policy "archivos_subir" on public.archivos for insert to authenticated
  with check (es_admin_o_directivo() and subido_por = mi_email());
-- Eliminar: el administrador cualquiera; el directivo solo los que subió él
create policy "archivos_eliminar" on public.archivos for delete to authenticated
  using (es_admin() or (es_directivo() and subido_por = mi_email()));

-- 3. Almacenamiento privado (bucket) con límite de 10 MB por archivo ----------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('archivos', 'archivos', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists "archivos_storage_leer"     on storage.objects;
drop policy if exists "archivos_storage_subir"    on storage.objects;
drop policy if exists "archivos_storage_eliminar" on storage.objects;

create policy "archivos_storage_leer"  on storage.objects for select to authenticated
  using (bucket_id = 'archivos' and es_admin_o_directivo());
create policy "archivos_storage_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos' and es_admin_o_directivo());
create policy "archivos_storage_eliminar" on storage.objects for delete to authenticated
  using (bucket_id = 'archivos' and (es_admin() or (es_directivo() and owner_id = auth.uid()::text)));
