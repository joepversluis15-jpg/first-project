-- Gespeelde officiële wedstrijden van je eerste elftal. Blijft staan tussen syncs: de save vergeet de opstelling van oude wedstrijden.
create table public.fm_matches (
  save_id text not null references public.fm_saves(id) on delete cascade,
  date date not null,
  opponent_team_id integer not null,
  opponent text not null,
  home boolean not null,
  competition_id integer,
  goals_for integer,
  goals_against integer,
  xg_for real,
  xg_against real,
  shots_for integer,
  shots_against integer,
  possession integer,
  lineup jsonb,
  primary key (save_id, date, opponent_team_id)
);
alter table public.fm_matches enable row level security;
