/**
 * Fixed figures for the How it works page, from the corpus (DOI 10.26197/ala.40eee344-…) and
 * calculated run a988ad1a, counted 5 Nov 2026. Aggregates only, at bioregion scale at the finest.
 */

/** Analysable records (telemetry excluded) per IBRA 7 region. 289,524 fall in no region, mostly at sea. */
export const regionRecords: Record<string, number> = {
  "Sydney Basin": 249904,
  "Brigalow Belt South": 152111,
  "South Eastern Queensland": 139523,
  "South Eastern Highlands": 128669,
  "Murray Darling Depression": 124410,
  "South East Coastal Plain": 102407,
  "NSW North Coast": 79356,
  "Riverina": 67944,
  "Southern Volcanic Plain": 67345,
  "Darwin Coastal": 42808,
  "NSW South Western Slopes": 40283,
  "New England Tablelands": 37232,
  "Flinders Lofty Block": 35987,
  "Victorian Midlands": 35124,
  "Swan Coastal Plain": 31933,
  "Kanmantoo": 29804,
  "South East Corner": 26762,
  "Jarrah Forest": 26196,
  "Yalgoo": 19730,
  "Naracoorte Coastal Plain": 18569,
  "Australian Alps": 14922,
  "Avon Wheatbelt": 14785,
  "Eyre Yorke Block": 14520,
  "Dampierland": 13398,
  "Wet Tropics": 13090,
  "Pine Creek": 11945,
  "Tasmanian South East": 11876,
  "Gawler": 9057,
  "Pacific Subtropical Islands": 7754,
  "Great Sandy Desert": 7693,
  "Brigalow Belt North": 7618,
  "Nandewar": 7370,
  "Tiwi Cobourg": 6301,
  "Esperance Plains": 6081,
  "Arnhem Coast": 5604,
  "Cape York Peninsula": 5539,
  "Northern Kimberley": 5016,
  "Warren": 4603,
  "Furneaux": 4176,
  "King": 4152,
  "Cobar Peneplain": 3642,
  "Mulga Lands": 3463,
  "Subantarctic Islands": 3415,
  "Daly Basin": 3029,
  "Carnarvon": 2676,
  "MacDonnell Ranges": 2359,
  "Channel Country": 2357,
  "Darling Riverine Plains": 2119,
  "Tasmanian Northern Slopes": 2075,
  "Central Mackay Coast": 1964,
  "Simpson Strzelecki Dunefields": 1951,
  "Victoria Bonaparte": 1950,
  "Pilbara": 1525,
  "Broken Hill Complex": 1518,
  "Central Kimberley": 1339,
  "Einasleigh Uplands": 1260,
  "Gulf Plains": 1228,
  "Tasmanian Northern Midlands": 1218,
  "Tasmanian Southern Ranges": 1211,
  "Indian Tropical Islands": 1080,
  "Mount Isa Inlier": 1077,
  "Mitchell Grass Downs": 996,
  "Tasmanian West": 909,
  "Geraldton Sandplains": 907,
  "Murchison": 819,
  "Tasmanian Central Highlands": 813,
  "Arnhem Plateau": 740,
  "Ord Victoria Plain": 729,
  "Stony Plains": 638,
  "Gulf Fall and Uplands": 571,
  "Mallee": 570,
  "Finke": 531,
  "Davenport Murchison Ranges": 511,
  "Ben Lomond": 494,
  "Nullarbor": 401,
  "Gulf Coastal": 386,
  "Sturt Plateau": 337,
  "Desert Uplands": 288,
  "Burt Plain": 194,
  "Coolgardie": 179,
  "Tanami": 174,
  "Hampton": 134,
  "Central Ranges": 114,
  "Great Victoria Desert": 93,
  "Gascoyne": 85,
  "Central Arnhem": 68,
  "Gibson Desert": 50,
  "Coral Sea": 42,
  "Little Sandy Desert": 7,
}
export const offshoreRecords = 289_524

export const corpus = {
  records: 2_108_546,
  datasets: 206,
  taxa: 1_852,
  telemetry: 133_189,
  analysable: 1_975_357,
  managed: 288_276,
  doi: '10.26197/ala.40eee344-07ce-48d2-9ec2-be39574ff4c7',
}

/** All records per contributing source; telemetry is all in "other". Managed: records labelled managed. */
export const sources = [
  { key: 'ebird', name: 'eBird', records: 680_496, managed: 0 },
  { key: 'bionet', name: 'NSW BioNet', records: 630_216, managed: 217_441 },
  { key: 'vba', name: 'Victorian Biodiversity Atlas', records: 139_558, managed: 1 },
  { key: 'birdata', name: 'Birdata', records: 133_950, managed: 0 },
  { key: 'inat', name: 'iNaturalist', records: 109_754, managed: 242 },
  { key: 'awc', name: 'AWC surveys', records: 77_773, managed: 67_930 },
  { key: 'other', name: '200 other datasets', records: 203_610 + 133_189, managed: 2_662 },
] as const

/** Findings per insight in run a988ad1a. */
export const insights = [
  { name: 'Silent species', detail: 'gone quiet, or too little data to judge', count: 882, alert: 376 },
  { name: 'Range change', detail: 'footprint shrinking or growing', count: 263, alert: 35 },
  { name: 'Reporting trend', detail: 'seen less often for the effort', count: 204, alert: 93 },
  { name: 'Regional hotspots', detail: 'species shifting together', count: 6, alert: 4 },
  { name: 'Notable records', detail: 'unusual sightings this month', count: 41, alert: 41 },
]

/** Pooled discovery of the calculated arm's 79 priority findings, five runs per brief (21 Oct 2026). */
export const briefs = [
  { name: 'Guided', detail: 'told exactly how each insight is defined', recall: 0.84 },
  { name: 'Named', detail: 'told the five insights by name only', recall: 0.55 },
  { name: 'Open', detail: 'asked only what a practitioner should know', recall: 0.26 },
]
export const priorityFindings = 79

/** Three findings from run a988ad1a, told as stories at the end of the page. */
export const stories = {
  // Co-increase: 8 of 14 assessed taxa up (5 birds, 3 mammals), none down; national share of
  // increases 13.4%, so about 2 expected. q 0.0098, the one regional flag surviving correction.
  kanmantoo: { region: 'Kanmantoo', assessed: 14, increased: 8, expectedShare: 0.134 },
  // Reporting rate: cell-months with amphibian recording in its footprint, and those recording it.
  frog: {
    taxon: 'https://biodiversity.org.au/afd/taxa/9678cb19-af06-4915-a32e-713edee5a026',
    visits: [134, 299],
    detections: [62, 36],
    change: -0.74,
  },
  // Notable record: one record in Victoria, up to 2,742 km from the 705 others since 2015.
  treeRat: {
    taxon: 'https://biodiversity.org.au/afd/taxa/9bb1445f-39e4-417e-b384-60a277447a4a',
    home: { 'Tiwi Cobourg': 387, 'Arnhem Coast': 318 } as Record<string, number>,
    region: 'South East Coastal Plain',
    km: 2742,
  },
}

/** Two national range contractions that look alike; the confidence note separates them. */
export const ranges = [
  { name: 'Regent Honeyeater', aoo: -0.492, records: [1352, 1203], stoppedShare: 0.386 },
  { name: 'Pacific Ridley', aoo: -0.948, records: [774, 22], stoppedShare: 1 },
]

/** NSW BioNet haven records labelled wild until the open AI run flagged them (pilot, 3 Oct 2026). */
export const audit = { havenRecords: 215_000, rules: 41, rulesFromAi: 4 }
