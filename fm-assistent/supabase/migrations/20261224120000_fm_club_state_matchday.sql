-- Komende wedstrijden, blessures en schorsingen van je eigen club, per sync.
alter table public.fm_club_state add column if not exists matchday jsonb;
