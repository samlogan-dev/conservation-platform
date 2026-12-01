import { geoBounds, geoMercator, geoPath, packSiblings, packEnclose } from 'd3'
import type { RegionFeatures } from '@/lib/geo'
import {
  audit,
  briefs,
  corpus,
  insights,
  offshoreRecords,
  priorityFindings,
  ranges,
  regionRecords,
  sources,
  stories,
} from '@/lib/howItWorksData'

/**
 * The How it works scrollytelling: one set of dots, each standing for about 500 records, laid out
 * once per scene (map, sources, the frozen file, cleaning, time, the two arms, findings, scoring,
 * the map again). Scroll position picks a point between two scenes and every dot is drawn on a
 * curve between its two places. Layouts are pure functions of the viewport, so scrolling back
 * replays the story exactly.
 */

export const DOTS = 4200
export const RECORDS_PER_DOT = Math.round(corpus.records / DOTS)
export const SCENES = 19

type RGB = [number, number, number]
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB

export const ink = {
  night: '#0E2629',
  mist: '#E6EEE8',
  lichen: '#93ADA3',
  faint: 'rgba(230, 238, 232, 0.12)',
}

/** Colour slots a dot can take; scenes refer to them by index. */
const COLOURS: RGB[] = [
  hex('#EFE3C2'), // 0 sighting
  hex('#79C2F2'), // 1 eBird
  hex('#F2C14E'), // 2 BioNet
  hex('#84D2A6'), // 3 VBA
  hex('#EF8C8C'), // 4 Birdata
  hex('#C9E27A'), // 5 iNaturalist
  hex('#E3C9A1'), // 6 AWC
  hex('#8FA3AE'), // 7 other
  hex('#B79BF2'), // 8 managed
  hex('#4A6A6E'), // 9 set aside / missed
  hex('#FF8A7A'), // 10 needs attention
  hex('#CFDCD5'), // 11 finding
  hex('#84D2A6'), // 12 found
]
export const MANAGED = 'rgb(183, 155, 242)'
export const ALERT = 'rgb(255, 138, 122)'

interface Label {
  text: string
  x: number
  y: number
  size?: number
  serif?: boolean
  weight?: number
  color?: string
  align?: CanvasTextAlign
  maxWidth?: number
}

interface Scene {
  x: Float32Array
  y: Float32Array
  a: Float32Array
  s: Float32Array
  c: Uint8Array
  labels: Label[]
  /** Lines, bands and rings drawn under the dots, at the scene's weight. */
  decor?: (ctx: CanvasRenderingContext2D, w: number, t: number) => void
  /** Moves dots that keep moving while the scene is held (the flows into the two arms). */
  animate?: (t: number, s: Scene) => void
}

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
  w: number
  h: number
  cx: number
  cy: number
}

export interface SceneData {
  outlines: RegionFeatures | null
  months: { month: string; records: number }[] | null
}

/* ---------------------------------------------------------------- helpers */

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Largest-remainder split of `total` dots by weight. */
function allocate(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  const raw = weights.map((w) => (w / sum) * total)
  const out = raw.map(Math.floor)
  let left = total - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0])
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++
  return out
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

/** Sunflower packing: dot k of n inside a disc of radius r. */
function phyllo(k: number, n: number, r: number): [number, number] {
  const d = r * Math.sqrt((k + 0.5) / n)
  return [Math.cos(k * GOLDEN) * d, Math.sin(k * GOLDEN) * d]
}
const discRadius = (n: number, spacing: number) => spacing * Math.sqrt(n / Math.PI) * 1.05

const fmt = (n: number) => n.toLocaleString('en-AU')

function emptyScene(): Scene {
  return {
    x: new Float32Array(DOTS),
    y: new Float32Array(DOTS),
    a: new Float32Array(DOTS).fill(0.9),
    s: new Float32Array(DOTS).fill(1.9),
    c: new Uint8Array(DOTS),
    labels: [],
  }
}

/* ---------------------------------------------------------------- the dots */

/** What each dot is: its source, whether it is telemetry or managed, and its roles later on. */
function makeDots() {
  const rand = rng(20151001)
  const perSource = allocate(
    sources.map((s) => s.records),
    DOTS,
  )
  const telemetry = Math.round(corpus.telemetry / RECORDS_PER_DOT)
  const source = new Uint8Array(DOTS)
  const tele = new Uint8Array(DOTS)
  const managed = new Uint8Array(DOTS)
  let i = 0
  perSource.forEach((n, k) => {
    const nManaged = Math.round(sources[k].managed / RECORDS_PER_DOT)
    for (let j = 0; j < n; j++, i++) {
      source[i] = k
      if (sources[k].key === 'other' && j >= n - telemetry) tele[i] = 1
      else if (j < nManaged) managed[i] = 1
    }
  })

  // Analysable dots in a fixed shuffled order, so roles spread across sources.
  const analysable: number[] = []
  for (let d = 0; d < DOTS; d++) if (!tele[d]) analysable.push(d)
  for (let k = analysable.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1))
    ;[analysable[k], analysable[j]] = [analysable[j], analysable[k]]
  }

  // Findings: one dot per finding, the ones needing attention first within each insight.
  const finding = new Int16Array(DOTS).fill(-1)
  const alert = new Uint8Array(DOTS)
  const findingOrder: number[] = []
  let f = 0
  insights.forEach((ins, k) => {
    for (let j = 0; j < ins.count; j++, f++) {
      const d = analysable[f]
      finding[d] = k
      if (j < ins.alert) alert[d] = 1
      findingOrder.push(d)
    }
  })

  // Scoring rows: 79 dots per brief, drawn from the findings.
  const evalRow = new Int8Array(DOTS).fill(-1)
  const evalIdx = new Int16Array(DOTS)
  for (let r = 0; r < briefs.length; r++)
    for (let j = 0; j < priorityFindings; j++) {
      const d = findingOrder[(r * priorityFindings + j) * 3]
      evalRow[d] = r
      evalIdx[d] = j
    }

  const flow = new Uint8Array(DOTS)
  analysable.forEach((d, k) => {
    if (k % 7 === 3) flow[d] = 1
  })

  const jitter = new Float32Array(DOTS * 3).map(() => rand())
  return { source, tele, managed, analysable, finding, alert, evalRow, evalIdx, flow, jitter, rand }
}
type Dots = ReturnType<typeof makeDots>

/* ---------------------------------------------------------------- scenes */

function mapScene(box: Box, dots: Dots, data: SceneData, W: number, H: number, dpr: number) {
  const scene = emptyScene()
  const rand = rng(7)
  let outlines = data.outlines

  // Fallback when the outlines could not be fetched: an ellipse of dots.
  const ellipse = (d: number) => {
    const [px, py] = phyllo(d, DOTS, 1)
    scene.x[d] = box.cx + px * box.w * 0.42
    scene.y[d] = box.cy + py * box.h * 0.42
  }

  if (!outlines) {
    for (let d = 0; d < DOTS; d++) ellipse(d)
    const pick = (): [number, number] => [box.cx + (rand() - 0.5) * 40, box.cy + (rand() - 0.5) * 40]
    return { scene, pick }
  }

  // Fit to the continent and Tasmania; remote islands would shrink it to a corner. Their records
  // join the ones at sea.
  const mainland = {
    ...outlines,
    features: outlines.features.filter((f) => {
      const [[w, s], [e, n]] = geoBounds(f)
      return w > 112 && e < 154.5 && s > -44.5 && n < -9
    }),
  }
  const projection = geoMercator().fitExtent(
    [
      [box.x0 + 10, box.y0 + 24],
      [box.x1 - 10, box.y1 - 64],
    ],
    mainland,
  )
  outlines = mainland

  // Paint each region in its own colour, then read back which pixels belong to which region.
  const mask = document.createElement('canvas')
  mask.width = W
  mask.height = H
  const m = mask.getContext('2d', { willReadFrequently: true })!
  const path = geoPath(projection, m)
  outlines.features.forEach((f, k) => {
    m.beginPath()
    path(f)
    m.fillStyle = `rgb(${(k + 1) & 255}, ${(k + 1) >> 8}, 0)`
    m.fill()
  })
  const land = m.getImageData(0, 0, W, H).data
  m.clearRect(0, 0, W, H)
  m.lineWidth = Math.max(10, box.w * 0.025)
  m.strokeStyle = m.fillStyle = '#fff'
  outlines.features.forEach((f) => {
    m.beginPath()
    path(f)
    m.fill()
    m.stroke()
  })
  const halo = m.getImageData(0, 0, W, H).data

  const buckets = outlines.features.map(() => [] as number[])
  const sea: number[] = []
  const x0 = Math.max(0, Math.floor(box.x0 - 30))
  const x1 = Math.min(W, Math.ceil(box.x1 + 30))
  const y0 = Math.max(0, Math.floor(box.y0 - 30))
  const y1 = Math.min(H, Math.ceil(box.y1 + 30))
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const p = (y * W + x) * 4
      if (land[p + 3] === 255) {
        const k = land[p] + (land[p + 1] << 8) - 1
        if (k >= 0 && k < buckets.length) buckets[k].push(y * W + x)
      } else if (halo[p + 3] > 0 && land[p + 3] === 0) sea.push(y * W + x)
    }

  const names = outlines.features.map((f) => f.properties.name)
  const weights = [...names.map((n) => regionRecords[n] ?? 0), offshoreRecords]
  const perRegion = allocate(weights, dots.analysable.length)
  const place = (d: number, bucket: number[]) => {
    if (!bucket.length) return ellipse(d)
    const p = bucket[Math.floor(rand() * bucket.length)]
    scene.x[d] = (p % W) + rand()
    scene.y[d] = Math.floor(p / W) + rand()
  }
  let k = 0
  perRegion.forEach((n, r) => {
    for (let j = 0; j < n; j++, k++) {
      const d = dots.analysable[k]
      const offshore = r === names.length || !buckets[r].length
      place(d, offshore ? sea : buckets[r])
      if (offshore) scene.a[d] = 0.5
    }
  })
  for (let d = 0; d < DOTS; d++)
    if (dots.tele[d]) {
      place(d, sea)
      scene.a[d] = 0.5
    }
  scene.s.fill(1.9)

  // Region borders, rendered once at full resolution.
  const outlineImage = document.createElement('canvas')
  outlineImage.width = W * dpr
  outlineImage.height = H * dpr
  const o = outlineImage.getContext('2d')!
  o.scale(dpr, dpr)
  o.strokeStyle = 'rgba(230, 238, 232, 0.16)'
  o.lineWidth = 0.6
  const opath = geoPath(projection, o)
  o.beginPath()
  outlines.features.forEach((f) => opath(f))
  o.stroke()

  const img = outlineImage
  scene.decor = (ctx, w) => {
    ctx.globalAlpha = w
    ctx.drawImage(img, 0, 0, W, H)
  }
  /** A random point inside a named region, for the stories told on the map. */
  const pick = (name: string): [number, number] => {
    const bucket = buckets[names.indexOf(name)] ?? sea
    const p = bucket[Math.floor(rand() * bucket.length)] ?? 0
    return [(p % W) + rand(), Math.floor(p / W) + rand()]
  }
  return { scene, pick }
}

function sourcesScene(box: Box, dots: Dots, spacing: number) {
  const scene = emptyScene()
  const counts = sources.map((_, k) => dots.source.filter((s) => s === k).length)
  const circles = counts.map((n, k) => ({ k, n, r: discRadius(n, spacing) + 18, x: 0, y: 0 }))
  packSiblings(circles)
  const enclose = packEnclose(circles)!
  const scale = Math.min(1.4, (Math.min(box.w, box.h) * 0.44) / enclose.r)
  const at = new Array(sources.length).fill(0)
  for (let d = 0; d < DOTS; d++) {
    const c = circles[dots.source[d]]
    const [px, py] = phyllo(at[c.k]++, c.n, (c.r - 18) * scale)
    scene.x[d] = box.cx + (c.x - enclose.x) * scale + px
    scene.y[d] = box.cy + (c.y - enclose.y) * scale + py
    scene.c[d] = dots.source[d] + 1
    scene.s[d] = 2.1 * Math.max(0.8, scale)
  }
  circles.forEach((c) => {
    const x = box.cx + (c.x - enclose.x) * scale
    const y = box.cy + (c.y - enclose.y) * scale
    const r = (c.r - 18) * scale
    const share = Math.round((sources[c.k].records / corpus.records) * 100)
    const big = r > 40
    scene.labels.push(
      { text: sources[c.k].name, x, y: y + r + 16, size: big ? 14 : 12, weight: 600, align: 'center', maxWidth: 150 },
      { text: `${share}%`, x, y: y + r + (big ? 33 : 30), size: 12, color: ink.lichen, align: 'center' },
    )
  })
  return scene
}

/** The frozen file: one block of dots, a stripe per source, telemetry last. */
function blockLayout(box: Box, cell: number) {
  const cols = Math.ceil(Math.sqrt(DOTS * 1.9))
  const rows = Math.ceil(DOTS / cols)
  const bw = cols * cell
  const bh = rows * cell
  const left = box.cx - bw / 2 - (box.w > 600 ? 40 : 0)
  const top = box.cy - bh / 2
  return { cols, rows, bw, bh, left, top, at: (k: number): [number, number] => [left + Math.floor(k / rows) * cell, top + (k % rows) * cell] }
}

function snapshotScene(box: Box, dots: Dots, cell: number) {
  const scene = emptyScene()
  const b = blockLayout(box, cell)
  for (let d = 0; d < DOTS; d++) {
    ;[scene.x[d], scene.y[d]] = b.at(d)
    scene.c[d] = dots.source[d] + 1
    scene.s[d] = cell * 0.62
  }
  scene.labels.push(
    { text: 'One frozen download', x: b.left, y: b.top - 22, size: 22, serif: true, weight: 400 },
    { text: `${fmt(corpus.records)} records from ${corpus.datasets} datasets`, x: b.left, y: b.top + b.bh + 26, size: 13 },
    { text: `doi.org/${corpus.doi.slice(0, 22)}…`, x: b.left, y: b.top + b.bh + 44, size: 12, color: ink.lichen },
  )
  return scene
}

function cleaningScene(box: Box, dots: Dots, cell: number) {
  const scene = emptyScene()
  const b = blockLayout(box, cell)
  const pileCols = 8
  const pileX = b.left + b.bw + 34
  const nTele = dots.tele.reduce((a, t) => a + t, 0)
  const pileTop = b.top + b.bh - Math.ceil(nTele / pileCols) * cell
  let t = 0
  for (let d = 0; d < DOTS; d++) {
    scene.s[d] = cell * 0.62
    if (dots.tele[d]) {
      scene.x[d] = pileX + (t % pileCols) * cell
      scene.y[d] = pileTop + Math.floor(t / pileCols) * cell
      scene.c[d] = 9
      scene.a[d] = 0.75
      t++
    } else {
      ;[scene.x[d], scene.y[d]] = b.at(d)
      scene.c[d] = dots.managed[d] ? 8 : 0
    }
  }
  const legendY = b.top + b.bh + 28
  scene.labels.push(
    { text: 'Set aside', x: pileX, y: pileTop - 30, size: 13, weight: 600 },
    { text: `${fmt(corpus.telemetry)} tracking points`, x: pileX, y: pileTop - 13, size: 12, color: ink.lichen },
    { text: `${fmt(corpus.analysable - corpus.managed)} wild`, x: b.left + 14, y: legendY, size: 13 },
    { text: `${fmt(corpus.managed)} marked managed`, x: b.left + 154, y: legendY, size: 13 },
  )
  scene.decor = (ctx, w) => {
    ctx.globalAlpha = w
    ctx.fillStyle = `rgb(${COLOURS[0].join(',')})`
    ctx.beginPath()
    ctx.arc(b.left + 4, legendY - 4, 3.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = MANAGED
    ctx.beginPath()
    ctx.arc(b.left + 144, legendY - 4, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  return { scene, pile: { x: scene.x, y: scene.y } }
}

function timelineScene(box: Box, dots: Dots, data: SceneData, pile: { x: Float32Array; y: Float32Array }) {
  const scene = emptyScene()
  const months =
    data.months ??
    Array.from({ length: 141 }, (_, i) => ({
      month: `${2015 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
      records: 1,
    }))
  const perMonth = allocate(
    months.map((m) => m.records),
    dots.analysable.length,
  )
  const tallest = Math.max(...perMonth)
  const cw = Math.min(6, (box.w - 10) / months.length)
  const dy = Math.min(3.4, (box.h * 0.6) / tallest)
  const left = box.cx - (cw * months.length) / 2
  const base = box.cy + (tallest * dy) / 2
  const size = Math.max(1.2, Math.min(cw - 0.8, dy - 0.5, 2.6))

  // Wild at the bottom of each month, managed stacked on top.
  const ordered = [...dots.analysable].sort((p, q) => dots.managed[p] - dots.managed[q])
  const monthOf = new Int16Array(DOTS)
  {
    let k = 0
    const byMonth = [...dots.analysable]
    perMonth.forEach((n, m) => {
      for (let j = 0; j < n; j++) monthOf[byMonth[k++]] = m
    })
  }
  const height = new Int16Array(months.length)
  for (const d of ordered) {
    const m = monthOf[d]
    scene.x[d] = left + m * cw
    scene.y[d] = base - height[m]++ * dy
    scene.c[d] = dots.managed[d] ? 8 : 0
    scene.s[d] = size
  }
  for (let d = 0; d < DOTS; d++)
    if (dots.tele[d]) {
      scene.x[d] = pile.x[d]
      scene.y[d] = pile.y[d]
      scene.a[d] = 0
    }

  const xOf = (ym: string) => left + Math.max(0, months.findIndex((m) => m.month === ym)) * cw
  const bands = [
    { from: '2017-01', to: '2019-12', text: '2017–19' },
    { from: '2022-01', to: '2024-12', text: '2022–24' },
  ].map((b) => ({ ...b, x0: xOf(b.from) - 1, x1: xOf(b.to) + cw }))
  const top = base - tallest * dy - 20
  bands.forEach((b) =>
    scene.labels.push(
      { text: b.text, x: (b.x0 + b.x1) / 2, y: top - 8, size: 13, weight: 600, align: 'center' },
    ),
  )
  scene.labels.push({ text: 'compared', x: (bands[0].x1 + bands[1].x0) / 2, y: top - 8, size: 12, color: ink.lichen, align: 'center' })
  months.forEach((m, i) => {
    if (m.month.endsWith('-01') && (box.w > 600 || Number(m.month.slice(0, 4)) % 2 === 1))
      scene.labels.push({ text: m.month.slice(0, 4), x: left + i * cw, y: base + 22, size: 11, color: ink.lichen })
  })
  const tailX = left + months.length * cw
  scene.labels.push(
    { text: 'Still', x: tailX, y: base - 64, size: 12, color: ink.lichen, align: 'right' },
    { text: 'arriving', x: tailX, y: base - 49, size: 12, color: ink.lichen, align: 'right' },
  )

  scene.decor = (ctx, w) => {
    ctx.globalAlpha = w
    ctx.fillStyle = 'rgba(230, 238, 232, 0.05)'
    bands.forEach((b) => ctx.fillRect(b.x0, top, b.x1 - b.x0, base - top + 6))
    ctx.strokeStyle = 'rgba(230, 238, 232, 0.18)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(left - 4, base + 6)
    ctx.lineTo(tailX + 2, base + 6)
    ctx.moveTo(tailX - 3, base - 40)
    ctx.lineTo(tailX - 3, base - 14)
    ctx.stroke()
  }
  return scene
}

function forkScene(box: Box, dots: Dots, spacing: number) {
  const scene = emptyScene()
  const n = dots.analysable.length
  const r = Math.min(discRadius(n, spacing), box.h * 0.24)
  const sp = r / discRadius(n, 1)
  const db = { x: box.cx, y: box.y0 + r + 24 }
  const nodeY = box.y1 - 90
  const nodes = [
    { x: box.x0 + box.w * 0.2, y: nodeY, name: 'Calculator', detail: 'fixed formulas, written by hand' },
    { x: box.x1 - box.w * 0.2, y: nodeY, name: 'AI analyst', detail: 'Claude, writing its own queries' },
  ]
  const home = { x: new Float32Array(DOTS), y: new Float32Array(DOTS) }
  dots.analysable.forEach((d, k) => {
    const [px, py] = phyllo(k, n, r)
    scene.x[d] = home.x[d] = db.x + px
    scene.y[d] = home.y[d] = db.y + py
    scene.s[d] = Math.min(2.2, sp * 0.62)
    scene.c[d] = 0
  })
  for (let d = 0; d < DOTS; d++) if (dots.tele[d]) scene.a[d] = 0

  const flowing = dots.analysable.filter((d) => dots.flow[d])
  scene.animate = (t, s) => {
    flowing.forEach((d, j) => {
      const node = nodes[j % 2]
      const phase = (t * 0.16 + dots.jitter[d * 3] * 1.0) % 1
      const sx = home.x[d]
      const sy = home.y[d]
      const cx = (sx + node.x) / 2 + (dots.jitter[d * 3 + 1] - 0.5) * 40
      const cy = node.y - 40
      const u = 1 - phase
      s.x[d] = u * u * sx + 2 * u * phase * cx + phase * phase * node.x
      s.y[d] = u * u * sy + 2 * u * phase * cy + phase * phase * node.y
      s.a[d] = Math.sin(phase * Math.PI) * 0.95
      s.c[d] = j % 2 ? 12 : 0
    })
  }
  nodes.forEach((nd) =>
    scene.labels.push(
      { text: nd.name, x: nd.x, y: nd.y + 62, size: 22, serif: true, align: 'center' },
      { text: nd.detail, x: nd.x, y: nd.y + 82, size: 12, color: ink.lichen, align: 'center' },
    ),
  )
  scene.labels.push({ text: `${fmt(corpus.analysable)} records, one database`, x: db.x, y: db.y + r + 26, size: 13, align: 'center' })
  scene.decor = (ctx, w) => {
    ctx.globalAlpha = w
    ctx.strokeStyle = 'rgba(230, 238, 232, 0.35)'
    ctx.lineWidth = 1
    nodes.forEach((nd) => {
      ctx.beginPath()
      ctx.arc(nd.x, nd.y, 30, 0, Math.PI * 2)
      ctx.stroke()
    })
  }
  return { scene, home }
}

function insightsScene(box: Box, dots: Dots, home: { x: Float32Array; y: Float32Array }, spacing: number) {
  const scene = emptyScene()
  const clusterLabels: Label[][] = insights.map(() => [])
  const radii = insights.map((i) => discRadius(i.count, spacing) + 2)
  const slots = radii.map((r) => Math.max(2 * r + 28, 132))
  const oneRow = slots.reduce((a, b) => a + b, 0) <= box.w
  const rows = oneRow ? [[0, 1, 2, 3, 4]] : [[0, 1], [2, 3, 4]]
  const centres: { x: number; y: number }[] = []
  const rowGap = 70
  const rowHeights = rows.map((row) => Math.max(...row.map((k) => radii[k])) * 2)
  const total = rowHeights.reduce((a, b) => a + b, 0) + rowGap * rows.length
  let y = box.cy - total / 2
  rows.forEach((row, ri) => {
    const width = row.reduce((a, k) => a + slots[k], 0)
    let x = box.cx - width / 2
    const cy = y + rowHeights[ri] / 2
    row.forEach((k) => {
      centres[k] = { x: x + slots[k] / 2, y: cy }
      x += slots[k]
    })
    const labelY = cy + rowHeights[ri] / 2 + 24
    row.forEach((k) => {
      clusterLabels[k].push(
        { text: insights[k].name, x: centres[k].x, y: labelY, size: 14, weight: 600, align: 'center' },
        { text: `${fmt(insights[k].count)} found`, x: centres[k].x, y: labelY + 18, size: 13, align: 'center' },
        { text: insights[k].detail, x: centres[k].x, y: labelY + 36, size: 12, color: ink.lichen, align: 'center', maxWidth: slots[k] - 16 },
      )
      scene.labels.push(...clusterLabels[k])
    })
    y += rowHeights[ri] + rowGap
  })

  const at = new Array(insights.length).fill(0)
  for (let d = 0; d < DOTS; d++) {
    scene.s[d] = spacing * 0.62
    if (dots.finding[d] < 0) {
      scene.x[d] = home.x[d]
      scene.y[d] = home.y[d]
      scene.a[d] = 0
    }
  }
  // Attention-needing findings at the heart of each cluster.
  const members = insights.map(() => [] as number[])
  for (let d = 0; d < DOTS; d++) if (dots.finding[d] >= 0) members[dots.finding[d]].push(d)
  members.forEach((list, k) => {
    list.sort((p, q) => dots.alert[q] - dots.alert[p])
    list.forEach((d) => {
      const [px, py] = phyllo(at[k]++, list.length, radii[k] - 2)
      scene.x[d] = centres[k].x + px
      scene.y[d] = centres[k].y + py
      scene.c[d] = dots.alert[d] ? 10 : 11
      scene.a[d] = dots.alert[d] ? 1 : 0.7
    })
  })
  return { scene, clusterLabels, centres, radii }
}

/** One of the five questions: its cluster stays lit, the other four dim. */
function focusScene(
  dots: Dots,
  found: Scene,
  cluster: { labels: Label[]; centre: { x: number; y: number }; radius: number },
  k: number,
) {
  const scene = emptyScene()
  scene.x.set(found.x)
  scene.y.set(found.y)
  scene.s.set(found.s)
  scene.c.set(found.c)
  for (let d = 0; d < DOTS; d++) {
    const f = dots.finding[d]
    scene.a[d] = f === k ? Math.min(1, found.a[d] + 0.2) : found.a[d] * 0.12
  }
  scene.labels = cluster.labels
  // A ring, so even the smallest cluster (six regional hotspots) is easy to find.
  scene.decor = (ctx, w) => {
    ctx.globalAlpha = w * 0.45
    ctx.strokeStyle = ink.mist
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(cluster.centre.x, cluster.centre.y, Math.max(cluster.radius + 10, 22), 0, Math.PI * 2)
    ctx.stroke()
  }
  return scene
}

function scoringScene(box: Box, dots: Dots, prev: Scene) {
  const scene = emptyScene()
  const perLine = box.w >= priorityFindings * 7.5 + 20 ? priorityFindings : Math.ceil(priorityFindings / 2)
  const step = Math.min(8, (box.w - 10) / perLine)
  const lines = Math.ceil(priorityFindings / perLine)
  const rowH = 58 + lines * step
  const width = perLine * step
  const left = box.cx - width / 2
  const top = box.cy - (rowH * briefs.length) / 2 + 20
  for (let d = 0; d < DOTS; d++) {
    scene.x[d] = prev.x[d]
    scene.y[d] = prev.y[d]
    scene.a[d] = 0
    scene.s[d] = 2.2
    const r = dots.evalRow[d]
    if (r < 0) continue
    const j = dots.evalIdx[d]
    scene.x[d] = left + (j % perLine) * step + step / 2
    scene.y[d] = top + r * rowH + Math.floor(j / perLine) * step
    const found = j < Math.round(briefs[r].recall * priorityFindings)
    scene.c[d] = found ? 12 : 9
    scene.a[d] = 1
    scene.s[d] = step * 0.7
  }
  briefs.forEach((b, r) => {
    const y = top + r * rowH - 16
    scene.labels.push(
      { text: b.name, x: left, y, size: 20, serif: true },
      { text: b.detail, x: left + 78, y, size: 12, color: ink.lichen, maxWidth: width - 140 },
      { text: `${Math.round(b.recall * 100)}%`, x: left + width, y, size: 20, serif: true, align: 'right' },
    )
  })
  scene.labels.push({
    text: `Each dot is one of the ${priorityFindings} findings the calculator ranks first. Five runs per brief.`,
    x: left,
    y: top + briefs.length * rowH - 10,
    size: 12,
    color: ink.lichen,
    maxWidth: width,
  })
  return scene
}

/* ---------------------------------------------------------------- the stories */

/** Dots a story does not use stay where they were and fade out. */
function hiddenFrom(prev: Scene): Scene {
  const scene = emptyScene()
  scene.x.set(prev.x)
  scene.y.set(prev.y)
  scene.c.set(prev.c)
  scene.a.fill(0)
  return scene
}

/** Kanmantoo, zoomed: the region drawn in dots, and its 14 assessed species as a row. */
function kanmantooScene(box: Box, dots: Dots, data: SceneData, prev: Scene, W: number, H: number) {
  const scene = hiddenFrom(prev)
  const st = stories.kanmantoo
  const rand = rng(11)
  const markers = dots.analysable.slice(0, st.assessed)
  const fill = dots.analysable.slice(st.assessed)
  const area = { x0: box.x0 + 20, y0: box.y0 + 50, x1: box.x1 - 20, y1: box.y0 + box.h * 0.6 }
  const feature = data.outlines?.features.find((f) => f.properties.name === st.region)
  let outline: Path2D | null = null

  const pixels: number[] = []
  if (feature) {
    const projection = geoMercator().fitExtent(
      [
        [area.x0, area.y0],
        [area.x1, area.y1],
      ],
      feature,
    )
    const mask = document.createElement('canvas')
    mask.width = W
    mask.height = H
    const m = mask.getContext('2d', { willReadFrequently: true })!
    m.beginPath()
    geoPath(projection, m)(feature)
    m.fill()
    const x0 = Math.max(0, Math.floor(area.x0))
    const y0 = Math.max(0, Math.floor(area.y0))
    const w = Math.min(W, Math.ceil(area.x1)) - x0
    const h = Math.min(H, Math.ceil(area.y1)) - y0
    const img = m.getImageData(x0, y0, w, h).data
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (img[(y * w + x) * 4 + 3] === 255) pixels.push((y0 + y) * W + x0 + x)
    outline = new Path2D(geoPath(projection)(feature) ?? '')
  }
  fill.forEach((d, k) => {
    if (pixels.length) {
      const p = pixels[Math.floor(rand() * pixels.length)]
      scene.x[d] = (p % W) + rand()
      scene.y[d] = Math.floor(p / W) + rand()
    } else {
      const [px, py] = phyllo(k, fill.length, Math.min(area.x1 - area.x0, area.y1 - area.y0) / 2)
      scene.x[d] = (area.x0 + area.x1) / 2 + px
      scene.y[d] = (area.y0 + area.y1) / 2 + py
    }
    scene.a[d] = 0.5
    scene.s[d] = 1.6
    scene.c[d] = 0
  })

  const spacing = Math.min(34, box.w / (st.assessed + 2))
  const rowY = box.y0 + box.h * 0.75
  const left = box.cx - (spacing * (st.assessed - 1)) / 2
  markers.forEach((d, k) => {
    scene.x[d] = left + k * spacing
    scene.y[d] = rowY
    scene.s[d] = Math.min(13, spacing * 0.5)
    scene.c[d] = k < st.increased ? 12 : 9
    scene.a[d] = 1
  })
  const expected = Math.round(st.assessed * st.expectedShare)
  scene.labels.push(
    { text: 'Kanmantoo bioregion', x: area.x0, y: area.y0 - 22, size: 24, serif: true },
    { text: 'South Australia, including Kangaroo Island', x: area.x0, y: area.y0 - 4, size: 12, color: ink.lichen },
    { text: `${st.assessed} threatened species assessed here`, x: box.cx, y: rowY + 34, size: 13, weight: 600, align: 'center' },
    {
      text: `${st.increased} recorded more often, none less often. By chance, about ${expected} would be.`,
      x: box.cx,
      y: rowY + 53,
      size: 12,
      color: ink.lichen,
      align: 'center',
      maxWidth: box.w - 40,
    },
  )
  if (outline) {
    const path = outline
    scene.decor = (ctx, w) => {
      ctx.globalAlpha = w
      ctx.strokeStyle = 'rgba(230, 238, 232, 0.4)'
      ctx.lineWidth = 1
      ctx.stroke(path)
    }
  }
  return scene
}

/** Booroolong Frog: places-and-months with frog recording in its range, lit where it was recorded. */
function frogScene(box: Box, dots: Dots, prev: Scene) {
  const scene = hiddenFrom(prev)
  const st = stories.frog
  const rand = rng(23)
  const cols = 13
  const tallest = Math.ceil(Math.max(...st.visits) / cols)
  const cell = Math.min(11, (box.h * 0.5) / tallest)
  const gap = Math.min(110, box.w * 0.14)
  const base = box.cy + (tallest * cell) / 2
  const windows = ['2017–19', '2022–24']
  let used = 0
  st.visits.forEach((n, side) => {
    const gx = side === 0 ? box.cx - gap / 2 - cols * cell : box.cx + gap / 2
    const members = dots.analysable.slice(used, used + n)
    used += n
    const lit = new Set<number>()
    while (lit.size < st.detections[side]) lit.add(Math.floor(rand() * n))
    members.forEach((d, k) => {
      scene.x[d] = gx + (k % cols) * cell + cell / 2
      scene.y[d] = base - Math.floor(k / cols) * cell
      scene.s[d] = cell * 0.62
      scene.c[d] = lit.has(k) ? 12 : 9
      scene.a[d] = 1
    })
    const top = base - Math.ceil(n / cols) * cell - 6
    const share = Math.round((st.detections[side] / n) * 100)
    const heading = cols * cell < 150 ? 16 : 22
    scene.labels.push(
      { text: windows[side], x: gx, y: top - 10, size: heading, serif: true },
      { text: `${share}%`, x: gx + cols * cell, y: top - 10, size: heading, serif: true, align: 'right' },
      { text: `Recorded in ${st.detections[side]} of ${n}`, x: gx, y: base + 26, size: 13 },
    )
  })
  const left = box.cx - gap / 2 - cols * cell
  scene.labels.push({
    text: 'Each dot is a 10 km square in a month when someone recorded frogs within its range. Lit: the Booroolong Frog was among them.',
    x: left,
    y: base + 52,
    size: 12,
    color: ink.lichen,
    maxWidth: cols * cell * 2 + gap,
  })
  return scene
}

/** Brush-tailed Tree-rat: its earlier records in the Top End, and one record far to the south. */
function treeRatScene(box: Box, dots: Dots, map: Scene, pick: (name: string) => [number, number]) {
  const scene = emptyScene()
  const st = stories.treeRat
  scene.x.set(map.x)
  scene.y.set(map.y)
  for (let d = 0; d < DOTS; d++) scene.a[d] = map.a[d] * 0.22
  scene.s.fill(1.9)

  const names = Object.keys(st.home)
  const perRegion = allocate(Object.values(st.home), 40)
  const home = dots.analysable.slice(500, 540)
  let k = 0
  let hx = 0
  let hy = 0
  let minX = Infinity
  perRegion.forEach((n, r) => {
    for (let j = 0; j < n; j++, k++) {
      const d = home[k]
      ;[scene.x[d], scene.y[d]] = pick(names[r])
      scene.a[d] = 1
      scene.s[d] = 2.8
      hx += scene.x[d] / home.length
      hy += scene.y[d] / home.length
      minX = Math.min(minX, scene.x[d])
    }
  })
  const out = dots.analysable[600]
  const [ox, oy] = pick(st.region)
  scene.x[out] = ox
  scene.y[out] = oy
  scene.c[out] = 10
  scene.s[out] = 7
  scene.a[out] = 1

  const earlier = Object.values(st.home).reduce((a, b) => a + b, 0)
  const flip = ox + 210 > box.x1
  scene.labels.push(
    { text: `${fmt(earlier)} earlier records`, x: minX - 16, y: hy - 4, size: 13, weight: 600, align: 'right' },
    { text: 'all in the Top End', x: minX - 16, y: hy + 13, size: 12, color: ink.lichen, align: 'right' },
    { text: '1 record, September 2026', x: flip ? ox - 18 : ox + 18, y: oy - 2, size: 13, weight: 600, align: flip ? 'right' : 'left' },
    { text: `${fmt(st.km)} km from any earlier one`, x: flip ? ox - 18 : ox + 18, y: oy + 15, size: 12, color: ink.lichen, align: flip ? 'right' : 'left' },
  )
  scene.decor = (ctx, w, t) => {
    map.decor?.(ctx, w * 0.6, t)
    ctx.globalAlpha = w * 0.7
    ctx.strokeStyle = ALERT
    ctx.lineWidth = 1
    ctx.setLineDash([3, 5])
    ctx.beginPath()
    ctx.moveTo(hx, hy)
    ctx.quadraticCurveTo((hx + ox) / 2 + Math.abs(oy - hy) * 0.35, (hy + oy) / 2, ox, oy)
    ctx.stroke()
    ctx.setLineDash([])
    const phase = (t % 1.8) / 1.8
    ctx.globalAlpha = w * (1 - phase)
    ctx.beginPath()
    ctx.arc(ox, oy, 6 + phase * 22, 0, Math.PI * 2)
    ctx.stroke()
  }
  return scene
}

/* ---------------------------------------------------------------- the outline's other chapters */

const swatch = (ctx: CanvasRenderingContext2D, x: number, y: number, colour: string) => {
  ctx.fillStyle = colour
  ctx.beginPath()
  ctx.arc(x, y, 3.5, 0, Math.PI * 2)
  ctx.fill()
}
const rgb = (k: number) => `rgb(${COLOURS[k].join(',')})`

/** Range change: two contractions, each earlier record split by whether its source still records. */
function rangesScene(box: Box, dots: Dots, prev: Scene, small: boolean) {
  const scene = hiddenFrom(prev)
  const cell = small ? 9 : 13
  const side = cell * 10
  const gap = Math.min(120, box.w * 0.16)
  const top = box.cy - side / 2
  ranges.forEach((r, i) => {
    const gx = i === 0 ? box.cx - gap / 2 - side : box.cx + gap / 2
    const still = Math.round((1 - r.stoppedShare) * 100)
    dots.analysable.slice(i * 100, i * 100 + 100).forEach((d, k) => {
      scene.x[d] = gx + (k % 10) * cell + cell / 2
      scene.y[d] = top + side - Math.floor(k / 10) * cell - cell / 2
      scene.s[d] = cell * 0.62
      scene.c[d] = k < still ? 0 : 10
      scene.a[d] = k < still ? 1 : 0.85
    })
    scene.labels.push(
      { text: r.name, x: gx, y: top - 40, size: small ? 17 : 22, serif: true },
      { text: `Range ${Math.round(r.aoo * 100)}%`, x: gx, y: top - 16, size: 13, weight: 600, color: ALERT },
      { text: `Records ${fmt(r.records[0])} → ${fmt(r.records[1])}`, x: gx, y: top + side + 24, size: 13 },
      { text: `${still}% from sources still recording`, x: gx, y: top + side + 42, size: 12, color: ink.lichen, maxWidth: side + gap / 2 },
    )
  })
  const left = box.cx - gap / 2 - side
  const legend = top + side + 84
  scene.labels.push(
    { text: 'Each square is 1% of its 2017–19 records.', x: left, y: legend, size: 12, color: ink.lichen },
    { text: 'from a source still recording', x: left + 12, y: legend + 22, size: 12 },
    { text: 'from a source that has stopped', x: left + 12 + (small ? 0 : 200), y: legend + (small ? 42 : 22), size: 12 },
  )
  scene.decor = (ctx, w) => {
    ctx.globalAlpha = w
    swatch(ctx, left + 3, legend + 18, rgb(0))
    swatch(ctx, left + 3 + (small ? 0 : 200), legend + (small ? 38 : 18), ALERT)
  }
  return scene
}

/** The AI's audit: the BioNet sanctuary records it found labelled wild, lit in the frozen file. */
function auditScene(box: Box, dots: Dots, cell: number) {
  const scene = emptyScene()
  const b = blockLayout(box, cell)
  const bionet = sources.findIndex((s) => s.key === 'bionet')
  let minX = Infinity
  let maxX = -Infinity
  for (let d = 0; d < DOTS; d++) {
    ;[scene.x[d], scene.y[d]] = b.at(d)
    scene.s[d] = cell * 0.62
    const haven = dots.managed[d] && dots.source[d] === bionet
    scene.c[d] = haven ? 8 : 0
    scene.a[d] = haven ? 1 : dots.tele[d] ? 0 : 0.22
    if (haven) {
      minX = Math.min(minX, scene.x[d])
      maxX = Math.max(maxX, scene.x[d])
    }
  }
  scene.labels.push(
    { text: `About ${fmt(audit.havenRecords)} NSW records`, x: minX, y: b.top - 34, size: 13, weight: 600 },
    { text: 'from fenced sanctuaries, labelled as wild', x: minX, y: b.top - 16, size: 12, color: ink.lichen },
    { text: `Found by the AI. ${audit.rulesFromAi} of our ${audit.rules} sanctuary rules came from its findings.`, x: b.left, y: b.top + b.bh + 28, size: 13, maxWidth: b.bw + 60 },
  )
  scene.decor = (ctx, w) => {
    ctx.globalAlpha = w * 0.6
    ctx.strokeStyle = MANAGED
    ctx.lineWidth = 1
    ctx.strokeRect(minX - cell, b.top - cell, maxX - minX + cell * 2, b.bh + cell)
  }
  return scene
}

/* ---------------------------------------------------------------- the engine */

export function createPipelineScene(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
  const ctx = canvas.getContext('2d')!
  const dots = makeDots()
  let scenes: Scene[] = []
  let data: SceneData | null = null
  let W = 0
  let H = 0
  let dpr = 1
  let target = 0
  let shown = 0
  let raf = 0
  let last = 0
  let introStart = -1
  const scatter = { x: new Float32Array(DOTS), y: new Float32Array(DOTS) }
  const styleCache = new Map<number, string>()

  function vizBox(): Box {
    const wide = W >= 960
    const x0 = wide ? W * 0.43 : 20
    const x1 = wide ? W - 56 : W - 20
    const y0 = wide ? H * 0.1 : H * 0.05
    const y1 = wide ? H * 0.92 : H * 0.55
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
  }

  function build() {
    if (!data) return
    const box = vizBox()
    const small = box.w < 600
    const cell = small ? 3 : 5
    const spacing = small ? 2.9 : 3.8
    const { scene: map, pick } = mapScene(box, dots, data, W, H, dpr)
    const clean = cleaningScene(box, dots, cell)
    const fork = forkScene(box, dots, spacing)
    const { scene: found, clusterLabels, centres, radii } = insightsScene(box, dots, fork.home, small ? spacing : 4.4)
    const focus = insights.map((_, k) =>
      focusScene(dots, found, { labels: clusterLabels[k], centre: centres[k], radius: radii[k] }, k),
    )
    const treeRat = treeRatScene(box, dots, map, pick)
    scenes = [
      map,
      sourcesScene(box, dots, spacing),
      snapshotScene(box, dots, cell),
      clean.scene,
      timelineScene(box, dots, data, clean.pile),
      fork.scene,
      found,
      focus[0],
      focus[1],
      rangesScene(box, dots, focus[1], small),
      focus[2],
      frogScene(box, dots, focus[2]),
      focus[3],
      kanmantooScene(box, dots, data, focus[3], W, H),
      focus[4],
      treeRat,
      scoringScene(box, dots, treeRat),
      auditScene(box, dots, cell),
      map,
    ]
    if (scenes.length !== SCENES) throw new Error(`expected ${SCENES} scenes, built ${scenes.length}`)
    const rand = rng(99)
    for (let d = 0; d < DOTS; d++) {
      scatter.x[d] = rand() * W
      scatter.y[d] = rand() * H
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = Math.round(rect.width)
    H = Math.round(rect.height)
    canvas.width = W * dpr
    canvas.height = H * dpr
    build()
  }

  function colour(ca: number, cb: number, t: number) {
    const A = COLOURS[ca]
    const B = COLOURS[cb]
    const r = Math.round(A[0] + (B[0] - A[0]) * t)
    const g = Math.round(A[1] + (B[1] - A[1]) * t)
    const b = Math.round(A[2] + (B[2] - A[2]) * t)
    const key = (r << 16) | (g << 8) | b
    let s = styleCache.get(key)
    if (!s) {
      s = `rgb(${r},${g},${b})`
      if (styleCache.size < 20000) styleCache.set(key, s)
    }
    return s
  }

  function wrap(text: string, maxWidth: number): string[] {
    const words = text.split(' ')
    const lines: string[] = []
    let line = ''
    for (const w of words) {
      const next = line ? `${line} ${w}` : w
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line)
        line = w
      } else line = next
    }
    if (line) lines.push(line)
    return lines
  }

  function drawLabels(labels: Label[], alpha: number) {
    if (alpha <= 0.01) return
    ctx.globalAlpha = alpha
    ctx.textBaseline = 'alphabetic'
    for (const l of labels) {
      const size = l.size ?? 13
      ctx.font = l.serif
        ? `${l.weight ?? 400} ${size}px "Newsreader Variable", Georgia, serif`
        : `${l.weight ?? 450} ${size}px "Hanken Grotesk Variable", system-ui, sans-serif`
      ctx.fillStyle = l.color ?? ink.mist
      ctx.textAlign = l.align ?? 'left'
      const lines = l.maxWidth ? wrap(l.text, l.maxWidth) : [l.text]
      lines.forEach((line, i) => ctx.fillText(line, l.x, l.y + i * size * 1.3))
    }
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.1, (now - (last || now)) / 1000)
    last = now
    const t = now / 1000
    shown = opts.reducedMotion ? target : shown + (target - shown) * (1 - Math.exp(-dt * 5))
    if (Math.abs(target - shown) < 0.0005) shown = target

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    if (!scenes.length) return

    const a = Math.min(Math.floor(shown), SCENES - 1)
    const b = Math.min(a + 1, SCENES - 1)
    // Hold each scene while its text is centred; move only in between.
    const f = clamp((shown - a - 0.22) / 0.56)
    const A = scenes[a]
    const B = scenes[b]
    A.animate?.(t, A)
    if (B !== A) B.animate?.(t, B)

    const wa = 1 - f
    const wb = f
    A.decor?.(ctx, wa, t)
    if (b !== a) B.decor?.(ctx, wb, t)

    // Seconds since the dots first gathered; reduced motion starts with them already in place.
    const intro = introStart >= 0 && !opts.reducedMotion ? (now - introStart) / 1000 : Infinity
    const drift = opts.reducedMotion ? 0 : 1

    for (let d = 0; d < DOTS; d++) {
      const j0 = dots.jitter[d * 3]
      const j1 = dots.jitter[d * 3 + 1]
      const local = ease(clamp((f - j0 * 0.35) / 0.65))
      const ax = A.x[d]
      const ay = A.y[d]
      const bx = B.x[d]
      const by = B.y[d]
      // Each dot travels on its own gentle arc rather than a straight line.
      const mx = (ax + bx) / 2 + (ay - by) * (j1 - 0.5) * 0.5
      const my = (ay + by) / 2 + (bx - ax) * (j1 - 0.5) * 0.5
      const u = 1 - local
      let x = u * u * ax + 2 * u * local * mx + local * local * bx
      let y = u * u * ay + 2 * u * local * my + local * local * by
      let alpha = A.a[d] + (B.a[d] - A.a[d]) * local
      const size = A.s[d] + (B.s[d] - A.s[d]) * local

      if (intro < 2.4) {
        const k = ease(clamp((intro - j0 * 0.9) / 1.4))
        x = scatter.x[d] + (x - scatter.x[d]) * k
        y = scatter.y[d] + (y - scatter.y[d]) * k
        alpha *= k
      }
      if (alpha <= 0.01) continue
      x += Math.sin(t * 0.7 + d) * 0.35 * drift
      y += Math.cos(t * 0.6 + d * 1.3) * 0.35 * drift

      ctx.globalAlpha = alpha
      ctx.fillStyle = A.c[d] === B.c[d] ? colour(A.c[d], A.c[d], 0) : colour(A.c[d], B.c[d], local)
      if (size > 3.2) {
        ctx.beginPath()
        ctx.arc(x, y, size / 2, 0, Math.PI * 2)
        ctx.fill()
      } else ctx.fillRect(x - size / 2, y - size / 2, size, size)
    }

    const labelWeight = (s: number) => clamp(1 - Math.abs(shown - s) * 3.2) * clamp(intro - 1.2)
    drawLabels(A.labels, labelWeight(a))
    if (b !== a) drawLabels(B.labels, labelWeight(b))
    ctx.globalAlpha = 1
  }

  let resizeTimer = 0
  const onResize = () => {
    clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(resize, 120)
  }
  window.addEventListener('resize', onResize)
  resize()
  raf = requestAnimationFrame(frame)

  return {
    setData(d: SceneData) {
      data = d
      build()
      introStart = performance.now()
    },
    setProgress(p: number) {
      target = clamp(p, 0, SCENES - 1)
    },
    destroy() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    },
  }
}
