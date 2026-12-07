-- Logboek van AI-aanroepen (screenshots uitlezen), voor de daglimiet.
create table public.fm_ai_calls (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  model text not null,
  ok boolean not null,
  input_tokens integer,
  output_tokens integer,
  message text
);
create index fm_ai_calls_created_idx on public.fm_ai_calls (created_at desc);
alter table public.fm_ai_calls enable row level security;
