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

-- ---- Phase A (docs/platform-plan.md): is it real, and is it protected? ------------------------

-- The windows of the run the portal shows by default (api/portal.ts resolveRun), so these
-- tables answer for the same periods as its range-change and reporting-rate insights.
create temporary table run_windows on commit drop as
select (params->'rangeChange'->'baselineWindow'->>'start')::date as b_start,
       (params->'rangeChange'->'baselineWindow'->>'end')::date as b_end,
       (params->'rangeChange'->'recentWindow'->>'start')::date as r_start,
       (params->'rangeChange'->'recentWindow'->>'end')::date as r_end
from analysis.runs
where arm = 'calculated' and status = 'done' and params->'insights' @> '["1","2","3","4","5"]'
order by started_at desc limit 1;

-- Records per taxon, year and contributing dataset since 2015. Each taxon's eight largest
-- datasets are named; the rest are summed under data_resource_uid '_other'. Answers "did this
-- decline come from a source that stopped uploading?" on every species page.
create table portal.taxon_dataset_years as
with ranked as (
  select taxon_concept_id, data_resource_uid,
         row_number() over (partition by taxon_concept_id order by count(*) desc, data_resource_uid) as rank
  from corpus.analysable_occurrences
  where event_day >= '2015-01-01' and event_day <= current_date
  group by 1, 2
)
select a.taxon_concept_id, extract(year from a.event_day)::int as year,
       case when r.rank <= 8 then a.data_resource_uid else '_other' end as data_resource_uid,
       count(*)::int as records,
       count(*) filter (where a.population = 'wild')::int as wild
from corpus.analysable_occurrences a
join ranked r using (taxon_concept_id, data_resource_uid)
where a.event_day >= '2015-01-01' and a.event_day <= current_date
group by 1, 2, 3;
alter table portal.taxon_dataset_years add primary key (taxon_concept_id, year, data_resource_uid);

-- Source dropout for every taxon, defined as in range change (analysis/calculated/rangeChange.ts):
-- the share of its wild baseline-window records from datasets with no wild record of the taxon in
-- the recent window. Range change reports it only for the statistical tier; this covers all taxa.
create table portal.taxon_provenance as
with w as (
  select a.taxon_concept_id, a.data_resource_uid,
         case when a.event_day between rw.b_start and rw.b_end then 'baseline' else 'recent' end as win
  from corpus.analysable_occurrences a cross join run_windows rw
  where a.population = 'wild'
    and (a.event_day between rw.b_start and rw.b_end or a.event_day between rw.r_start and rw.r_end)
), active_recent as (
  select distinct taxon_concept_id, data_resource_uid from w where win = 'recent'
), since_2015 as (
  select taxon_concept_id, max(n)::float / sum(n) as top_dataset_share, count(*)::int as datasets
  from (select taxon_concept_id, data_resource_uid, count(*) as n from corpus.analysable_occurrences
        where event_day >= '2015-01-01' and event_day <= current_date group by 1, 2) d
  group by 1
)
select t.taxon_concept_id,
       count(w.*) filter (where w.win = 'baseline')::int as baseline_wild_records,
       count(w.*) filter (where w.win = 'recent')::int as recent_wild_records,
       round(avg((ar.data_resource_uid is null)::int) filter (where w.win = 'baseline'), 3)::float
         as baseline_share_from_sources_no_longer_recording,
       s.datasets as datasets_since_2015,
       round(s.top_dataset_share::numeric, 3)::float as top_dataset_share
from corpus.taxa t
left join w using (taxon_concept_id)
left join active_recent ar on ar.taxon_concept_id = w.taxon_concept_id and ar.data_resource_uid = w.data_resource_uid
left join since_2015 s on s.taxon_concept_id = t.taxon_concept_id
group by t.taxon_concept_id, s.datasets, s.top_dataset_share;
alter table portal.taxon_provenance add primary key (taxon_concept_id);

-- Recording effort per bioregion, taxon group and year, from the effort snapshots (records of
-- all taxa per 0.1° cell per month). A cell counts towards the bioregion holding its centre.
-- `cells` is how many cells had any record of the group that year: the spatial reach of effort,
-- which separates "nobody looked" from "looked and didn't find it".
create table portal.region_group_effort as
with cells as (
  select distinct cell_lat, cell_lon from corpus.effort_cells
), located as (
  select c.cell_lat, c.cell_lon, r.name as region
  from cells c
  join corpus.ibra_regions r
    on st_intersects(r.geom, st_setsrid(st_makepoint(c.cell_lon::float, c.cell_lat::float), 4326))
)
select l.region, e.taxon_group, extract(year from e.period_start)::int as year,
       sum(e.records)::bigint as records,
       count(distinct (e.cell_lat, e.cell_lon))::int as cells
from corpus.effort_cells e
join located l using (cell_lat, cell_lon)
where e.period_start >= '2015-01-01' and e.period_start <= current_date
group by 1, 2, 3;
alter table portal.region_group_effort add primary key (region, taxon_group, year);

-- States in which ALA protects each taxon (db/migrations/022). Public information: these are
-- the states' own sensitive-species lists, as applied by ALA.
create table portal.taxon_sensitivity as
select taxon_concept_id, array_agg(state_province order by state_province) as states,
       sum(flagged_records)::int as flagged_records
from corpus.sensitive_taxon_states
group by 1;
alter table portal.taxon_sensitivity add primary key (taxon_concept_id);

-- Notable records of protected taxa are computed but never published
-- (analysis/calculated/notableRecords.ts, scripts/push-to-supabase.sh). The species page says how
-- many were held back, and why, without saying where or when.
create table portal.withheld_notable_records as
select run_id, taxon_concept_id, count(*)::int as findings, sum((figures->>'records')::int)::int as records
from analysis.insights
where insight_type = 'notable_record' and coalesce((figures->>'protected')::boolean, false)
group by 1, 2;
alter table portal.withheld_notable_records add primary key (run_id, taxon_concept_id);

-- Listing concepts that take in records filed under another name (db/migrations/023).
create table portal.taxon_concept_members as
select m.listed_concept_id as taxon_concept_id, m.member_scientific_name, m.state_province, m.note,
       count(o.record_id)::int as records
from corpus.taxon_concept_map m
left join corpus.occurrences o
  on o.taxon_concept_id = m.listed_concept_id and o.scientific_name = m.member_scientific_name
 and o.state_province = m.state_province and o.source_taxon_concept_id is distinct from m.listed_concept_id
group by 1, 2, 3, 4;
alter table portal.taxon_concept_members add primary key (taxon_concept_id, member_scientific_name, state_province);

-- IBRA 7 outlines as one GeoJSON document: ~4 km tolerance and 2 decimals (~1 km), well under
-- a pixel on a national map. Exterior rings clockwise, as d3-geo reads them.
create table portal.region_geojson as
select json_build_object('type', 'FeatureCollection', 'features', json_agg(json_build_object(
         'type', 'Feature', 'properties', json_build_object('name', name, 'area_km2', round(area_km2)),
         'geometry', st_asgeojson(st_forcepolygoncw(st_simplifypreservetopology(geom, 0.04)), 2)::json) order by name))::text as geojson
from corpus.ibra_regions;

commit;
analyze;
