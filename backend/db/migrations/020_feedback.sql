-- Researcher feedback from the preview site: the site's only write path.
-- Name, email and affiliation are optional, used only to follow up, and never served back.
create schema if not exists feedback;

create table if not exists feedback.entries (
  entry_id          bigint generated always as identity primary key,
  created_at        timestamptz not null default now(),
  kind              text not null check (kind in ('wrong', 'missing', 'useful', 'other')),
  comment           text not null check (length(comment) between 1 and 5000),
  page              text not null check (length(page) <= 500),
  insight_id        bigint,
  taxon_concept_id  text check (length(taxon_concept_id) <= 300),
  region            text check (length(region) <= 200),
  name              text check (length(name) <= 200),
  email             text check (length(email) <= 320),
  affiliation       text check (length(affiliation) <= 300),
  -- The Cloudflare Access identity, when the site sits behind Access.
  access_email      text check (length(access_email) <= 320),
  -- sha256 of the client IP with a server-side salt, for rate limiting only.
  client_hash       text,
  run_id            uuid,
  user_agent        text check (length(user_agent) <= 500)
);

create index if not exists entries_rate_idx on feedback.entries (client_hash, created_at);
