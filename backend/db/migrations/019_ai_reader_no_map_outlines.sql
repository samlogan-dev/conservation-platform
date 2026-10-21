-- corpus.ibra_regions (016) holds simplified bioregion outlines for the portal's maps. 004's default
-- privileges granted it to ai_reader, which put it into the AI arm's schema description and so
-- changed the system prompt after the ai-2026-10-04.4 runs. The outlines draw maps and never
-- assign records to regions (every record carries ibra_region), so the AI arm does not need them;
-- withholding them restores the prompt those runs saw, and later runs pool with them (21 Oct 2026).
revoke select on corpus.ibra_regions from ai_reader;
