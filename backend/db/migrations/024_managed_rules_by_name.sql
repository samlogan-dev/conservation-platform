-- Managed-population rules that survive a rebuild (found 2 Dec 2026).
--
-- Migrations 009, 011 and 013 seeded corpus.managed_populations by joining their rules to
-- corpus.taxa. Run against a fresh database, as in the rebuild of 1 Dec 2026, corpus.taxa is
-- still empty at migrate time, so every rule silently inserted nothing: fenced-haven and
-- reintroduced populations (Bilby, Bridled Nailtail Wallaby, bettongs, Numbat, Western Quoll and
-- others at Pilliga, Mallee Cliffs, Scotia, Mt Gibson, Faure Island, Newhaven) were read as wild.
--
-- The rules now live by scientific name in corpus.managed_population_rules, which needs no taxa.
-- corpus.apply_managed_rules(), which every corpus load calls, first resolves them into
-- corpus.managed_populations against whatever taxa are loaded. Add new rules here, not there.

create table corpus.managed_population_rules (
  rule_id           serial primary key,
  scientific_name   text not null,
  state_province    text not null,
  ibra_region       text,
  data_resource_uid text references corpus.datasets (data_resource_uid),
  note              text not null,
  unique nulls not distinct (scientific_name, state_province, ibra_region, data_resource_uid)
);

insert into corpus.managed_population_rules (scientific_name, state_province, ibra_region, data_resource_uid, note) values
  -- 009: whole states where the taxon survives in the wild only elsewhere.
  ('Macrotis lagotis',              'New South Wales',              null, null, 'Extinct in the wild in NSW; reintroduced to fenced havens (Pilliga, Mallee Cliffs, Scotia, Sturt).'),
  ('Macrotis lagotis',              'South Australia',              null, null, 'Extinct in the wild in SA; Arid Recovery, Venus Bay, Thistle Island and other reintroductions.'),
  ('Macrotis lagotis',              'Victoria',                     null, null, 'Extinct in the wild in Victoria; fenced and captive populations only.'),
  ('Onychogalea fraenata',          'New South Wales',              null, null, 'Wild only in central Queensland; NSW populations are reintroductions (Pilliga, Scotia, Mallee Cliffs).'),
  ('Bettongia lesueur lesueur',     'New South Wales',              null, null, 'Wild only on WA islands; NSW populations are reintroductions.'),
  ('Bettongia lesueur lesueur',     'South Australia',              null, null, 'Wild only on WA islands; SA populations are reintroductions.'),
  ('Bettongia penicillata ogilbyi', 'New South Wales',              null, null, 'Wild only in south-west WA; NSW populations are reintroductions.'),
  ('Bettongia penicillata ogilbyi', 'South Australia',              null, null, 'Wild only in south-west WA; SA populations are translocations.'),
  ('Bettongia penicillata ogilbyi', 'Victoria',                     null, null, 'Wild only in south-west WA; Victorian populations are fenced or captive.'),
  ('Bettongia penicillata ogilbyi', 'Northern Territory',           null, null, 'Wild only in south-west WA; NT population is a fenced reintroduction (Newhaven).'),
  ('Myrmecobius fasciatus',         'New South Wales',              null, null, 'Wild only in WA; NSW populations are fenced reintroductions.'),
  ('Myrmecobius fasciatus',         'South Australia',              null, null, 'Wild only in WA; SA populations are fenced reintroductions.'),
  ('Leporillus conditor',           'New South Wales',              null, null, 'Wild only on the Franklin Islands (SA); NSW populations are reintroductions.'),
  ('Leporillus conditor',           'Western Australia',            null, null, 'Wild only on the Franklin Islands (SA); WA populations are reintroductions.'),
  ('Perameles bougainville',        'New South Wales',              null, null, 'Wild only on Bernier and Dorre Islands (WA); NSW populations are reintroductions.'),
  ('Perameles bougainville',        'South Australia',              null, null, 'Wild only on Bernier and Dorre Islands (WA); SA populations are reintroductions.'),
  ('Isoodon auratus auratus',       'New South Wales',              null, null, 'Wild in the Kimberley and NT; NSW population is a fenced reintroduction (Sturt).'),
  ('Dasyurus geoffroii',            'New South Wales',              null, null, 'Wild only in WA; NSW populations are reintroductions.'),
  ('Dasyurus geoffroii',            'South Australia',              null, null, 'Wild only in WA; SA populations are reintroductions (Flinders Ranges, Arid Recovery).'),
  ('Dasyurus viverrinus',           'New South Wales',              null, null, 'Extinct on the mainland; NSW populations are reintroductions (Booderee) or captive.'),
  ('Dasyurus viverrinus',           'Australian Capital Territory', null, null, 'Extinct on the mainland; ACT population is a fenced reintroduction (Mulligans Flat).'),
  ('Dasyurus viverrinus',           'Victoria',                     null, null, 'Extinct on the mainland; Victorian populations are fenced or captive.'),
  -- 011: AWC haven populations, by dataset and bioregion.
  ('Bettongia penicillata ogilbyi',    'Western Australia',  'Yalgoo',             'dr499', 'AWC Mt Gibson fenced haven.'),
  ('Bettongia penicillata ogilbyi',    'Western Australia',  'Avon Wheatbelt',     'dr499', 'AWC Mt Gibson fenced haven.'),
  ('Bettongia penicillata ogilbyi',    'Western Australia',  'Jarrah Forest',      'dr499', 'AWC Karakamia fenced sanctuary.'),
  ('Bettongia lesueur lesueur',        'Western Australia',  null,                 'dr499', 'AWC Faure Island and Mt Gibson translocations; wild only on Bernier, Dorre and Barrow Islands, which AWC does not survey.'),
  ('Lagostrophus fasciatus fasciatus', 'Western Australia',  null,                 'dr499', 'AWC Faure Island and Mt Gibson translocations.'),
  ('Perameles bougainville',           'Western Australia',  null,                 'dr499', 'AWC Faure Island and Mt Gibson translocations.'),
  ('Macrotis lagotis',                 'Western Australia',  'Yalgoo',             'dr499', 'AWC Mt Gibson fenced haven.'),
  ('Macrotis lagotis',                 'Western Australia',  'Avon Wheatbelt',     'dr499', 'AWC Mt Gibson fenced haven.'),
  ('Macrotis lagotis',                 'Northern Territory', 'Great Sandy Desert', 'dr499', 'AWC Newhaven fenced haven.'),
  ('Phascogale calura',                'Western Australia',  'Yalgoo',             'dr499', 'AWC Mt Gibson reintroduction.'),
  ('Phascogale calura',                'Western Australia',  'Avon Wheatbelt',     'dr499', 'AWC Mt Gibson reintroduction.'),
  ('Phascogale calura',                'Northern Territory', null,                 'dr499', 'Extinct in the NT; AWC Newhaven reintroduction.'),
  ('Myrmecobius fasciatus',            'Western Australia',  'Yalgoo',             'dr499', 'AWC Mt Gibson fenced haven.'),
  ('Myrmecobius fasciatus',            'Western Australia',  'Avon Wheatbelt',     'dr499', 'AWC Mt Gibson fenced haven.'),
  ('Dasyurus geoffroii',               'Western Australia',  'Yalgoo',             'dr499', 'AWC Mt Gibson reintroduction.'),
  ('Dasyurus geoffroii',               'Western Australia',  'Avon Wheatbelt',     'dr499', 'AWC Mt Gibson reintroduction.'),
  ('Zyzomys pedunculatus',             'Northern Territory', 'Great Sandy Desert', 'dr499', 'AWC Newhaven fenced translocation.'),
  -- 013: two NSW reintroductions.
  ('Pseudomys australis', 'New South Wales', null, null, 'Extinct in the wild in NSW; Pilliga reintroduction from 2023.'),
  ('Phascogale calura',   'New South Wales', null, null, 'Extinct in the wild in NSW; Mallee Cliffs reintroduction from 2021.');

-- Resolve rules into corpus.managed_populations, then label records (as in 012).
create or replace function corpus.apply_managed_rules() returns bigint language plpgsql as $$
declare
  changed bigint;
begin
  insert into corpus.managed_populations (taxon_concept_id, state_province, ibra_region, data_resource_uid, note)
  select t.taxon_concept_id, r.state_province, r.ibra_region, r.data_resource_uid, r.note
  from corpus.managed_population_rules r
  join corpus.taxa t on t.scientific_name = r.scientific_name
  where not exists (
    select 1 from corpus.managed_populations m
    where m.taxon_concept_id = t.taxon_concept_id and m.state_province = r.state_province
      and m.ibra_region is not distinct from r.ibra_region
      and m.data_resource_uid is not distinct from r.data_resource_uid);

  with target as (
    select o.record_id,
           exists (select 1 from corpus.managed_populations m
                   where m.taxon_concept_id = o.taxon_concept_id
                     and m.state_province = o.state_province
                     and (m.ibra_region is null or m.ibra_region = o.ibra_region)
                     and (m.data_resource_uid is null or m.data_resource_uid = o.data_resource_uid)) as managed
    from corpus.occurrences o
    where o.taxon_concept_id in (select taxon_concept_id from corpus.managed_populations) or o.managed_by_rule
  ), done as (
    update corpus.occurrences o set managed_by_rule = t.managed
    from target t where o.record_id = t.record_id and o.managed_by_rule <> t.managed
    returning 1
  )
  select count(*) into changed from done;
  return changed;
end $$;

select corpus.apply_managed_rules();
analyze corpus.occurrences;
