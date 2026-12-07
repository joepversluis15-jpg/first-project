-- FM Assistent: saves, spelers, clubs, competities en scoutingrapporten.
-- RLS staat aan zonder policies: alleen de server (secret key) kan lezen en schrijven.

create table public.fm_saves (
  id text primary key,
  name text not null,
  file_name text,
  game_build text,
  in_game_date date,
  managed_club_uid integer,
  managed_club_name text,
  managed_club_reputation integer,
  nation_id integer,
  current_sync_id uuid,
  synced_at timestamptz,
  settings jsonb not null default '{}'::jsonb
);

create table public.fm_sync_runs (
  id uuid primary key,
  save_id text not null references public.fm_saves(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean not null default false,
  player_count integer,
  read_seconds numeric,
  message text
);
create index fm_sync_runs_save_idx on public.fm_sync_runs (save_id, started_at desc);

create table public.fm_clubs (
  save_id text not null references public.fm_saves(id) on delete cascade,
  sync_id uuid not null,
  uid integer not null,
  name text,
  short_name text,
  nation_id integer,
  reputation integer,
  primary key (sync_id, uid)
);
create index fm_clubs_save_idx on public.fm_clubs (save_id);

create table public.fm_competitions (
  save_id text not null references public.fm_saves(id) on delete cascade,
  sync_id uuid not null,
  competition_id integer not null,
  nation_id integer,
  standings jsonb not null,
  primary key (sync_id, competition_id)
);
create index fm_competitions_save_idx on public.fm_competitions (save_id);

create table public.fm_players (
  save_id text not null references public.fm_saves(id) on delete cascade,
  sync_id uuid not null,
  uid integer not null,
  name text,
  birth_date date,
  age integer,
  nation_id integer,
  height_cm integer,
  club_uid integer,
  club_name text,
  team_slot integer,
  detailed boolean not null default false,
  ca integer,
  pa integer,
  reputation_current integer,
  reputation_world integer,
  natural_positions text[],
  positions jsonb,
  attributes jsonb,
  personality jsonb,
  left_foot integer,
  right_foot integer,
  transfer_value bigint,
  wage integer,
  contract_end date,
  squad_status text,
  on_loan boolean,
  loan_parent_club_uid integer,
  loan_parent_club_name text,
  loan_end date,
  sharpness integer,
  condition integer,
  primary key (sync_id, uid)
);
create index fm_players_save_idx on public.fm_players (save_id);
create index fm_players_club_idx on public.fm_players (sync_id, club_uid);
create index fm_players_parent_idx on public.fm_players (sync_id, loan_parent_club_uid);
create index fm_players_name_idx on public.fm_players (sync_id, lower(name));

create table public.fm_scouted (
  id uuid primary key default gen_random_uuid(),
  save_id text not null references public.fm_saves(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  player_uid integer,
  name text not null,
  club_name text,
  age integer,
  position text,
  nationality text,
  ca_stars numeric,
  pa_stars numeric,
  recommendation text,
  knowledge integer,
  attributes jsonb not null default '{}'::jsonb,
  value_text text,
  asking_text text,
  wage_text text,
  contract_text text,
  notes text,
  extra jsonb not null default '{}'::jsonb
);
create index fm_scouted_save_idx on public.fm_scouted (save_id, updated_at desc);
create unique index fm_scouted_player_uniq on public.fm_scouted (save_id, player_uid) where player_uid is not null;

alter table public.fm_saves enable row level security;
alter table public.fm_sync_runs enable row level security;
alter table public.fm_clubs enable row level security;
alter table public.fm_competitions enable row level security;
alter table public.fm_players enable row level security;
alter table public.fm_scouted enable row level security;
