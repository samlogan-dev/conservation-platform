-- Curated display names for taxa whose ALA vernacular name is malformed. ALA's listing-based
-- concepts (ALA_DR30474_*) sometimes carry a fragment of the listing name instead of a common
-- name; the Koala's arrives as "New South Wales And The Australian Capital Territory)".
-- Applied to corpus.taxa by db/publish/build.sql, so a re-adapt can't undo it.
create table if not exists corpus.taxon_name_overrides (
  taxon_concept_id text primary key,
  vernacular_name  text not null,
  reason           text not null
);

insert into corpus.taxon_name_overrides (taxon_concept_id, vernacular_name, reason) values
  ('ALA_DR30474_560', 'Koala (Qld, NSW and ACT)',
   'ALA supplied a fragment of the listing name as the vernacular name (seen Dec 2026).')
on conflict (taxon_concept_id) do update set vernacular_name = excluded.vernacular_name, reason = excluded.reason;
