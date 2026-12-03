-- ALA's sensitive-species fields (Phase A of docs/platform-plan.md, 2 Dec 2026).
--
-- The adapter used to drop `sensitive`, `dataGeneralizations` and `informationWithheld` because
-- they were absent from the koala/NSW pilot. In the national corpus they are not: 515,810 of
-- 2,108,546 records (24%) are flagged `generalised` or `alreadyGeneralised`, across 757 of 1,852
-- taxa. ALA's Sensitive Data Service lists species per jurisdiction ("Vulnerable in Western
-- Australia. Generalised to 10km by WA DEC"), so sensitivity is a property of a taxon in a state,
-- not of a taxon everywhere.
--
-- What the platform does with it:
--  - a record that is itself flagged has a blurred location (usually to 10 km, sometimes to
--    1 km or withheld), so no distance is measured from it;
--  - a taxon in a state where any of its records is flagged is treated as protected there: its
--    notable records are computed locally but never published, and no map finer than a
--    bioregion is published for it in that state.

alter table corpus.occurrences
  add column sensitive            text,
  add column data_generalizations text,
  add column information_withheld text;

-- Views select o.* expanded at creation, so they are recreated to carry the new columns.
drop view corpus.taxon_tiers;
drop view corpus.analysable_occurrences;

create view corpus.analysable_occurrences as
select o.*,
       coalesce(d.kind, 'wild') as dataset_kind,
       case when coalesce(d.kind, 'wild') = 'managed' or o.managed_by_rule then 'managed' else 'wild' end as population
from corpus.occurrences o
left join corpus.datasets d using (data_resource_uid)
where o.is_valid
  and o.event_date is not null
  and coalesce(d.kind, 'wild') <> 'telemetry';

create view corpus.taxon_tiers as
select t.taxon_concept_id,
       t.scientific_name,
       t.vernacular_name,
       t.national_status,
       count(a.record_id) filter (where a.event_day >= '2015-01-01') as records_since_2015,
       max(a.event_day) as last_record_day,
       count(a.record_id) filter (where a.event_day >= '2015-01-01') >= 100 as statistical_tier
from corpus.taxa t
left join corpus.analysable_occurrences a using (taxon_concept_id)
group by t.taxon_concept_id;

grant select on corpus.taxon_tiers to ai_reader;

-- Taxon × state pairs where ALA protects the taxon. Refreshed on every corpus load
-- (store/recordStore.ts), like corpus.apply_managed_rules().
create materialized view corpus.sensitive_taxon_states as
select taxon_concept_id,
       state_province,
       count(*) filter (where sensitive is not null)::int as flagged_records,
       count(*)::int as records
from corpus.occurrences
where taxon_concept_id is not null and state_province is not null
group by 1, 2
having count(*) filter (where sensitive is not null) > 0;

create unique index sensitive_taxon_states_pk on corpus.sensitive_taxon_states (taxon_concept_id, state_province);

grant select on corpus.sensitive_taxon_states to ai_reader;
