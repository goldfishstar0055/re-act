-- RE:ACT — Supabase schema (Phase 4)
-- Run in the Supabase SQL editor. Every table is owner-scoped with Row Level Security.

create extension if not exists vector;

-- profiles ---------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

-- themes -----------------------------------------------------------------
create table if not exists public.themes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

-- notes ------------------------------------------------------------------
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('principle', 'lesson', 'record')),
  title text not null default '',
  body text not null check (char_length(body) <= 8000),
  kind text,                -- record kind (diary, reading, ...)
  emotion text,             -- only what the user explicitly wrote
  user_lesson text,         -- lesson written by the user
  recorded_on date,
  created_by text not null check (created_by in ('user', 'ai', 'demo', 'sample')),
  analysis jsonb,           -- {status, mode, error, extracted}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_owner_type_idx on public.notes (owner_id, type);

create table if not exists public.note_themes (
  note_id uuid not null references public.notes (id) on delete cascade,
  theme_id uuid not null references public.themes (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (note_id, theme_id)
);

-- links (network relations between notes) --------------------------------
create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_id uuid not null references public.notes (id) on delete cascade,
  target_id uuid not null references public.notes (id) on delete cascade,
  type text not null check (type in ('derived', 'related', 'contradicts', 'merged_into')),
  reason text,
  created_by text not null check (created_by in ('user', 'ai', 'demo', 'sample')),
  status text not null default 'active' check (status in ('active', 'removed')), -- removed = user unlinked; AI must not recreate
  created_at timestamptz not null default now(),
  check (source_id <> target_id)
);
create index if not exists links_source_idx on public.links (source_id);
create index if not exists links_target_idx on public.links (target_id);

-- tags -------------------------------------------------------------------
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  unique (owner_id, name)
);
create table if not exists public.note_tags (
  note_id uuid not null references public.notes (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (note_id, tag_id)
);

-- note_versions (generation / edit / merge history) ------------------------
create table if not exists public.note_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  title text not null,
  body text not null,
  changed_by text not null check (changed_by in ('user', 'ai', 'demo', 'sample')),
  reason text not null check (reason in ('created', 'edited', 'merged', 'generated')),
  at timestamptz not null default now()
);

-- challenges ---------------------------------------------------------------
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action text not null check (char_length(action) <= 300),
  scheduled_on date not null,
  status text not null check (status in ('suggested', 'planned', 'done', 'rejected')),
  origin text not null check (origin in ('reflection', 'new_lesson', 'stale_lesson', 'repeat', 'manual')),
  reason text,
  created_by text not null check (created_by in ('user', 'ai', 'demo', 'sample')),
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.challenge_notes (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (challenge_id, note_id)
);

-- reflections --------------------------------------------------------------
create table if not exists public.reflections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  record_id uuid references public.notes (id) on delete set null,
  text text not null,
  created_at timestamptz not null default now()
);

-- attachments (files live in the private 'attachments' storage bucket) ------
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  storage_path text not null,     -- '<owner_id>/<uuid>.<ext>'
  mime_type text not null check (mime_type in ('image/png','image/jpeg','image/webp','application/pdf','text/markdown','text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  size_bytes integer not null check (size_bytes <= 10485760),
  url text,                        -- for URL attachments
  created_at timestamptz not null default now()
);

-- embeddings (pgvector, deleted together with the note) ---------------------
create table if not exists public.embeddings (
  note_id uuid primary key references public.notes (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model text not null,
  embedding vector(1536) not null,
  updated_at timestamptz not null default now()
);
create index if not exists embeddings_hnsw on public.embeddings using hnsw (embedding vector_cosine_ops);

-- settings -----------------------------------------------------------------
create table if not exists public.settings (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  daily_challenge_limit integer not null default 3 check (daily_challenge_limit between 1 and 10),
  analysis_mode text not null default 'manual' check (analysis_mode in ('manual', 'demo', 'ai')),
  ai_consent boolean not null default false,
  ai_consent_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Row Level Security --------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['themes','notes','note_themes','links','tags','note_tags','note_versions',
                           'challenges','challenge_notes','reflections','attachments','embeddings','settings']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner_all" on public.%I', t);
    execute format('create policy "owner_all" on public.%I for all to authenticated
                    using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
drop policy if exists "self" on public.profiles;
create policy "self" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Semantic search restricted to the caller's own notes ----------------------
create or replace function public.match_notes(query_embedding vector(1536), match_count int default 12)
returns table (note_id uuid, similarity float)
language sql stable security invoker
as $$
  select e.note_id, 1 - (e.embedding <=> query_embedding) as similarity
  from public.embeddings e
  where e.owner_id = auth.uid()
  order by e.embedding <=> query_embedding
  limit least(match_count, 50);
$$;

-- Storage: private bucket, each user may only touch '<their uid>/...' -----
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 10485760)
on conflict (id) do nothing;

drop policy if exists "attachments_owner" on storage.objects;
create policy "attachments_owner" on storage.objects for all to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
