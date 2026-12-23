-- Verborgen groeiplafond (1-5) van je eigen spelers; van andere clubs blijft dit leeg.
alter table public.fm_players add column if not exists growth_tier smallint;
