-- Listing concepts (Phase A of docs/platform-plan.md, 2 Dec 2026).
--
-- EPBC lists some taxa as a population or a part of a species, and ALA files the listing as its
-- own concept (ALA_DR30474_*). Records are mostly matched to the species concept, which carries
-- no national status, so they never reach a download filtered on countryConservation. The Koala
-- is the clearest case: its listing (Qld, NSW and ACT) holds 8 records, while the koala records
-- of those states sit under *Phascolarctos cinereus*.
--
-- A map row says: records whose source name is member_scientific_name, in state_province, count
-- as listed_concept_id. Rows are curated by hand, like corpus.managed_populations, and need the
-- member records harvested (see config/harvests.ts, "listing-members-*").
--
-- occurrences.source_taxon_concept_id keeps the concept ALA gave the record; taxon_concept_id is
-- the one the analysis uses, set by corpus.apply_concept_map() on every corpus load, so a
-- re-adapt can't undo a mapping.

create table corpus.taxon_concept_map (
  member_scientific_name text not null,
  state_province         text not null,
  -- No foreign key: on a fresh database corpus.taxa is empty at migrate time (see 024).
  listed_concept_id      text not null,
  note                   text not null,
  primary key (member_scientific_name, state_province)
);

alter table corpus.occurrences add column source_taxon_concept_id text;
update corpus.occurrences set source_taxon_concept_id = taxon_concept_id;
create index occurrences_source_name_state on corpus.occurrences (scientific_name, state_province);

create function corpus.apply_concept_map() returns bigint language plpgsql as $$
declare
  changed bigint;
begin
  with target as (
    select o.record_id, coalesce(m.listed_concept_id, o.source_taxon_concept_id) as concept
    from corpus.occurrences o
    left join (select m.* from corpus.taxon_concept_map m
               join corpus.taxa t on t.taxon_concept_id = m.listed_concept_id) m
      on m.member_scientific_name = o.scientific_name and m.state_province = o.state_province
    where m.listed_concept_id is not null
       or o.taxon_concept_id is distinct from o.source_taxon_concept_id
  ), done as (
    update corpus.occurrences o set taxon_concept_id = t.concept
    from target t
    where o.record_id = t.record_id and o.taxon_concept_id is distinct from t.concept
    returning 1
  )
  select count(*) into changed from done;

  -- A member concept is not itself a threatened taxon. Once its records have moved to the
  -- listing, its corpus.taxa row (added by the load) would read as a silent species.
  delete from corpus.taxa t
  where t.national_status is null
    and t.scientific_name in (select member_scientific_name from corpus.taxon_concept_map)
    and not exists (select 1 from corpus.occurrences o where o.taxon_concept_id = t.taxon_concept_id)
    and not exists (select 1 from corpus.managed_populations p where p.taxon_concept_id = t.taxon_concept_id);

  return changed;
end $$;

insert into corpus.taxon_concept_map (member_scientific_name, state_province, listed_concept_id, note)
select 'Phascolarctos cinereus', s.state, 'ALA_DR30474_560',
       'EPBC lists the combined Koala populations of Qld, NSW and the ACT (Endangered, 2022); ALA files most of their records under the species.'
from (values ('Queensland'), ('New South Wales'), ('Australian Capital Territory')) as s (state);
