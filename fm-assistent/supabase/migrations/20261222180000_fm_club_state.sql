-- Tactieken, opstelling, seizoenscijfers en financiën van je eigen club, één rij per sync.
create table public.fm_club_state (
  save_id text not null references public.fm_saves(id) on delete cascade,
  sync_id uuid primary key,
  tactics jsonb not null default '[]'::jsonb,
  selection jsonb not null default '[]'::jsonb,
  season_stats jsonb not null default '[]'::jsonb,
  finances jsonb
);
create index fm_club_state_save_idx on public.fm_club_state (save_id);
alter table public.fm_club_state enable row level security;

-- Shortlist en eigen notitie bij gescoute spelers.
alter table public.fm_scouted add column shortlist boolean not null default false;
alter table public.fm_scouted add column my_note text;
