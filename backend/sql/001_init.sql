-- IFoundU database schema.
-- Run this first in the Supabase SQL Editor (or any PostgreSQL with pgvector).
-- Keep in sync with backend/app/models.py.

create extension if not exists vector;

-- User profiles (one row per Supabase auth user).
create table if not exists public.profiles (
  id             uuid primary key,
  full_name      text not null default '',
  email          text not null default '',
  phone_whatsapp text not null default '',   -- digits only, with country code, e.g. 60123456789
  avatar_url     text,
  avatar_path    text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Lost and found posts.
create table if not exists public.items (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null references public.profiles(id) on delete cascade,
  type                  text not null check (type in ('lost', 'found')),
  title                 text not null,
  category              text not null,
  brand                 text,
  model                 text,
  color                 text,
  description           text not null,
  location_name         text not null,
  latitude              double precision,
  longitude             double precision,
  event_date            date not null,
  verification_question text,
  private_details       text,                -- never shown to other users
  status                text not null default 'open' check (status in ('open', 'claimed', 'resolved')),
  text_embedding        vector(384),         -- Sentence-Transformers (all-MiniLM-L6-v2)
  clip_text_embedding   vector(512),         -- CLIP text embedding, for photo <-> description matching
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists items_type_status_created_idx on public.items (type, status, created_at desc);
create index if not exists items_owner_idx on public.items (owner_id);

-- Photos of each item.
create table if not exists public.item_images (
  id              uuid primary key default gen_random_uuid(),
  item_id         uuid not null references public.items(id) on delete cascade,
  url             text not null,
  storage_path    text not null,
  position        integer not null default 0,
  image_embedding vector(512),               -- CLIP image embedding
  created_at      timestamptz not null default now()
);

create index if not exists item_images_item_idx on public.item_images (item_id);

-- Claims: "this is mine" / "I found this". Contact details are shared only when approved.
create table if not exists public.claims (
  id                 uuid primary key default gen_random_uuid(),
  item_id            uuid not null references public.items(id) on delete cascade,
  claimer_id         uuid not null references public.profiles(id) on delete cascade,
  answer_text        text not null,
  proof_image_url    text,
  proof_storage_path text,
  status             text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at         timestamptz not null default now(),
  reviewed_at        timestamptz
);

-- A user can have only one pending claim per item.
create unique index if not exists claims_one_pending_per_user
  on public.claims (item_id, claimer_id) where status = 'pending';
create index if not exists claims_claimer_idx on public.claims (claimer_id);
create index if not exists claims_item_idx on public.claims (item_id);

-- Security: the frontend never reads these tables directly; only the backend does.
-- Enabling Row Level Security with no policies blocks Supabase's public REST API
-- (anon key) from reading or writing them. The backend connects as the database
-- owner, which bypasses RLS.
alter table public.profiles    enable row level security;
alter table public.items       enable row level security;
alter table public.item_images enable row level security;
alter table public.claims      enable row level security;

-- Optional, once you have thousands of photos: approximate nearest-neighbour indexes.
-- create index on public.item_images using hnsw (image_embedding vector_cosine_ops);
-- create index on public.items using hnsw (text_embedding vector_cosine_ops);
