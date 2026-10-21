-- A third AI brief (21 Oct 2026): the five insights by name and purpose, without the guided brief's
-- definitions — between guided and open, so the guided–open gap can be split into what naming the
-- insights does and what defining them does.
alter table analysis.runs drop constraint runs_brief_check;
alter table analysis.runs add constraint runs_brief_check check (brief in ('guided', 'named', 'open'));
