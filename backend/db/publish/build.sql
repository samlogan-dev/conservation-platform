-- The `portal` schema: everything the public portal API reads from the corpus, precomputed as
-- aggregates. The hosted database carries this schema, `analysis`, `feedback` and `corpus.taxa`,
-- and never `corpus.occurrences`: no record, coordinate or observer field leaves this machine.
--
--   npm run publish:build      (re-run after every corpus load or calculated run)
begin;
-- Curated display names first (021_taxon_name_overrides.sql): corpus.taxa ships as is.
update corpus.taxa t set vernacular_name = o.vernacular_name
from corpus.taxon_name_overrides o
where o.taxon_concept_id = t.taxon_concept_id and t.vernacular_name is distinct from o.vernacular_name;

drop schema if exists portal cascade;
create schema portal;

create table portal.corpus_facts as
select (select count(*) from corpus.analysable_occurrences)::int as analysable_records,
       (select count(*) from corpus.taxa)::int as taxa,
       (select count(*) from corpus.taxon_tiers where statistical_tier)::int as statistical_tier,
       (select count(distinct data_resource_uid) from corpus.occurrences)::int as datasets,
       (select max(event_day)::text from corpus.occurrences where event_day <= current_date) as latest_record,
       now() as built_at;

create table portal.currency as
select to_char(date_trunc('month', event_day), 'YYYY-MM') as month, count(*)::int as records,
       count(*) filter (where population = 'wild')::int as wild,
       count(distinct data_resource_uid)::int as datasets
from corpus.analysable_occurrences
where event_day >= '2015-01-01' and event_day <= current_date
group by 1;
alter table portal.currency add primary key (month);

create table portal.taxon_tiers as
select taxon_concept_id, records_since_2015::int, last_record_day, statistical_tier from corpus.taxon_tiers;
alter table portal.taxon_tiers add primary key (taxon_concept_id);

create table portal.taxon_years as
select taxon_concept_id, extract(year from event_day)::int as year, count(*)::int as records,
       count(*) filter (where population = 'wild')::int as wild,
       count(distinct data_resource_uid)::int as datasets
from corpus.analysable_occurrences
where event_day >= '2015-01-01' and event_day <= current_date
group by 1, 2;
alter table portal.taxon_years add primary key (taxon_concept_id, year);

-- Wild records per taxon, bioregion and year: the range-change and reporting-rate windows are
-- whole calendar years, so the portal sums these for any run's windows.
create table portal.taxon_region_years as
select taxon_concept_id, ibra_region as region, extract(year from event_day)::int as year, count(*)::int as wild
from corpus.analysable_occurrences
where population = 'wild' and ibra_region is not null and event_day >= '2015-01-01' and event_day <= current_date
group by 1, 2, 3;
alter table portal.taxon_region_years add primary key (taxon_concept_id, region, year);

create table portal.datasets as
select d.data_resource_uid, d.name, d.kind, count(a.record_id)::int as records
from corpus.datasets d join corpus.analysable_occurrences a using (data_resource_uid)
group by 1, 2, 3;
alter table portal.datasets add primary key (data_resource_uid);

create table portal.regions as
select name as region, round(area_km2)::int as area_km2 from corpus.ibra_regions;
alter table portal.regions add primary key (region);

-- IBRA 7 outlines as one GeoJSON document: ~4 km tolerance and 2 decimals (~1 km), well under
-- a pixel on a national map. Exterior rings clockwise, as d3-geo reads them.
create table portal.region_geojson as
select json_build_object('type', 'FeatureCollection', 'features', json_agg(json_build_object(
         'type', 'Feature', 'properties', json_build_object('name', name, 'area_km2', round(area_km2)),
         'geometry', st_asgeojson(st_forcepolygoncw(st_simplifypreservetopology(geom, 0.04)), 2)::json) order by name))::text as geojson
from corpus.ibra_regions;

commit;
analyze;
