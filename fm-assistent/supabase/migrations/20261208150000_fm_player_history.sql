-- Geschiedenis per speler: één momentopname per speler, in-game datum en bron.
-- source 'save'  = eigen speler, exacte attributen uit de save (getallen).
-- source 'scout' = gescoute speler, attributen zoals de scout ze ziet ({min, max}).
-- Scores worden niet opgeslagen maar bij het tonen uitgerekend, zodat een nieuwe weging ook voor het verleden geldt.
create table public.fm_player_history (
  save_id text not null references public.fm_saves(id) on delete cascade,
  player_uid integer not null,
  source text not null check (source in ('save', 'scout')),
  in_game_date date not null,
  recorded_at timestamptz not null default now(),
  name text not null,
  club_name text,
  age integer,
  ca integer,
  pa integer,
  attributes jsonb not null default '{}'::jsonb,
  primary key (save_id, player_uid, source, in_game_date)
);
alter table public.fm_player_history enable row level security;
