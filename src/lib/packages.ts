// Package browse data contract — the only file PLP/PDP screens talk to.
//
// Flow: pick your vehicle (year -> make -> model[/trim]) -> resolve the vehicle
// row -> list the packages that fit it -> open one package's full composition.
//
// The packages collection is live with the interim v16 seed (see
// scripts/packages/seed_v16_interim.py) until the curation pass replaces it
// (two-round model: a large curated offering, then `ncsw_pick = true` on the
// handful we recommend per group — the PLP filter defaults to picks).
//
// Wiring model: every component is a slug FK into its product collection and
// the package stores NO price truth of its own. `price_total`/`price_installed`
// are caches; `price_breakdown` records the line arithmetic. After any product
// price change, scripts/packages/reprice_packages.py recomputes the caches —
// that's the cascade. Fit key: `vehicle_category` is the envelope class
// (truck/trunk/cargo), matching vehicles.vehicle_category directly.
import { getItems } from './directus'

// 2026-11-26: the list and detail screens now read `systems` / `system_variants` /
// `system_variant_parts` instead of the `packages` collection. A variant is one
// hand-entered, engineered system; its price is its parts added up at request
// time (nothing stored). Installed price = parts + the system's flat base install
// (`systems.install_price`) + the sub stage price of an installation the car can
// take (`sub_enclosures.price` for that installation, sub size and count).
// Trucks take sealed variants under the (lifted) rear seat or as a blow-through
// from the bed, and infinite baffle variants on the cab's back wall or in the
// floor under the front seats, wherever the drivers fit that truck's space.

// ------------------------------------------------------------- vehicle picker

export type VehicleFacet = { value: string; count: number }

export async function fetchYears(): Promise<string[]> {
  const rows = await getItems<{ year: number }>('vehicles', {
    groupBy: ['year'],
    sort: ['-year'],
    limit: -1,
  })
  return rows.map((r) => String(r.year))
}

export async function fetchMakes(year: string): Promise<string[]> {
  const rows = await getItems<{ make: string }>('vehicles', {
    filter: { year: { _eq: year } },
    groupBy: ['make'],
    sort: ['make'],
    limit: -1,
  })
  return rows.map((r) => r.make)
}

export async function fetchModels(year: string, make: string): Promise<string[]> {
  const rows = await getItems<{ model: string }>('vehicles', {
    filter: { year: { _eq: year }, make: { _eq: make } },
    groupBy: ['model'],
    sort: ['model'],
    limit: -1,
  })
  return rows.map((r) => r.model)
}

// A vehicle row is identified by year · make · model · series · cab · trim ·
// powertrain. `model` is the nameplate only (Silverado, Ram, F-250); `series`
// is the duty designation sold under it (1500, 2500HD, Super Duty, XD) and is
// null for vehicles that have none. `cab_type` is the four-value install class
// (regular/extended/crew/mega); `cab_type_name` is the brand name the picker
// shows (SuperCab, Quad Cab, CrewMax) — two brand cabs can share a class in the
// same year, so the picker filters on the name. `powertrain` separates rows
// whose install envelope differs by engine (Maverick hybrid vs EcoBoost: the
// hybrid battery takes one under-seat pocket) and the PHEV/EV twins of a trim.
export type BuilderSettings = Record<string,{front?:string; cargo?:string; change?:string; finish?:string; reference?:number|null; systems?:number[]; alignment?:string}>

/** The front sub count is a variant. Rear alignment is part of the design. */
export function acousticBase(profiles:BuilderSettings | undefined, pkg:PackageSummary) {
  if (!profiles || !pkg.system || !pkg.bass_alignment) return null
  const alignment = pkg.bass_alignment === 'true_ib' ? 'infinite-baffle' : pkg.bass_alignment
  const matches = Object.entries(profiles).filter(([target, row]) =>
    target.startsWith('topologies/') && row.alignment === alignment && row.systems?.includes(pkg.system!)
  )
  return matches.length === 1 ? matches[0][1].reference ?? null : null
}
export type Vehicle = {
  installation?: {filters:string[]; profiles:BuilderSettings}
  vehicle_id: string
  year: number
  make: string
  model: string
  series: string | null
  trim: string | null
  powertrain: string | null
  body_style: string | null
  // separates a 2-door and a 4-door sold under the same name, trim and body
  doors?: number | string | null
  vehicle_category: string | null
  segment: string | null
  cab_type: string | null
  cab_type_name: string | null
  luggage_volume_cuft: number | null
  acoustic_volume_cuft: number | null
  // The engine that separates otherwise identical rows. Filled for the pre-1990
  // cars, whose `trim` was imported holding an engine spec ("1.6 MT (85 Hp)")
  // rather than a trim name; `powertrain` on those rows is only ICE or Diesel,
  // so it is these figures, not powertrain, that tell the rows apart.
  engine_displacement_l?: number | null
  engine_hp?: number | null
  transmission?: string | null
  drivetrain?: string | null
  // Trunk / cargo opening the enclosure has to fit in (cars and SUVs).
  boot_width_in?: number | null
  boot_height_in?: number | null
  boot_depth_in?: number | null
  // True when NCSW does not install a substage in this vehicle at all; the
  // page shows `substage_not_offered_reason` instead of a package list.
  substage_not_offered?: boolean | null
  // one of the 15 body types; packages list the ones they are built for
  body_type?: string | null
  substage_not_offered_reason?: string | null
  // Under-seat sub stage price is an estimate for this truck; the page shows this note (Brett, 2026-12-06).
  substage_estimate_note?: string | null
  // Trucks only. `substage_topologies` lists the enclosure types the truck
  // takes; the four figures below are what lanefit.py judged the cut-the-body
  // installs on (wall to cut, wall depth for a motor in the cab, height under
  // the front seat). Null depth / height = that install is not offered.
  substage_topologies?: string | null
  substage_blowthrough_option?: boolean | null
  substage_ib_bed_option?: boolean | null
  truck_wall_width_in?: number | null
  truck_wall_height_in?: number | null
  truck_ib_wall_depth_in?: number | null
  truck_floor_ib_height_in?: number | null
  // Where the box goes and the space there: for `under-seat-lifted` the width,
  // depth and height under the rear seat, the height including the seat lift;
  // for `behind-front-seat` / `behind-rear-seat` the space behind that seat;
  // for `jump-seats-deleted` / `rear-seat-deleted` the space the seats leave.
  // `substage_pockets` = 2 when the space is split in two. `cab_format` gives
  // the cab size the truck's packages are balanced for (truckCabSize).
  substage_lane?: string | null
  substage_width_in?: number | null
  substage_depth_in?: number | null
  substage_height_in?: number | null
  // how much of substage_height_in is the seat lift
  rear_seat_lift_in?: number | null
  substage_pockets?: number | null
  cab_format?: string | null
  // Floor infinite baffle under the lifted rear seat, motor in the cab: offered
  // only on trucks that take no full-frame driver in the cab any other way.
  truck_rear_floor_ib_option?: boolean | null
  // does the rear seatback fold: 'folds' | 'fixed' | 'varies' | 'no rear seat' (blank = not settled)
  rear_seat_fold?: string | null
  // a fixed seat's ski pass-through: true / false (blank = not settled)
  rear_seat_ski_pass?: boolean | null
  // the factory tweeter location a budget install can use: 'sail' | 'dash' | 'a-pillar'
  factory_tweeter?: string | null
  // Factory dash speaker position and its size (empty = none). Decides whether
  // a front stage with a dash driver - a wideband or a three-way midrange - can
  // be offered (vehicleDashClass).
  dash?: string | null
  // Factory sail panel / upper front door position (size or 'present'; 'none' or
  // blank = no sail location). Decides where an included tweeter goes.
  sail?: string | null
  // Head unit facts (2026-11-12/13 dash-kit and CarPlay work): what the dash
  // allows, the radio opening, the dash kit's price, the factory radio's CarPlay
  // status and the CarPlay box(es) picked for its screen (accessories slugs).
  // The dash kit is a part (dash_kits, 2026-12-06): the vehicle points to it and
  // dash_kit_price is filled from that row's price when the vehicle is read.
  head_unit_type?: string | null
  radio_opening?: string | null
  dash_kit_part?: { price?: number | string | null; slug?: string | null } | null
  dash_kit_price?: number | string | null
  factory_hu_upgrade?: string | null
  carplay_boxes?: string | null
  // No front door location for a 6.5 in woofer (woofers under the seats or in
  // the kick panels, or only a 100 mm door spot): the door two-way is not offered.
  no_door_woofer_location?: boolean | null
  has_fullrange_output?: string | boolean | null
  // The factory sound system this car was most likely built with, and the
  // picker label(s) it could be ordered with ('Base: … | Bose: …'). A single
  // label means there was never a choice, so `factory_audio_system` IS the car's
  // system - used when the per-choice rows cannot be read.
  factory_audio_system?: string | null
  branded_system_name?: string | null
}

const VEHICLE_FIELDS = [
  'vehicle_id', 'year', 'make', 'model', 'series', 'trim', 'powertrain', 'body_style', 'doors',
  'vehicle_category', 'segment', 'cab_type', 'cab_type_name',
  'luggage_volume_cuft', 'acoustic_volume_cuft',
  'boot_width_in', 'boot_height_in', 'boot_depth_in',
  'substage_not_offered', 'substage_not_offered_reason', 'substage_estimate_note', 'body_type',
  'substage_blowthrough_option', 'substage_ib_bed_option',
  'truck_wall_width_in', 'truck_wall_height_in', 'truck_ib_wall_depth_in', 'truck_floor_ib_height_in',
  'substage_lane', 'substage_width_in', 'substage_depth_in', 'substage_height_in', 'rear_seat_lift_in', 'substage_pockets', 'cab_format',
  'dash', 'sail', 'truck_rear_floor_ib_option',
  'head_unit_type', 'radio_opening', 'dash_kit_part.price', 'dash_kit_part.slug', 'factory_hu_upgrade', 'carplay_boxes', 'no_door_woofer_location',
  'rear_seat_fold', 'rear_seat_ski_pass', 'factory_tweeter',
  'factory_audio_system', 'branded_system_name', 'has_fullrange_output',
]

/** The dash kit's price, read from the kit the vehicle points to (dash_kits). */
function withKitPrice<T extends Vehicle>(rows: T[]): T[] {
  return rows.map((r) => ({ ...r, dash_kit_price: r.dash_kit_part?.price ?? null }))
}

/** Customer-facing names for the powertrain codes stored on vehicles. */
export const POWERTRAIN_LABEL: Record<string, string> = {
  ICE: 'Gas',
  Diesel: 'Diesel',
  'Full Hybrid': 'Hybrid',
  'Mild Hybrid': 'Mild hybrid',
  PHEV: 'Plug-in hybrid',
  EV: 'Electric',
}

export function powertrainLabel(code: string | null | undefined): string {
  return code ? POWERTRAIN_LABEL[code] ?? code : ''
}

/** "1.6L 85 hp manual" — the engine itself, for the rows that carry its figures.
 * Empty for everything else, which is every vehicle from 1990 on. */
export function engineSpecLabel(
  v: Pick<Vehicle, 'engine_displacement_l' | 'engine_hp' | 'transmission' | 'drivetrain' | 'powertrain'>,
): string {
  if (v.engine_displacement_l == null && v.engine_hp == null) return ''
  const parts: string[] = []
  if (v.engine_displacement_l != null) parts.push(`${v.engine_displacement_l.toFixed(1)}L`)
  if (v.engine_hp != null) parts.push(`${v.engine_hp} hp`)
  if (v.transmission) {
    const [box, speeds] = v.transmission.split(' ')
    const name = box === 'MT' ? 'manual' : box === 'AT' ? 'automatic' : box.toLowerCase()
    parts.push(speeds ? `${speeds} ${name}` : name)
  }
  if (v.drivetrain) parts.push(v.drivetrain)
  // The fuel has to stay in the label: a 1.6 diesel and a 1.6 petrol of the same
  // output are two different cars, and the diesel marker lives on `powertrain`.
  if (v.powertrain && v.powertrain !== 'ICE') parts.push(powertrainLabel(v.powertrain).toLowerCase())
  return parts.join(' ')
}

/** `trim` holds a trim name only when the row has no engine figures. The pre-1990
 * import put an engine spec in that column, and an engine spec is not a trim —
 * it belongs to the Engine step, so it is withheld from the Trim one. */
export function displayTrim(v: Pick<Vehicle, 'trim' | 'engine_displacement_l' | 'engine_hp'>): string | null {
  return v.engine_displacement_l == null && v.engine_hp == null ? v.trim : null
}

/** What the Engine step offers for a row: its engine where we hold the figures,
 * otherwise its powertrain — the two never mix within one model-year. */
export function engineKey(v: Vehicle): string {
  return engineSpecLabel(v) || v.powertrain || ''
}

/** Display text for an engine key, which is either a powertrain code or already
 * a written-out engine. */
export function engineLabel(key: string): string {
  return POWERTRAIN_LABEL[key] ?? key
}

/** Every row for a year+make+model. The picker derives its remaining steps
 * (series, cab, trim) from this one result instead of a request per step. */
export async function fetchVehicleRows(year: string, make: string, model: string): Promise<Vehicle[]> {
  return withKitPrice(await getItems<Vehicle>('vehicles', {
    filter: { year: { _eq: year }, make: { _eq: make }, model: { _eq: model } },
    fields: VEHICLE_FIELDS,
    sort: ['series', 'cab_type_name', 'trim', 'powertrain'],
    limit: 500,
  }))
}

/** "2019 Chevrolet Silverado 2500HD" — series joins the name when present. */
export function vehicleName(v: Pick<Vehicle, 'year' | 'make' | 'model' | 'series'>): string {
  return [v.year, v.make, v.model, v.series].filter(Boolean).join(' ')
}

/** "Crew Cab LTZ" — the cab (trucks) and trim that pin down the exact row, or
 * the engine where that is what separates them ("1.6L 85 hp manual"). */
export function vehicleVariant(
  v: Pick<
    Vehicle,
    'cab_type_name' | 'trim' | 'powertrain' | 'engine_displacement_l' | 'engine_hp' | 'transmission' | 'drivetrain'
  >,
): string {
  return [v.cab_type_name, displayTrim(v) || engineSpecLabel(v)].filter(Boolean).join(' ')
}

// ---- the car in the address -------------------------------------------------
// Home / Vehicle / Trim / System (Brett, 2026-12-12). The address of each page
// holds the answers so far, so every breadcrumb step links back with them kept
// and a customer can save or share their exact car. A page reads an answer only
// where its car asks that question, so an answer that no longer applies is harmless.
export type CarAnswers = {
  year: string
  make: string
  model: string
  trim?: string
  series?: string
  body?: string
  doors?: string
  cab?: string
  engine?: string
  /** the factory audio system's id (factory_audio_systems) */
  sys?: string
  /** 'folds' | 'fixed' */
  seat?: string
  /** 'door' | 'none': whether the owner's truck has the optional factory tweeters */
  tw?: string
}

/** The series answer for the plain model where others carry a series name (F-250 vs F-250 Super Duty). */
export const PLAIN_SERIES = 'none'

const ANSWER_KEYS = ['year', 'make', 'model', 'trim', 'series', 'body', 'doors', 'cab', 'engine', 'sys', 'seat', 'tw'] as const

/** Answers read from a page's query string. */
export function readAnswers(params: Record<string, unknown>): CarAnswers {
  const out: Record<string, string> = { year: '', make: '', model: '' }
  for (const k of ANSWER_KEYS) if (typeof params[k] === 'string' && params[k]) out[k] = params[k] as string
  return out as CarAnswers
}

function carHref(path: string, a: CarAnswers): string {
  return `${path}?${ANSWER_KEYS.filter((k) => a[k]).map((k) => `${k}=${encodeURIComponent(a[k] as string)}`).join('&')}`
}
export const vehicleHref = (a: CarAnswers) => carHref('/vehicle', a)
export const trimHref = (a: CarAnswers) => carHref('/vehicle/trim', a)

/** The answers that lead to one vehicle row. */
export function answersFor(v: Vehicle, sys?: string, seat?: string, tw?: string): CarAnswers {
  return {
    year: String(v.year), make: v.make, model: v.model,
    trim: displayTrim(v) ?? '', series: v.series ?? PLAIN_SERIES, body: v.body_style ?? '',
    doors: v.doors != null ? String(v.doors) : '', cab: v.cab_type_name ?? '', engine: engineKey(v), sys, seat, tw,
  }
}

/** The trim step's name in the breadcrumb: "LT, factory 6-speaker system". */
export function trimStepName(variant: string, audio: string): string {
  const s = [variant, audio].filter(Boolean).join(', ') || 'Your car'
  return s[0].toUpperCase() + s.slice(1)
}

/** The picker labels of the factory systems a car came with: 'Base: 6 speakers | Bose: Bose' -> Base, Bose. */
export function factorySystemLabels(v: Pick<Vehicle, 'branded_system_name'>): string[] {
  return distinct((v.branded_system_name ?? '').split('|').map((x) => x.split(':')[0].trim()))
}

// What each system is, in the customer's words (systems.id -> copy). A car's
// trim page lists systems, one card each; the speaker, bass and DSP choices are
// made on the system's own page (Brett, 2026-11-27: one system with choices).
export const SYSTEM_COPY: Record<number, { name: string; blurb: string }> = require("./system-copy.json")

/** A system's blurb for this car: where the subwoofers go depends on the body (2026-12-18). Trucks put
 * them in a box behind or under the seat; SUVs, hatchbacks, wagons and minivans in the cargo area. */
export function systemBlurb(id: number | null | undefined, category: string | null | undefined): string | null {
  const blurb = id != null ? SYSTEM_COPY[id]?.blurb : undefined
  if (!blurb) return null
  if (category === 'truck') return blurb.replace('subwoofers in the trunk', 'subwoofers in a box behind or under the seat')
  if (category === 'cargo') return blurb.replace('subwoofers in the trunk', 'subwoofers in the cargo area')
  return blurb
}

export type VehiclePick = {
  series?: string
  /** Body style — sedan/wagon/coupe. Carries different cargo dimensions. */
  body?: string
  cab?: string
  trim?: string
  /** An engine key from `engineKey` — a powertrain code or a written-out engine. */
  engine?: string
  /** @deprecated superseded by `engine`, which also covers the pre-1990 rows. */
  powertrain?: string
}

function distinct(values: (string | null | undefined)[]): string[] {
  return Array.from(new Set(values.filter((x): x is string => !!x)))
}

/** Rows still in play after the picks made so far. */
export function narrowVehicleRows(rows: Vehicle[], pick: VehiclePick): Vehicle[] {
  return rows.filter(
    (r) =>
      (!pick.series || r.series === pick.series) &&
      (!pick.body || r.body_style === pick.body) &&
      (!pick.cab || r.cab_type_name === pick.cab) &&
      (!pick.trim || displayTrim(r) === pick.trim) &&
      (!pick.engine || engineKey(r) === pick.engine) &&
      (!pick.powertrain || r.powertrain === pick.powertrain),
  )
}

/** Engines offered for the chosen series, cab and trim. More than one means the
 * picker needs an Engine step; one means it's taken as read. Covers both the
 * powertrain split (Maverick hybrid vs EcoBoost) and the pre-1990 rows, which
 * differ by the engine itself rather than by powertrain. */
export function engineOptions(rows: Vehicle[], pick: VehiclePick): string[] {
  return distinct(
    narrowVehicleRows(rows, { series: pick.series, body: pick.body, cab: pick.cab, trim: pick.trim })
      .map(engineKey),
  )
}

/** @deprecated use `engineOptions`, which also separates the pre-1990 rows. */
export function powertrainOptions(rows: Vehicle[], pick: VehiclePick): string[] {
  return distinct(
    narrowVehicleRows(rows, { series: pick.series, cab: pick.cab, trim: pick.trim }).map((r) => r.powertrain),
  )
}

/** Series offered under this model-year (empty when the model has none). */
export function seriesOptions(rows: Vehicle[]): string[] {
  return distinct(rows.map((r) => r.series))
}

/** Body styles offered for the chosen series. A car sold as a sedan and a wagon
 * has different cargo dimensions in each, so this has to be asked before the
 * enclosure can be judged — and for the pre-1990 rows body is the ONLY thing
 * separating them, since their engine variants were removed. Measured: body and
 * cab never both offer a choice in the same model-year, so the two steps cannot
 * compete — cars have bodies, trucks have cabs. */
export function bodyOptions(rows: Vehicle[], pick: VehiclePick): string[] {
  return distinct(narrowVehicleRows(rows, { series: pick.series }).map((r) => r.body_style))
}

/** Brand cab names offered for the chosen series (empty for cars). */
export function cabOptions(rows: Vehicle[], pick: VehiclePick): string[] {
  return distinct(narrowVehicleRows(rows, { series: pick.series, body: pick.body }).map((r) => r.cab_type_name))
}

/** Trims offered for the chosen series, body and cab. Rows whose `trim` is really
 * an engine spec contribute nothing here — they are separated at the Engine step. */
export function trimOptions(rows: Vehicle[], pick: VehiclePick): string[] {
  return distinct(
    narrowVehicleRows(rows, { series: pick.series, body: pick.body, cab: pick.cab }).map(displayTrim),
  )
}

// --------------------------------------------------------------- package list

export type PackageSummary = {
  id: string
  sku: string
  display_name?: string | null
  topology?: string | null
  bass_alignment?: string | null
  /** box air for the sub stage (sub_stages.sealed_box_min_ft3; ported stages keep their box here too) */
  box_ft3?: number | null
  // enclosure_bucket = the PLP Enclosure column value (customer picks between
  // every option that fits): 'sealed_prefab' | 'custom_sealed' | 'ported' | 'trunk_ib'.
  enclosure_bucket?: string | null
  price_total?: number | null
  price_installed?: number | null
  summary?: string | null
  ncsw_pick?: boolean | null
  vehicle_category: string | null
  tier?: string | null
  dsp_id?: string | null
  // the system this variant belongs to, and its three choices in plain names
  system?: number | null
  front_name?: string
  // the front speakers alone, and the front subs alone (front_name has both)
  front_set?: string
  front_sub_name?: string
  bass_name?: string
  dsp_name?: string
  // the parts worth a photo on a system card, in display order
  photos?: { role: string; slug: string; name: string }[]
}

export type PackageFilters = {
  ncswPicksOnly?: boolean
  topology?: string
  bassAlignment?: string
  maxPrice?: number
}

// NCSW does not offer packages that keep the factory speakers: every system
// replaces the drivers (Brett, 2026-11-24; research/packages/SYSTEM-DESIGN.md §7).

/** The cab size a truck's packages are balanced for. A sub plays louder in a
 * smaller cab, so each truck package row is written for one cab size
 * (`packages.cab_size`) and a truck takes the rows for its own. */
export function truckCabSize(v: Vehicle): 'regular' | 'extended' | 'crew' {
  if (v.cab_format === 'front-only') return 'regular'
  if (v.cab_format === 'front+jump') return 'extended'
  return 'crew'
}

/** The dash size class a vehicle's dash speaker location gives a wideband or a
 * three-way midrange, as the front-stage sets name them (2.0, 2.5, 3.0, 3.5+),
 * or null when there is no dash location big enough (tweeter-size positions,
 * 'present' with no size, or none). `vehicles.dash` is the largest driver the
 * position takes; an oval takes a round driver no wider than its short side. */
export function vehicleDashClass(v: Vehicle): '2.0' | '2.5' | '3.0' | '3.5+' | null {
  const raw = (v.dash ?? '').trim().toLowerCase()
  if (!raw) return null
  const sides = raw.split('x').map(Number)
  if (sides.some((n) => !Number.isFinite(n))) return null
  const size = Math.min(...sides)
  if (size >= 3.5) return '3.5+'
  if (size >= 3) return '3.0'
  if (size >= 2.5) return '2.5'
  if (size >= 2) return '2.0'
  return null
}

/** Front stages with a wideband or a three-way midrange say where that driver
 * goes in `fit_dash_class`: a dash size class, or 'custom' when it goes in
 * custom pillars or pods. Rows without such a driver
 * leave it empty. A vehicle takes the rows with nothing there, plus the rows for
 * its own dash size class - or, with no dash location, the 'custom' rows: the
 * three-way with its midrange in custom pillars or pods, and the wideband sets
 * whose driver is marked for pods (wideband_drivers.pods_ok). */
export function dashFitFilter(v: Vehicle): Record<string, unknown> {
  const dash = vehicleDashClass(v) ?? 'custom'
  return { _or: [{ fit_dash_class: { _null: true } }, { fit_dash_class: { _eq: dash } }] }
}

/** Which truck packages this truck takes. Every truck row stores what it
 * needs and is compared with the truck's own figures.
 * Box under the rear seat (`install_lane` under-seat), behind the seat
 * (behind-seat), or where an extended cab's jump seats or small rear seat
 * were (seat-removed), sealed or ported: the row's cab size, the net air (`fit_volume_cuft`, against the space less 1.5 in
 * each way), and two ways the box can be laid out, each a height, depth and
 * width (`fit_flange_in`, `fit_depth_in`, `fit_face_width_in` and the `_alt_`
 * three) - either one will do. Sealed: drivers firing forward or up. Ported:
 * the two layouts of drivers and port tubes that reach the most trucks. Behind
 * the seat there is one layout (firing forward into the seat back), stored twice.
 * The cut-the-body rows (infinite baffle on the wall with the motor in the cab
 * or out in the bed, infinite baffle in the floor, blow-through): `fit_depth_in`,
 * `fit_face_width_in`, `fit_flange_in`, and the cab size. The rules and their constants live in
 * A front stage with a dash driver (wideband, three-way) also carries the dash
 * size class it needs (`fit_dash_class`), compared with vehicleDashClass.
 * research/scripts/analysis/gen_truck_underseat_packages.py and
 * gen_truck_underseat_ported_packages.py, gen_truck_behindseat_packages.py,
 * gen_truck_behindseat_ported_packages.py, gen_truck_ib_packages.py,
 * research/scripts/vehicles/lanefit.py and fitrules.py. */
export function truckFitFilter(v: Vehicle): Record<string, unknown> {
  const topo = (v.substage_topologies ?? '').split(',').map((t) => t.trim())
  const boxes = ['sealed', 'ported'].filter((a) => topo.includes(a))
  const or: Record<string, unknown>[] = []
  const uw = v.substage_width_in
  const ud = v.substage_depth_in
  const uh = v.substage_height_in
  const boxLane =
    v.substage_lane === 'under-seat-lifted'
      ? 'under-seat'
      : v.substage_lane === 'behind-front-seat' || v.substage_lane === 'behind-rear-seat'
        ? 'behind-seat'
        : v.substage_lane === 'jump-seats-deleted' || v.substage_lane === 'rear-seat-deleted'
          ? 'seat-removed'
          : null
  if (boxLane && boxes.length && uw != null && ud != null && uh != null) {
    const pockets = v.substage_pockets || 1
    const net = (pockets * Math.max(uw / pockets - 1.5, 0) * Math.max(ud - 1.5, 0) * Math.max(uh - 1.5, 0)) / 1728
    or.push({
      _and: [
        { install_lane: { _eq: boxLane } },
        { cab_size: { _eq: truckCabSize(v) } },
        { bass_alignment: { _in: boxes } },
        { fit_volume_cuft: { _lte: Math.round(net * 100) / 100 } },
        {
          _or: [
            { _and: [{ fit_flange_in: { _lte: uh } }, { fit_depth_in: { _lte: ud } }, { fit_face_width_in: { _lte: uw } }] },
            { _and: [{ fit_flange_alt_in: { _lte: uh } }, { fit_depth_alt_in: { _lte: ud } }, { fit_face_width_alt_in: { _lte: uw } }] },
          ],
        },
      ],
    })
  }
  const W = v.truck_wall_width_in
  const H = v.truck_wall_height_in
  // the cut-the-body rows are balanced per cab size too
  const cab = { cab_size: { _eq: truckCabSize(v) } }
  if (W != null && H != null) {
    const onWall = [cab, { fit_face_width_in: { _lte: W } }, { fit_flange_in: { _lte: H } }]
    if (v.truck_ib_wall_depth_in != null) {
      or.push({ _and: [{ install_lane: { _eq: 'ib-wall' } }, { fit_depth_in: { _lte: v.truck_ib_wall_depth_in } }, ...onWall] })
    }
    if (v.substage_ib_bed_option) or.push({ _and: [{ install_lane: { _eq: 'ib-bed' } }, ...onWall] })
    if (v.substage_blowthrough_option) or.push({ _and: [{ install_lane: { _eq: 'blow-through' } }, ...onWall] })
  }
  if (v.truck_floor_ib_height_in != null) {
    or.push({ _and: [{ install_lane: { _eq: 'ib-floor' } }, cab, { fit_depth_in: { _lte: v.truck_floor_ib_height_in } }] })
  }
  // floor infinite baffle under the rear seat: the driver's frame has to sit on
  // the floor under the seat; its depth is assumed to be solvable
  if (v.truck_rear_floor_ib_option && uw != null && ud != null) {
    const pocket = uw / (v.substage_pockets || 1)
    or.push({
      _and: [{ install_lane: { _eq: 'ib-floor-rear' } }, cab, { fit_flange_in: { _lte: Math.min(ud, pocket) } }],
    })
  }
  // nothing fits: match no row rather than every row
  if (!or.length) return { install_lane: { _eq: 'none' } }
  return { _and: [{ _or: or }, dashFitFilter(v)] }
}

/** Which trunk / cargo packages this car takes. The space is the car's own
 * trunk or cargo dimensions less 1.5 in of panel; its two largest dimensions
 * are the face the drivers mount on. A package stores what it needs: the
 * volume (`fit_volume_cuft`, empty = no volume test) and the driver layout -
 * long side `fit_face_width_in`, short side `fit_flange_in`, with a 2 x 2
 * alternative for four drivers (`fit_face_width_alt_in`, `fit_flange_alt_in`).
 * Returns null when the car has no dimensions on file (no narrowing). */
export function carFitFilter(v: Vehicle): Record<string, unknown> | null {
  const raw = [v.boot_width_in, v.boot_height_in, v.boot_depth_in].map((d) => (d == null ? NaN : Number(d)))
  if (raw.some((d) => !(d > 1.5))) return null
  // Volume is the AIR INSIDE the box, so the 0.75 in panels come off each axis.
  // The face is the OUTSIDE of the baffle, which spans the full space - the
  // flanges sit on it, not inside the side walls. Taking the wall thickness off
  // the face too was double-counting and cost half an inch on every car
  // (Brett 2026-11-07: two 18s do fit a CR-V - its 39 in opening was being
  // compared as 37.5 against the 38.0 two 18 flanges need). The truck filter
  // below already separates these; this now matches it.
  const [short, mid, long] = [...raw].sort((a, b) => a - b)
  const cuft = ((short - 1.5) * (mid - 1.5) * (long - 1.5)) / 1728
  return {
    _and: [
      { _or: [{ fit_volume_cuft: { _null: true } }, { fit_volume_cuft: { _lte: cuft } }] },
      {
        _or: [
          { _and: [{ fit_face_width_in: { _lte: long } }, { fit_flange_in: { _lte: mid } }] },
          { _and: [{ fit_face_width_alt_in: { _lte: long } }, { fit_flange_alt_in: { _lte: mid } }] },
        ],
      },
    ],
  }
}

/** Packages that fit a vehicle. Fit key = vehicle_category, narrowed for cars
 * by `carFitFilter` and for trucks
 * by `truckFitFilter`. The cab_type
 * and min_segment refinements were dropped 2026-07-28 along with their columns,
 * which had never been populated — reinstate here if curation reintroduces them. */
export async function fetchPackagesForVehicle(
  vehicle: Vehicle,
  filters: PackageFilters = {},
): Promise<PackageSummary[]> {
  const cat = await loadVariantCatalog()
  // The two-way puts 6.5 in drivers in the doors; a car with no door location
  // for one does not get it (Brett, 2026-11-27).
  // The under-seat system is the one for those cars, and only for them.
  const sixFiveInDoors = (fs: string | null) => fs === 'two-way' || fs === 'two-way-front-sub' || fs === 'wideband-post' || fs === 'wideband-dash'
  const doorOk = (v: VariantRow) =>
    v.front_stage === 'under-seat' ? !!vehicle.no_door_woofer_location
      : !(vehicle.no_door_woofer_location && sixFiveInDoors(v.front_stage))
  // A dash wideband goes only into a factory dash opening it fits (Brett,
  // 2026-11-24/27); the post wideband goes into every car.
  const dashOk = (v: VariantRow) => {
    if (v.front_stage !== 'wideband-dash') return true
    const wb = variantParts(cat, v.id).find((p) => p.role === 'wideband')?.part_slug ?? ''
    const need = DASH_WIDEBAND_MIN_IN[wb]
    return need != null && dashOpeningIn(vehicle.dash) >= need
  }
  // A budget version puts the tweeters in a factory location, never on posts, so a
  // car needs one; the dash wideband's tweeter goes in its own dash spot (Brett, 2026-11-29).
  const tweeterOk = (v: VariantRow) =>
    v.tweeter_mount !== 'factory' || v.front_stage === 'wideband-dash' || hasFactoryTweeter(vehicle.factory_tweeter)
  const requested=vehicle.installation?.filters||[]
  const mountRequired=requested.some(x=>['factory-location','post-mount','custom-a-pillars','original','nocut'].includes(x))
  const mounts=mountRequired ? await Promise.all([fetchTweeterOptions(vehicle,null),fetchTweeterOptions(vehicle,'factory')]) : null
  const mountPrice=(v:VariantRow)=>{
    if(!mounts)return 0
    if(v.front_stage?.startsWith('wideband')){
      if(requested.some(x=>['factory-location','post-mount','custom-a-pillars'].includes(x)))return Infinity
      return v.front_stage==='wideband-dash'?0:Infinity
    }
    return Math.min(...mounts[v.tweeter_mount==='factory'?1:0].map(m=>m.price))
  }
  const summarize=(v:VariantRow)=>{
    const result=variantSummary(v,cat,vehicle)
    if(result.price_installed!=null)result.price_installed+=mountPrice(v)
    return result
  }
  // Layer 1: the packages built for this body type, less the ones this car's doors,
  // dash, tweeter locations or bass space cannot take.
  const builtFor = (v: VariantRow) => !!vehicle.body_type && (v.body_types ?? []).includes(vehicle.body_type)
  if (vehicle.vehicle_category === 'truck') {
    return cat.variants
      .filter(builtFor)
      .filter(doorOk)
      .filter(dashOk)
      .filter(v=>tweeterOk(v)&&Number.isFinite(mountPrice(v)))
      .filter((v) => installOptions(cat, v, vehicle).length > 0)
      .map(summarize)
      .filter((p) => !filters.topology || p.topology === filters.topology)
      .filter((p) => !filters.bassAlignment || p.bass_alignment === filters.bassAlignment)
      .filter((p) => !filters.maxPrice || ((p.price_installed ?? p.price_total) != null && Number(p.price_installed ?? p.price_total) <= filters.maxPrice))
      .sort((a, b) => Number(a.price_installed ?? a.price_total ?? 0) - Number(b.price_installed ?? b.price_total ?? 0))
  }
  // The smallest proper sealed box has to fit the trunk / cargo space
  // (same allowance as carFitFilter: 1.5 in of panel off each dimension).
  const space = cargoSpaceFt3(vehicle)
  return cat.variants
    .filter(doorOk)
    .filter(dashOk)
    .filter(builtFor)
    .filter(v=>tweeterOk(v)&&Number.isFinite(mountPrice(v)))
    .filter((v) => {
      const need = v.sealed_box_min_ft3 == null ? null : Number(v.sealed_box_min_ft3)
      const boxed = v.bass_installation === 'sealed' || v.bass_installation === 'ported'
      return space == null || need == null || !boxed || need <= space
    })
    // a package is listed only where the car has a place for its bass
    .filter((v) => installOptions(cat, v, vehicle).length > 0)
    .map(summarize)
    .filter((p) => !filters.topology || p.topology === filters.topology)
    .filter((p) => !filters.bassAlignment || p.bass_alignment === filters.bassAlignment)
    .filter((p) => !filters.maxPrice || ((p.price_installed ?? p.price_total) != null && Number(p.price_installed ?? p.price_total) <= filters.maxPrice))
    .sort((a, b) => Number(a.price_installed ?? a.price_total ?? 0) - Number(b.price_installed ?? b.price_total ?? 0))
}

// ------------------------------------------------------- systems and variants

/** Where a wideband system's wideband goes, said on its front-speaker choice. */
const MOUNT_NOTE: Record<string, string> = { 'wideband-post': ', on a post', 'wideband-dash': ', in the factory dash spot' }

/** Smallest factory dash opening (inches) each dash wideband fits (Brett,
 * 2026-11-24): the 3FE25 needs 3", the 3FE22's 106 mm flange 3.5", the Karma
 * Inspire 2 fits every dash spot from 2.5". */
const DASH_WIDEBAND_MIN_IN: Record<string, number> = {
  'faitalpro-3fe25-4': 3,
  'faitalpro-3fe22': 3.5,
  'karma-inspire-2': 2.5,
  // the budget wideband: 68 mm square (Brett, 2026-11-29)
  'prv-audio-2mr50-ndy': 2.75,
  'audiofrog-gs25': 2.5,
  'one-audio-wb3-e': 3.5,
  'scanspeak-10f-8414g10': 3.5,
  'hertz-mille-legend-ml-700-3': 3.5,
  'blam-mb-3': 3.5,
}

/** A car's factory dash opening in inches from `vehicles.dash` ('3.5', '4x6',
 * '2.75'); 0 where there is none or its size is not on record ('present'). */
function dashOpeningIn(dash: string | null | undefined): number {
  const m = /^(\d+(?:\.\d+)?)/.exec(String(dash ?? '').trim())
  return m ? Number(m[1]) : 0
}

type VariantRow = {
  catalog_keys?: string[]
  id: number
  system: number | null
  front_stage: string | null
  bass_installation: string | null
  sub_stage: string | null
  sealed_box_min_ft3: number | string | null
  dsp: string | null
  // an install_types slug whose price replaces the system's base install (the budget versions)
  base_install?: string | null
  // an install_types slug whose price replaces the trunk wall mount (trunk-ib) enclosure price (the budget versions)
  trunk_baffle_install?: string | null
  // 'factory': tweeters go only in a factory location, no posts (the budget install)
  tweeter_mount?: string | null
  // amp choices, the standard one first; amps used together are joined with ' + '
  // one amp for the front speakers and the subs: picked in place of both
  whole_car_amps?: string[] | null
  // complete matched sets, 'front amps / sub amp / front sub amp', read from the package's
  // shared ladder (amp_ladders); the customer picks a set
  amp_sets?: string[] | null
  // the shared amp ladder (amp_ladders) this package points to
  amp_ladder?: number | null
  body_types: string[] | null
  bass_places: string[] | null
}

export type VariantPart = {
  id: number
  variant: number
  role: string
  part_collection: string
  part_slug: string
  quantity: number
}

type PartRow = { slug: string; brand?: string | null; model?: string | null; name?: string | null; price?: number | string | null; price_for?: 'pair' | 'one' | string | null; driver_size?: number | string | null; mounting_depth_in?: number | string | null }

type InstallTypeRow = { id: string; slug: string; title: string | null; bass_installation: string | null; sort: number | null; price: number | string | null; takes_box_options: boolean | null }

/** A material or finish choice for a box Brett builds (box_options). */
export type BoxOption = { id: number; kind: 'material' | 'finish' | string; label: string; add_price: number | string; add_price_large?: number | string | null; sort: number | null }
/** One enclosure solution and its one price (its materials included). `fit` says how we
 * know it goes in a car: 'measured' (its place is measured in this car) or 'listed' (the
 * maker built it for particular vehicles, one enclosure_fits line each). */
type EnclosureRow = {
  slug: string; name: string | null; alignment: string | null; price: number | string | null; place: string | null; fit: string | null
  subwoofers: string[] | null; driver_size: string | null; driver_count: number | null; volume_ft3: number | string | null
  body_types: string[] | null; takes_box_options: boolean | null
  /** seat lift this box is built for (in); unset = the vehicle's stored lift (Brett, 2026-12-06: the lift belongs to the box) */
  seat_lift_in?: number | string | null
  /** deepest sub this box takes (in) when its subs fire forward and their depth runs back into the box; unset = depth
   * is checked against the box height (subs firing up or down) */
  max_depth_in?: number | string | null
}
type EnclosureFit = { enclosure: string; make: string; model: string; series: string | null; body_type: string; year_from: number; year_to: number }

/** A sealed or ported sub stage needing this much box or more gets the big built box (two 18s,
 * a ported 18 and the like): $20 more base and the box_options add_price_large add-ons
 * (Brett, 2026-11-27 sealed, 2026-11-28 ported; design/PRICES.md). */
export const LARGE_BOX_FT3 = 4
// the $20 is the box_options row of kind 'large-box-base' (moved out of the code 2026-12-06)
const largeBoxBaseExtra = (cat: VariantCatalog) => Number(cat.boxOptions.find((o) => o.kind === 'large-box-base')?.add_price ?? 0)

/** The add-on for a box material or finish, at the big-box rate when it applies. */
export function boxOptionPrice(o: BoxOption | undefined, large: boolean): number {
  if (!o) return 0
  return Number((large && o.add_price_large != null ? o.add_price_large : o.add_price) ?? 0)
}

type VariantCatalog = {
  variants: VariantRow[]
  parts: Map<number, VariantPart[]>
  rows: Map<string, PartRow>
  installPrice: Map<number, number>
  // install_types prices by slug (the budget base install points here)
  installTypePrice: Map<string, number>
  seatLift: number
  boxOptions: BoxOption[]
  enclosures: EnclosureRow[]
  fits: EnclosureFit[]
  monoAmps: Set<string>
  wholeCarDsps: Set<string>
}

const partKey = (collection: string, slug: string) => `${collection}/${slug}`

let variantCatalog: Promise<VariantCatalog> | null = null

/** One retry, then the error stands: a request that failed is never read as "none
 * exist", which would tell a customer a system is not offered in their car. */
const twice = <T,>(get: () => Promise<T>): Promise<T> => get().catch(() => get())

/** A package as it is stored: the front speakers, front subs, bass and amps, the body
 * types it is built for, the places its bass can go, and the DSPs it can use. */
type PackageRow = Omit<VariantRow, 'dsp'> & {
  dsps: string[] | null
  front_set: string | null
  midbass: string | null
  midrange: string | null
  tweeter: string | null
  wideband: string | null
  front_sub: string | null
  front_sub_quantity: number | null
  subwoofer: string | null
  subwoofer_quantity: number | null
  materials: string[] | null
}

/** The amps in one choice: 'a + b' used together, 'a + b / c' with c on the subs. */
const ampSlugs = (choice: string) => choice.split(/ [+/] /).filter((a) => a !== 'none')
/** Whether these sets name the front sub amp as well: 'front amps / sub amp / front sub
 * amp', 'none' where one of the other amps does that job. */
const setsCoverFrontSub = (sets: string[] | null | undefined) => (sets?.[0] ?? '').split(' / ').length === 3

/** A package's line items, read from its own columns. Amps come from either amp
 * collection, so `monoAmps` says which slugs are mono amps. The page shows the
 * standard (first) choice of each amp. */
function packageParts(p: PackageRow, monoAmps: Set<string>): Omit<VariantPart, 'variant'>[] {
  const out: Omit<VariantPart, 'variant'>[] = []
  const add = (role: string, part_collection: string, part_slug: string | null, quantity?: number | null) => {
    if (part_slug) out.push({ id: out.length + 1, role, part_collection, part_slug, quantity: quantity || 1 })
  }
  add('front_set', 'component_sets', p.front_set)
  add('midbass', 'midbass_drivers', p.midbass)
  add('midrange', 'midbass_drivers', p.midrange)
  add('tweeter', 'tweeters', p.tweeter)
  add('wideband', 'wideband_drivers', p.wideband)
  add('front_sub', 'subwoofers', p.front_sub, p.front_sub_quantity)
  add('subwoofer', 'subwoofers', p.subwoofer, p.subwoofer_quantity)
  for (const choices of p.amp_sets?.length ? [p.amp_sets] : []) {
    for (const slug of ampSlugs(choices?.[0] ?? '')) {
      if (monoAmps.has(slug)) add('mono_amp', 'mono_amps', slug)
      else add('multichannel_amp', 'multichannel_amps', slug)
    }
  }
  for (const slug of p.materials ?? []) add('material', 'materials', slug)
  return out
}

const NO_AMPS = { whole_car_amps: null, amp_sets: null }
/** A DSP with its own amps for every speaker, as its `onboard_amp` says. */
const runsWholeCar = (onboardAmp: string | null | undefined) => /^whole car/i.test(onboardAmp ?? '')
/** A DSP with its own amps for the front speakers only (`onboard_amp` starts "Front"): it takes the place of
 * the DSP and the front amps, and the package's sets that name it ('dsp / sub amp') give the sub amp. */
const runsFront = (onboardAmp: string | null | undefined) => /^front/i.test(onboardAmp ?? '')

/** A package with a DSP chosen is what the page shows: the DSP and its remote come from
 * the customer's answers, so they are not part of the package. The id carries both. */
function withDsps(packages: PackageRow[], monoAmps: Set<string>, remotes: Map<string, string | null>, wholeCarDsps: Set<string>, frontDsps: Set<string> = new Set()) {
  const variants: VariantRow[] = []
  const parts: VariantPart[] = []
  for (const { dsps, ...p } of packages) {
    // a DSP amp goes last, so adding one to a package does not renumber its other DSPs
    const isAmp = (d: string) => Number(wholeCarDsps.has(d) || frontDsps.has(d))
    const order = [...(dsps ?? [])].sort().sort((a, b) => isAmp(a) - isAmp(b))
    order.forEach((dsp, i) => {
      const id = 100000 + p.id * 100 + i
      // a DSP amp runs every speaker, so it takes the place of all the amps
      // a front DSP amp keeps only the sets written for it, as 'none / sub amp'; every other DSP drops those sets
      const mine = (a: string) => a.startsWith(dsp + ' / ')
      const own = wholeCarDsps.has(dsp) ? { ...p, ...NO_AMPS }
        : frontDsps.has(dsp) ? { ...p, ...NO_AMPS, amp_sets: (p.amp_sets ?? []).filter(mine).map((a) => ['none', ...a.split(' / ').slice(1)].join(' / ')) }
        : frontDsps.size && p.amp_sets?.some((a) => [...frontDsps].some((d) => a.startsWith(d + ' / '))) ? { ...p, amp_sets: (p.amp_sets ?? []).filter((a) => ![...frontDsps].some((d) => a.startsWith(d + ' / '))) }
        : p
      variants.push({ ...own, id, dsp })
      for (const r of packageParts({ dsps, ...own }, monoAmps)) parts.push({ ...r, variant: id })
      parts.push({ id: -1, variant: id, role: 'dsp', part_collection: 'dsp_processors', part_slug: dsp, quantity: 1 })
      const remote = remotes.get(dsp)
      if (remote) parts.push({ id: -2, variant: id, role: 'dsp_remote', part_collection: 'accessories', part_slug: remote, quantity: 1 })
    })
  }
  return { variants, parts }
}

type FrontStageRow = { id: number; kind: string | null; front_set: string | null; midbass: string | null; midrange: string | null; tweeter: string | null; wideband: string | null; tweeter_mount: string | null; base_install: string | null; trunk_baffle_install?: string | null; body_types: string[] | null }
type SubStageRow = { id: number; subwoofer: string | null; subwoofer_quantity: number | null; bass_installation: string | null; sealed_box_min_ft3: number | string | null; bass_places: string[] | null; materials: string[] | null; body_types: string[] | null }
type FrontSubStageRow = { id: number; front_sub: string | null; front_sub_quantity: number | null }
type SystemVersionRow = { id: number; system: number; front_stage: number; sub_stage: number; front_sub_stage: number | null; amp_ladder: number | null; dsp_set: number | null }

/** Every version the systems offer, as packages. Each part and design choice is stored once
 * (2026-12-06): a version only points to its front speaker set (front_stages), rear sub stage
 * (sub_stages), front subs (front_sub_stages), amp ladder and DSP list (dsp_sets). It is built
 * for the bodies its system, front set and sub stage all suit. The version id is the old
 * packages id, so links and skus stay the same. */
async function loadPackageRows(): Promise<PackageRow[]> {
  const [versions, fronts, subs, frontSubs, dspSets, systems] = await Promise.all([
    getItems<SystemVersionRow>('system_versions', { sort: ['id'], limit: -1 }),
    getItems<FrontStageRow>('front_stages', { limit: -1 }),
    getItems<SubStageRow>('sub_stages', { limit: -1 }),
    getItems<FrontSubStageRow>('front_sub_stages', { limit: -1 }),
    getItems<{ id: number; dsps: string[] | null }>('dsp_sets', { limit: -1 }),
    getItems<{ id: number; body_types: string[] | null; head_units: string[] | null }>('systems', { fields: ['id', 'body_types', 'head_units'], limit: -1 }),
  ])
  const byId = <T extends { id: number }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]))
  const F = byId(fronts), S = byId(subs), FS = byId(frontSubs), D = byId(dspSets), SY = byId(systems)
  const out: PackageRow[] = []
  for (const v of versions) {
    const f = F.get(v.front_stage), s = S.get(v.sub_stage), sys = SY.get(v.system)
    // a version whose pieces cannot all be read is left out rather than shown half-built
    if (!f || !s || !sys) continue
    const fs = v.front_sub_stage != null ? FS.get(v.front_sub_stage) ?? null : null
    if (v.front_sub_stage != null && !fs) continue
    const fBodies = new Set(f.body_types ?? []), sBodies = new Set(s.body_types ?? [])
    out.push({
      id: v.id,
      system: v.system,
      catalog_keys: [`systems/${v.system}`, `system_versions/${v.id}`, `front_stages/${v.front_stage}`, `sub_stages/${v.sub_stage}`, ...(v.front_sub_stage ? [`front_sub_stages/${v.front_sub_stage}`] : [])],
      // a two-way in a system with front subs is the two-way-front-sub front stage
      front_stage: f.kind === 'two-way' && fs ? 'two-way-front-sub' : f.kind,
      front_set: f.front_set, midbass: f.midbass, midrange: f.midrange, tweeter: f.tweeter, wideband: f.wideband,
      tweeter_mount: f.tweeter_mount, base_install: f.base_install, trunk_baffle_install: f.trunk_baffle_install ?? null,
      sub_stage: s.subwoofer ? `${s.subwoofer_quantity}x ${s.subwoofer}` : null,
      subwoofer: s.subwoofer, subwoofer_quantity: s.subwoofer_quantity, bass_installation: s.bass_installation,
      sealed_box_min_ft3: s.sealed_box_min_ft3, bass_places: s.bass_places, materials: s.materials,
      front_sub: fs?.front_sub ?? null, front_sub_quantity: fs?.front_sub_quantity ?? null,
      body_types: (sys.body_types ?? []).filter((b) => fBodies.has(b) && sBodies.has(b)),
      dsps: (v.dsp_set != null ? D.get(v.dsp_set)?.dsps : null) ?? null,
      amp_ladder: v.amp_ladder,
      whole_car_amps: null,
    })
  }
  return out
}

/** Every package, its parts, and the catalog row behind each part. Small
 * (tens of variants), so it is read once per page load and reused. */
function loadVariantCatalog(): Promise<VariantCatalog> {
  if (!variantCatalog) {
    variantCatalog = (async () => {
      const [rawPackageRows, ladders, monoAmps, dsps, systems, enclosures, fits, lifts] = await Promise.all([
        // every variant and part: a cap here silently drops systems once the catalog grows
        // every version a system offers, built from the shared sets it points to (2026-12-06)
        twice(() => loadPackageRows()),
        // amp ladders are stored once and shared; a package points to its ladder (2026-12-05)
        twice(() => getItems<{ id: number; steps: string[] | null }>('amp_ladders', { fields: ['id', 'steps'], limit: -1 })),
        twice(() => getItems<{ slug: string }>('mono_amps', { fields: ['slug'], limit: -1 })),
        twice(() => getItems<{ slug: string; remote: string | null; onboard_amp: string | null }>('dsp_processors', { fields: ['slug', 'remote', 'onboard_amp'], limit: 50 })),
        twice(() => getItems<{ id: number; install_price: number | string | null }>('systems', { limit: 100 })),
        twice(() => getItems<EnclosureRow>('enclosures', { limit: -1 })),
        twice(() => getItems<EnclosureFit>('enclosure_fits', { limit: -1 })),
        twice(() => getItems<InstallTypeRow>('install_types', { fields: ['id', 'slug', 'price'], limit: -1 })),
      ])
      // a package's amp choices are the steps of its shared ladder
      const ladderSteps = new Map(ladders.map((l) => [l.id, l.steps]))
      const packageRows = rawPackageRows.map((p) => ({ ...p, amp_sets: (p.amp_ladder != null ? ladderSteps.get(p.amp_ladder) : null) ?? null }))
      const mono = new Set(monoAmps.map((a) => a.slug))
      const wholeCarDsps = new Set(dsps.filter((d) => runsWholeCar(d.onboard_amp)).map((d) => d.slug))
      const frontDsps = new Set(dsps.filter((d) => runsFront(d.onboard_amp)).map((d) => d.slug))
      const { variants, parts } = withDsps(packageRows, mono, new Map(dsps.map((d) => [d.slug, d.remote])), wholeCarDsps, frontDsps)
      for (const d of frontDsps) wholeCarDsps.add(d)  // both kinds of DSP amp fit only some packages (fetchSystemChoices)
      const boxOptions = await twice(() => getItems<BoxOption>('box_options', { sort: ['kind', 'sort'], limit: 50 }))
      const seatLift = Number(lifts.find((l) => l.slug === 'truck-seat-lift')?.price ?? 0)
      const installTypePrice = new Map(lifts.filter((l) => l.price != null).map((l) => [l.slug, Number(l.price)]))
      const installPrice = new Map<number, number>()
      for (const s of systems) if (s.install_price != null) installPrice.set(s.id, Number(s.install_price))
      // A version must have a matched amplifier set, unless its DSP powers the entire car.
      const approvedVariants = variants.filter(v => !!v.dsp && (v.amp_sets?.some(set=>ampSlugs(set).length>0) || (wholeCarDsps.has(v.dsp)&&!frontDsps.has(v.dsp))))
      const byVariant = new Map<number, VariantPart[]>()
      const slugs = new Map<string, Set<string>>()
      for (const p of parts) {
        const list = byVariant.get(p.variant) ?? []
        list.push(p)
        byVariant.set(p.variant, list)
        const s = slugs.get(p.part_collection) ?? new Set<string>()
        s.add(p.part_slug)
        slugs.set(p.part_collection, s)
      }
      // every amp a package can be built with, not only the standard one
      for (const v of variants) {
        for (const key of ['whole_car_amps', 'amp_sets'] as const) {
          for (const slug of (v[key] ?? []).flatMap(ampSlugs)) {
            const collection = mono.has(slug) ? 'mono_amps' : 'multichannel_amps'
            slugs.set(collection, (slugs.get(collection) ?? new Set<string>()).add(slug))
          }
        }
      }
      const rows = new Map<string, PartRow>()
      await Promise.all(
        Array.from(slugs.entries()).map(async ([collection, set]) => {
          const found = await twice(() => getItems<PartRow>(collection, { filter: { slug: { _in: Array.from(set) } }, limit: 500 }))
          for (const r of found) rows.set(partKey(collection, r.slug), r)
        }),
      )
      // Front speakers: price_for says whether the price buys a pair or one speaker (2026-12-09). Each
      // version plays a left + right pair, so a speaker priced for one is counted twice.
      for (const list of byVariant.values()) {
        for (const p of list) {
          if (FRONT_SPEAKER_TABLES.has(p.part_collection) && rows.get(partKey(p.part_collection, p.part_slug))?.price_for === 'one') p.quantity = (p.quantity || 1) * 2
        }
      }
      return { variants: approvedVariants, parts: byVariant, rows, installPrice, installTypePrice, seatLift, boxOptions, enclosures, fits, monoAmps: mono, wholeCarDsps }
    })()
    variantCatalog.catch(() => { variantCatalog = null })
  }
  return variantCatalog
}

const FRONT_SPEAKER_TABLES = new Set(['midbass_drivers', 'tweeters', 'wideband_drivers'])
const ROLE_ORDER = ['front_set', 'midbass', 'midrange', 'tweeter', 'wideband', 'front_sub', 'subwoofer', 'multichannel_amp', 'mono_amp', 'dsp', 'dsp_remote']
const roleRank = (role: string) => { const i = ROLE_ORDER.indexOf(role); return i < 0 ? ROLE_ORDER.length : i }

// ------------------------------------------------------------- amp choices

export type AmpJob = 'door' | 'front_sub' | 'sub'
const AMP_JOBS = [
  { job: 'door', label: 'Front amplifier' },
  { job: 'front_sub', label: 'Front sub amplifier' },
  { job: 'sub', label: 'Sub amplifier' },
] as const satisfies readonly { job: AmpJob; label: string }[]

/** One amp a job can use. `slug` is the choice as the package stores it; `price` is
 * all of its amps together. */
export type AmpOption = { slug: string; label: string; price: number; parts: VariantPart[]; wholeCar?: boolean; subAmp?: string; frontSubAmp?: string }

/** The choice to use where `wanted` was picked on another system: the same one, else the
 * one with the same front amps, else the standard one. */
export function matchAmp<T extends string>(offered: T[], wanted: string): T | undefined {
  const front = wanted.split(' / ')[0]
  return offered.find((o) => o === wanted) ?? (wanted ? offered.find((o) => o.split(' / ')[0] === front) : undefined) ?? offered[0]
}
export type AmpChoice = { job: AmpJob; label: string; options: AmpOption[] }

/** The amps a package can be built with, by job, the standard one first. An amp with no
 * price on file is not offered; a job whose standard amp has none offers nothing. */
function ampChoices(cat: VariantCatalog, v: VariantRow): AmpChoice[] {
  const sets = v.amp_sets?.length ? v.amp_sets : null
  return AMP_JOBS.flatMap(({ job, label: jobLabel }): AmpChoice[] => {
    if (sets && job === 'sub') return []
    if (job === 'front_sub' && setsCoverFrontSub(sets)) return []
    const label = sets && job === 'door' ? 'Amplifiers' : jobLabel
    const whole = job === 'door' && !sets ? v.whole_car_amps ?? [] : []
    const options = [...(sets && job === 'door' ? sets : []), ...whole].map((slug): AmpOption | null => {
      const counts = new Map<string, number>()
      for (const a of ampSlugs(slug)) counts.set(a, (counts.get(a) ?? 0) + 1)
      const [, subAmp, frontSubAmp] = slug.split(' / ')
      const parts = Array.from(counts, ([a, quantity], i): VariantPart => ({
        id: i + 1, variant: v.id, quantity, part_slug: a,
        role: cat.monoAmps.has(a) ? 'mono_amp' : 'multichannel_amp',
        part_collection: cat.monoAmps.has(a) ? 'mono_amps' : 'multichannel_amps',
      }))
      let price = 0
      for (const x of parts) {
        const unit = cat.rows.get(partKey(x.part_collection, x.part_slug))?.price
        if (unit == null) return null
        price += Number(unit) * x.quantity
      }
      return { slug, parts, subAmp, frontSubAmp, wholeCar: whole.includes(slug), price: Math.round(price * 100) / 100, label: parts.map((x) => `${x.quantity > 1 ? `${x.quantity} × ` : ''}${partName(cat, x)}`).join(' + ') + (whole.includes(slug) ? ', runs the subs too' : '') }
    })
    if (!options[0]) return []
    return [{ job, label, options: options.filter((o): o is AmpOption => o != null) }]
  })
}

/** What each amp choice adds to the standard amp's price, by job and choice. */
type AmpExtras = Partial<Record<AmpJob, Record<string, number>>>
function ampExtras(cat: VariantCatalog, v: VariantRow): AmpExtras {
  const out: AmpExtras = {}
  const choices = ampChoices(cat, v)
  // an amp that runs the subs too takes the place of the standard sub amp
  const sub = choices.find((c) => c.job === 'sub')?.options[0].price ?? 0
  for (const c of choices) out[c.job] = Object.fromEntries(c.options.map((o) => [o.slug, o.price - c.options[0].price - (o.wholeCar ? sub : 0)]))
  return out
}

function partName(cat: VariantCatalog, p: VariantPart): string {
  const r = cat.rows.get(partKey(p.part_collection, p.part_slug))
  if (!r) return p.part_slug
  const name = [r.brand, r.model].filter(Boolean).join(' ') || r.name || p.part_slug
  // the same model comes in several sizes, so a sub is named with its own
  return p.part_collection === 'subwoofers' && r.driver_size != null ? `${name} ${Number(r.driver_size)}"` : name
}

function variantParts(cat: VariantCatalog, id: number): VariantPart[] {
  return [...(cat.parts.get(id) ?? [])].sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.id - b.id)
}

/** Parts added up. Null when any part has no price on file, so a partial sum
 * is never shown as the price. */
function variantPartsTotal(cat: VariantCatalog, id: number): number | null {
  let total = 0
  for (const p of cat.parts.get(id) ?? []) {
    const price = cat.rows.get(partKey(p.part_collection, p.part_slug))?.price
    if (price == null) return null
    total += Number(price) * (p.quantity || 1)
  }
  return Math.round(total * 100) / 100
}

const BASS_ALIGNMENT: Record<string, string> = { 'infinite-baffle': 'true_ib' }

/** One way the sub stage can be installed in a given car, with its flat price. */
/** One installation a car can take, at its base price (MDF and the cheapest
 * finish where the customer picks a material and finish). */
export type InstallOption = { place?: string; slug: string; title: string; price: number; takesBoxOptions: boolean; services?: string[]; largeBox?: boolean }

type SeatFacts = Pick<Vehicle, 'vehicle_category' | 'body_style' | 'rear_seat_fold' | 'rear_seat_ski_pass'> &
  Partial<Pick<Vehicle, 'installation' | 'substage_lane' | 'substage_width_in' | 'substage_depth_in' | 'substage_height_in' | 'rear_seat_lift_in' | 'substage_pockets' |
    'substage_blowthrough_option' | 'substage_ib_bed_option' | 'truck_wall_width_in' | 'truck_wall_height_in' |
    'truck_ib_wall_depth_in' | 'truck_floor_ib_height_in' |
    'make' | 'model' | 'series' | 'year' | 'body_type' | 'boot_width_in' | 'boot_height_in' | 'boot_depth_in'>>

/** Do `count` drivers of `size` in fit side by side on a steel plate on the
 * cab's back wall? Motor in the cab also needs the wall depth (room between the
 * wall and the seat) to clear the driver's mounting depth; motor in the bed
 * needs only the wall. */
function truckWallFits(v: SeatFacts, size: number, count: number, depthIn: number | null, motorInCab: boolean): boolean {
  const w = Number(v.truck_wall_width_in) - 2
  const h = Number(v.truck_wall_height_in) - 1
  const frame = size + 0.8
  if (!(w > 0 && h > 0) || frame > h || Math.floor(w / frame) < count) return false
  if (!motorInCab) return true
  const room = Number(v.truck_ib_wall_depth_in)
  return room > 0 && (depthIn == null || depthIn <= room)
}

/** Floor IB: one driver under each front seat, motor in the cab, so at most two
 * drivers of up to 15 in whose mounting depth clears the height under the seat. */
function truckFloorFits(v: SeatFacts, size: number, count: number, depthIn: number | null): boolean {
  const room = Number(v.truck_floor_ib_height_in)
  return room > 0 && count <= 2 && size <= 15 && (depthIn == null || depthIn <= room)
}

/** Does a sealed box with `count` drivers of `size` in (mounting depth `depthIn`,
 * smallest proper box `minFt3` in all) fit the space under a truck's lifted rear
 * seat? Panels are 3/4 in, so 1.5 in comes off each dimension of each pocket; the
 * drivers sit side by side on the top or bottom panel (frame = size + 0.8 in). */
function underseatFits(v: SeatFacts, size: number, count: number, depthIn: number | null, minFt3: number | null): boolean {
  const pockets = Math.max(1, Number(v.substage_pockets) || 1)
  const w = Number(v.substage_width_in) / pockets - 1.5
  const d = Number(v.substage_depth_in) - 1.5
  const h = Number(v.substage_height_in) - 1.5
  if (!(w > 0 && d > 0 && h > 0)) return false
  const frame = size + 0.8
  if (frame > d || Math.floor(w / frame) * pockets < count) return false
  if (depthIn != null && depthIn > h - 0.4) return false
  return minFt3 == null || minFt3 <= (pockets * w * d * h) / 1728
}

/** Under a truck's rear seat, through the floor, motors up in the cab: the frames sit
 * side by side within the seat's depth and each motor clears the seat by 3/4 in. */
function rearFloorFits(v: SeatFacts, size: number, count: number, depthIn: number | null, unlifted: boolean): boolean {
  const pockets = Math.max(1, Number(v.substage_pockets) || 1)
  const frame = size + 0.8
  const h = Number(v.substage_height_in) - (unlifted ? Number(v.rear_seat_lift_in ?? 0) : 0)
  return frame <= Number(v.substage_depth_in) && Math.floor(Number(v.substage_width_in) / pockets / frame) * pockets >= count &&
    depthIn != null && depthIn <= h - 0.75
}

/** A box behind the seat (subs facing the seatback, 1 in kept in front of them), or
 * where the rear or jump seats come out. The ported box's 4 in port stands beside the
 * subs and comes out the top: 8.75 in of space for its flares, 7 in beside the subs. */
function behindSeatFits(v: SeatFacts, size: number, count: number, depthIn: number | null, minFt3: number | null, ported: boolean): boolean {
  const out = v.substage_lane === 'jump-seats-deleted' || v.substage_lane === 'rear-seat-deleted'
  const w = Number(v.substage_width_in) - 1.5
  const d = Number(v.substage_depth_in)
  const h = Number(v.substage_height_in) - 1.5
  const frame = size + 0.8
  if (!(w > 0 && h > 0) || depthIn == null) return false
  if (out) {
    const di = d - 1.5
    if (frame > Math.max(di, h) || count * frame > w || depthIn > (di >= frame ? h : di) - 0.4) return false
    const gross = (w * di * h) / 1728
    return ported ? gross >= 3.5 : minFt3 == null || gross >= minFt3
  }
  if (depthIn > d - 2 || frame > h || count * frame + (ported ? 7 : 0) > w) return false
  const gross = (w * (d - 2.5) * h) / 1728
  // ported: 4 ft3 inside is the least that plays the bass-heavy tune inside the port's air speed
  return ported ? d >= 8.75 && gross >= 4 : minFt3 == null || gross >= minFt3
}

/** Does this car have the place at all? Facts about the car only; whether a given sub
 * fits there is measured in installOptions. */
function carHasPlace(place: string, v: SeatFacts): boolean {
  const cargo = v.vehicle_category === 'cargo'
  const trunk = v.vehicle_category === 'trunk' && v.body_style !== 'Convertible'
  const lane = v.substage_lane
  switch (place) {
    case 'prefab-sealed': case 'fabricated-sealed': case 'prefab-ported': case 'fabricated-ported':
      return v.vehicle_category !== 'truck'
    case 'integrated': case 'stealth': case 'fabricated-ib': case 'quarter-panel-ib': case 'true-ib-manifold':
      return cargo
    case 'trunk-ib': case 'baffle-sealed': return trunk && v.rear_seat_fold === 'folds'
    case 'sealed-pass-through': return trunk && v.rear_seat_fold === 'fixed' && v.rear_seat_ski_pass === true
    case 'sealed-rear-deck': return trunk && v.rear_seat_fold === 'fixed' && v.rear_seat_ski_pass === false
    case 'underseat': case 'underseat-ported': case 'truck-rear-floor-ib': return lane === 'under-seat-lifted'
    case 'behind-seat': case 'behind-seat-ported':
      return lane === 'behind-front-seat' || lane === 'behind-rear-seat' || lane === 'jump-seats-deleted' || lane === 'rear-seat-deleted'
    case 'truck-floor-ib': return v.truck_floor_ib_height_in != null
    case 'truck-wall-ib-cab': return v.truck_ib_wall_depth_in != null
    case 'truck-wall-ib-bed': return !!v.substage_ib_bed_option
    default: return false
  }
}

/** The places this package's bass can go in this car. Two of a package's places are a
 * back wall with a condition: one an 18 in sub does not fit, and one in a truck whose cab
 * has no room for this sub's sealed box. With no car chosen, every place but a truck's. */
function bassPlaces(cat: VariantCatalog, v: VariantRow, vehicle: SeatFacts | null, size: number, count: number, depthIn: number | null): string[] {
  const listed = v.bass_places ?? []
  if (!vehicle) return listed.filter((p) => !p.startsWith('truck-') && !p.startsWith('underseat') && !p.startsWith('behind-seat') && !p.endsWith('-no-ported'))
  const wall = ['truck-wall-ib-cab', 'truck-wall-ib-bed']
  return listed.flatMap((p) => {
    if (p === 'truck-wall-ib-no-18') return truckWallFits(vehicle, 18, 1, null, false) ? [] : wall
    if (p === 'truck-wall-ib-no-cab-box') {
      const boxFits = carHasPlace('underseat', vehicle) ? underseatFits(vehicle, size, count, depthIn, GRS_12_MIN_FT3)
        : carHasPlace('behind-seat', vehicle) && behindSeatFits(vehicle, size, count, depthIn, GRS_12_MIN_FT3, false)
      return boxFits ? [] : wall
    }
    // a sealed box in the open cargo space, sold only where the same sub's ported box does not fit (Brett, 2026-11-30)
    if (p.endsWith('-no-ported')) return portedBoxFits(cat, v, vehicle) ? [] : [p.slice(0, -'-no-ported'.length)]
    return [p]
  }).filter((p) => carHasPlace(p, vehicle))
}

/** Does the ported version of this sealed package (same system, front stage and subs) fit
 * the car's cargo space? Unknown space counts as fitting, as the package list does. */
function portedBoxFits(cat: VariantCatalog, v: VariantRow, vehicle: SeatFacts): boolean {
  const space = cargoSpaceFt3(vehicle)
  return cat.variants.some((o) => o.bass_installation === 'ported' && o.system === v.system && o.front_stage === v.front_stage &&
    o.sub_stage === v.sub_stage && (!vehicle.body_type || (o.body_types ?? []).includes(vehicle.body_type)) &&
    (space == null || o.sealed_box_min_ft3 == null || Number(o.sealed_box_min_ft3) <= space))
}

/** The cargo space in cubic feet, 1.5 in of panel off each dimension; null when not on record. */
function cargoSpaceFt3(v: SeatFacts): number | null {
  const dims = [v.boot_width_in, v.boot_height_in, v.boot_depth_in].map((d) => (d == null ? NaN : Number(d)))
  return dims.every((d) => d > 1.5) ? ((dims[0] - 1.5) * (dims[1] - 1.5) * (dims[2] - 1.5)) / 1728 : null
}

/** Smallest proper sealed box for one GRS SW-4HE 12. */
const GRS_12_MIN_FT3 = 0.64

/** Does this enclosure take this sub stage? A ready-made box has to be the right size
 * and hold at least the stage's smallest proper box; one built for particular subs takes
 * only those. A solution that names neither takes any stage of its alignment. */
function enclosureTakes(e: EnclosureRow, alignment: string, sub: string, size: number, count: number, needFt3: number | null): boolean {
  return e.alignment === alignment && e.price != null &&
    (!e.subwoofers?.length || e.subwoofers.includes(sub)) &&
    (e.driver_size == null || Number(e.driver_size) === size) && (e.driver_count == null || e.driver_count === count) &&
    (needFt3 == null || e.volume_ft3 == null || Number(e.volume_ft3) >= needFt3)
}

const fitsVehicle = (f: EnclosureFit, v: SeatFacts) =>
  f.make === v.make && f.model === v.model && (f.series == null || f.series === v.series) && f.body_type === v.body_type &&
  v.year != null && v.year >= f.year_from && v.year <= f.year_to

/** Body types whose trunk does not take two 18s side by side. */
const NO_PAIR_OF_18S = ['coupe', 'two-seat coupe', 'two-seat hatchback', 'small hatchback', 'convertible', 'two-seat convertible']
/** Full-size coupes that do take them. */
const PAIR_OF_18S_COUPES = ['Dodge Challenger', 'Dodge Charger']

/** Does the car take this many subs of this size side by side? Decided by body type
 * for two 18s, not by trunk width: no reliable trunk widths exist (Brett, 2026-12-13).
 * Trucks have their own checks. */
function pairOf18sFits(v: SeatFacts, size: number, count: number): boolean {
  if (size < 18 || count < 2 || v.vehicle_category === 'truck' || !v.body_type) return true
  if (v.body_type === 'coupe' && PAIR_OF_18S_COUPES.includes(`${v.make} ${v.model}`)) return true
  return !NO_PAIR_OF_18S.includes(v.body_type)
}

export function installMatches(vehicle:SeatFacts|null, system:number|null, alignment:string, option:InstallOption){
  const policy=vehicle?.installation
  if(!policy?.filters.length)return true
  const {profiles,filters:f}=policy
  const front=profiles['systems/'+system]?.front
  const row=profiles['enclosures/'+option.slug]
  if((f.includes('noib')||f.includes('sealed')||f.includes('ported')) && (alignment==='infinite-baffle'||!front||front==='floor'))return false
  if(f.includes('sealed') && alignment!=='sealed')return false
  if(f.includes('ported') && (alignment!=='ported'||front==='sealed'))return false
  if(f.includes('clear')&&row?.cargo!=='clear')return false
  if(f.includes('shared')&&!['clear','shared'].includes(row?.cargo||''))return false
  if(f.some(k=>['standard','integrated','show'].includes(k)&&row?.finish!==k))return false
  if(f.includes('seats')&&(vehicle?.substage_lane?.endsWith('-deleted')||option.services?.includes('truck-seat-lift')))return false
  if(f.includes('original')||f.includes('nocut')){
    if(!front||front==='floor'||!['factory','replacement','trim','none'].includes(row?.change||''))return false
    if(f.includes('original')&&!['factory','none'].includes(row?.change||''))return false
  }
  return true
}
export function tweeterMatches(v:Pick<Vehicle,'installation'>|null,slug:string){
 const policy=v?.installation
 if(!policy)return true
 const {filters:f,profiles}=policy
 const wanted=f.find(x=>['factory-location','post-mount','custom-a-pillars'].includes(x))
 if(wanted&&slug!==wanted)return false
 const change=profiles['install_types/'+slug]?.change
 if(f.includes('original'))return change==='factory'||change==='none'
 if(f.includes('nocut'))return ['none','factory','trim','replacement'].includes(change||'')
 return true
}
function installOptions(cat: VariantCatalog, v: VariantRow, vehicle: SeatFacts | null): InstallOption[] {
  const sub = (cat.parts.get(v.id) ?? []).find((p) => p.role === 'subwoofer')
  if (!sub) return []
  const subRow = cat.rows.get(partKey(sub.part_collection, sub.part_slug))
  const size = subRow?.driver_size
  if (size == null) return []
  const count = sub.quantity || 1
  // smallest proper sealed box for the whole sub stage (null for infinite baffle)
  const alignment = v.bass_installation ?? 'sealed'
  const needFt3 = v.sealed_box_min_ft3 == null ? null : Number(v.sealed_box_min_ft3)
  const boxed = (v.bass_installation ?? 'sealed') === 'sealed' || v.bass_installation === 'ported'
  const largeBox = boxed && needFt3 != null && needFt3 >= LARGE_BOX_FT3
  const out: InstallOption[] = []
  const depthIn = subRow?.mounting_depth_in == null ? null : Number(subRow.mounting_depth_in)
  for (const slug of bassPlaces(cat, v, vehicle, Number(size), count, depthIn)) {
    if (vehicle && !pairOf18sFits(vehicle, Number(size), count)) continue
    let lift = 0
    // under the seat the lift belongs to the box (Brett, 2026-12-06), so fit and lift are checked per box below
    const underseat = (slug === 'underseat' || slug === 'underseat-ported') && !!vehicle
    const usDepth = subRow?.mounting_depth_in == null ? null : Number(subRow.mounting_depth_in)
    const usMin = v.sealed_box_min_ft3 == null ? null : Number(v.sealed_box_min_ft3)
    const unliftedH = vehicle ? Number(vehicle.substage_height_in) - Number(vehicle.rear_seat_lift_in ?? 0) : 0
    if ((slug === 'behind-seat' || slug === 'behind-seat-ported') && vehicle) {
      const depth = subRow?.mounting_depth_in == null ? null : Number(subRow.mounting_depth_in)
      if (!behindSeatFits(vehicle, Number(size), count, depth, needFt3, slug === 'behind-seat-ported')) continue
    }
    if (slug === 'truck-rear-floor-ib' && vehicle) {
      const depth = subRow?.mounting_depth_in == null ? null : Number(subRow.mounting_depth_in)
      if (!rearFloorFits(vehicle, Number(size), count, depth, false)) continue
      if (!rearFloorFits(vehicle, Number(size), count, depth, true)) lift = cat.seatLift
    }
    if (vehicle && (slug === 'truck-wall-ib-cab' || slug === 'truck-wall-ib-bed' || slug === 'truck-floor-ib')) {
      const depth = subRow?.mounting_depth_in == null ? null : Number(subRow.mounting_depth_in)
      const ok = slug === 'truck-floor-ib'
        ? truckFloorFits(vehicle, Number(size), count, depth)
        : truckWallFits(vehicle, Number(size), count, depth, slug === 'truck-wall-ib-cab')
      if (!ok) continue
    }
    // the manifold always carries two drivers
    if (slug === 'true-ib-manifold' && count !== 2) continue
    const seatOut = vehicle?.substage_lane === 'jump-seats-deleted' || vehicle?.substage_lane === 'rear-seat-deleted'
    for (const e of cat.enclosures) {
      if (e.fit !== 'measured' || e.place !== slug || !enclosureTakes(e, alignment, sub.part_slug, Number(size), count, needFt3)) continue
      if (vehicle?.body_type && !(e.body_types ?? []).includes(vehicle.body_type)) continue
      // a ready-made box takes only a sub no deeper than it holds (under the seat this is checked below)
      if (!underseat && e.max_depth_in != null && depthIn != null && depthIn > Number(e.max_depth_in)) continue
      let boxLift = lift
      if (underseat && vehicle) {
        // the box's own lift if it has one, else the vehicle's; a box that fits without lifting the seat needs no lift (Brett, 2026-11-29)
        const liftIn = e.seat_lift_in == null ? Number(vehicle.rear_seat_lift_in ?? 0) : Number(e.seat_lift_in)
        const forward = e.max_depth_in != null
        if (forward && usDepth != null && usDepth > Number(e.max_depth_in)) continue
        const depthCheck = forward ? null : usDepth
        if (!underseatFits({ ...vehicle, substage_height_in: unliftedH + liftIn }, Number(size), count, depthCheck, usMin)) continue
        // a box built for a lift is sold with it; otherwise the lift is added only when the box does not fit without it
        boxLift = e.seat_lift_in != null ? (liftIn > 0 ? cat.seatLift : 0)
          : underseatFits({ ...vehicle, substage_height_in: unliftedH }, Number(size), count, depthCheck, usMin) ? 0 : cat.seatLift
      }
      const name = !seatOut ? e.name : slug === 'behind-seat' ? 'Box where the seat comes out' : slug === 'behind-seat-ported' ? 'Ported box where the seat comes out' : e.name
      const takesBoxOptions = !!e.takes_box_options
      const large = takesBoxOptions && largeBox
      // the budget versions' own trunk wall mount price (install_types, Brett 2026-12-09)
      const budgetBaffle = slug === 'trunk-ib' && v.trunk_baffle_install ? cat.installTypePrice.get(v.trunk_baffle_install) : undefined
      const enclosurePrice = budgetBaffle ?? Number(e.price)
      out.push({ slug:e.slug, place:slug, services: [...(boxLift ? ['truck-seat-lift'] : []), ...(budgetBaffle != null && v.trunk_baffle_install ? [v.trunk_baffle_install] : [])], title: `${name ?? slug}${boxLift ? ', seat lifted' : ''}`, price: enclosurePrice + boxLift + (large ? largeBoxBaseExtra(cat) : 0), takesBoxOptions, largeBox: large })
    }
  }
  // the boxes a maker built for this very vehicle
  if (vehicle) for (const e of cat.enclosures) {
    if (e.fit !== 'listed' || !enclosureTakes(e, alignment, sub.part_slug, Number(size), count, needFt3)) continue
    if (cat.fits.some((f) => f.enclosure === e.slug && fitsVehicle(f, vehicle)))
      out.push({ slug: e.slug, title: e.name ?? e.slug, price: Number(e.price), takesBoxOptions: false })
  }
  return out.filter(o=>installMatches(vehicle,v.system,alignment,o))
}

/** The base install price: the install_types row the variant points to (the budget versions), else its system's. */
function baseInstall(cat: VariantCatalog, v: VariantRow): number | undefined {
  if (v.base_install) return cat.installTypePrice.get(v.base_install)
  return v.system == null ? undefined : cat.installPrice.get(v.system)
}

/** Parts + the system's flat base install + the cheapest sub stage installation
 * the car can take. Null when any of the three is missing. */
function variantInstalled(cat: VariantCatalog, v: VariantRow, vehicle: SeatFacts | null): number | null {
  const parts = variantPartsTotal(cat, v.id)
  const base = baseInstall(cat, v)
  const options = installOptions(cat, v, vehicle)
  if (parts == null || base == null || !options.length) return null
  return Math.round((parts + base + Math.min(...options.map((o) => o.price))) * 100) / 100
}

function variantSummary(v: VariantRow, cat: VariantCatalog, vehicle: SeatFacts | null): PackageSummary {
  const parts = variantParts(cat, v.id)
  const named = (role: string) => parts.filter((p) => p.role === role).map((p) => partName(cat, p))
  const sub = parts.find((p) => p.role === 'subwoofer')
  const fsub = parts.find((p) => p.role === 'front_sub')
  const front = [...named('front_set'), ...named('midbass'), ...named('midrange'), ...named('wideband'), ...named('tweeter'),
    ...(fsub ? [`${fsub.quantity > 1 ? `${fsub.quantity} × ` : ''}${partName(cat, fsub)} front sub${fsub.quantity > 1 ? 's' : ''}`] : [])].join(' + ')
  const subs = sub ? `${sub.quantity > 1 ? `${sub.quantity} × ` : ''}${partName(cat, sub)}` : ''
  const dsp = named('dsp')[0] ?? ''
  const bass = v.bass_installation ?? null
  return {
    id: String(v.id),
    sku: String(v.id),
    display_name: [front, subs, dsp].filter(Boolean).join(' · ') || `System ${v.id}`,
    topology: v.front_stage,
    bass_alignment: bass ? BASS_ALIGNMENT[bass] ?? bass : null,
    box_ft3: v.sealed_box_min_ft3 == null ? null : Number(v.sealed_box_min_ft3),
    price_total: variantPartsTotal(cat, v.id),
    price_installed: variantInstalled(cat, v, vehicle),
    summary: null,
    ncsw_pick: null,
    vehicle_category: vehicle?.vehicle_category ?? null,
    tier: null,
    dsp_id: v.dsp,
    system: v.system,
    front_name: front,
    front_set: [...named('front_set'), ...named('midbass'), ...named('midrange'), ...named('wideband'), ...named('tweeter')].join(' + '),
    front_sub_name: fsub ? `${fsub.quantity > 1 ? `${fsub.quantity} × ` : ''}${partName(cat, fsub)}` : '',
    bass_name: subs,
    dsp_name: dsp,
    photos: ['front_set', 'midbass', 'wideband', 'tweeter', 'front_sub', 'subwoofer']
      .flatMap((r) => parts.filter((p) => p.role === r))
      .map((p) => ({ role: p.role, slug: p.part_slug, name: partName(cat, p) })),
  }
}

// ------------------------------------------------------------- package detail

export type PackageBreakdownLine = {
  collection: string
  slug: string
  name?: string
  qty: number
  unit: number
}

export type PackageBreakdown = {
  components: PackageBreakdownLine[]
  labor: { base: number; extra_amps: number; enclosure: number }
  materials_kit?: PackageBreakdownLine[]
  materials_total?: number
}

// Component FKs are slugs into their product collections (slug PKs everywhere).
export type PackageDetail = PackageSummary & {
  catalog_keys?: string[]
  sub_id: string | null
  sub_count: number | null
  sub_enclosure_id: string | null
  front_sub_id: string | null
  component_set_id: string | null
  set_collection: string | null
  mono_amp_id: string | null
  multichannel_amp_id: string | null
  dsp_id: string | null
  price_breakdown: PackageBreakdown | null
  // the variant's own parts list (system_variant_parts)
  parts?: VariantPart[]
  // the amps each job can use, the standard one first
  amp_choices?: AmpChoice[]
  // the variant's own base install price, else its system's (systems.install_price)
  install_price?: number | null
  tweeter_mount?: string | null
  base_service?: string | null
}

/** One variant as a package detail. `sku` is the variant's id. */
export async function fetchPackageBySku(sku: string): Promise<PackageDetail | null> {
  const cat = await loadVariantCatalog()
  const v = cat.variants.find((x) => String(x.id) === sku)
  if (!v) return null
  const parts = variantParts(cat, v.id)
  const slugOf = (role: string) => parts.find((p) => p.role === role)?.part_slug ?? null
  const sub = parts.find((p) => p.role === 'subwoofer')
  return {
    ...variantSummary(v, cat, null),
    catalog_keys: v.catalog_keys,
    install_price: baseInstall(cat, v) ?? null,
    tweeter_mount: v.tweeter_mount ?? null,
    base_service: v.base_install ?? null,
    sub_id: sub?.part_slug ?? null,
    sub_count: sub?.quantity ?? null,
    sub_enclosure_id: null,
    front_sub_id: null,
    component_set_id: null,
    set_collection: null,
    mono_amp_id: slugOf('mono_amp'),
    multichannel_amp_id: slugOf('multichannel_amp'),
    dsp_id: slugOf('dsp') ?? v.dsp,
    price_breakdown: {
      components: parts
        .map((p) => ({
          collection: p.part_collection,
          slug: p.part_slug,
          name: partName(cat, p),
          qty: p.quantity || 1,
          unit: Number(cat.rows.get(partKey(p.part_collection, p.part_slug))?.price ?? NaN),
        }))
        .filter((l) => Number.isFinite(l.unit)),
      labor: { base: 0, extra_amps: 0, enclosure: 0 },
    },
    parts,
    amp_choices: ampChoices(cat, v),
  }
}

/** Material and finish choices for a box Brett builds, each kind cheapest first. */
/** One choice on a system's page: picking it opens the sibling variant `sku`. */
export type SystemChoice = { processor?:string|null; sku: string; label: string; price: number | null; current: boolean; ampExtras?: AmpExtras; wholeCarAmps?: string[] }

/** The choices a system offers from this variant (Brett, 2026-11-27: one system
 * with choices, shown on the page): the other front speaker sets with the same
 * bass and DSP, and the other bass stages with the same front speakers and DSP,
 * limited to what this vehicle can take. The DSP is not a choice; it follows the
 * car's factory system. */
export async function fetchSystemChoices(sku: string, vehicle: Vehicle | null): Promise<{ front: SystemChoice[]; frontSub: SystemChoice[]; bass: SystemChoice[]; dsp: (SystemChoice & { dsp: string | null })[] }> {
  const cat = await loadVariantCatalog()
  const cur = cat.variants.find((x) => String(x.id) === sku)
  if (!cur) return { front: [], frontSub: [], bass: [], dsp: [] }
  const allowed = vehicle ? new Set((await fetchPackagesForVehicle(vehicle)).map((p) => p.sku)) : null
  const slugs = (id: number, roles: string[]) =>
    variantParts(cat, id).filter((p) => roles.includes(p.role)).map((p) => `${p.part_slug}x${p.quantity || 1}`).join('+')
  // post and dash widebands are different front stages even with the same speakers
  const stage = new Map(cat.variants.map((v) => [v.id, v.front_stage ?? '']))
  const frontKey = (id: number) => `${stage.get(id) ?? ''}|${slugs(id, ['front_set', 'midbass', 'midrange', 'wideband', 'tweeter'])}`
  // the front subs are their own choice, so every other choice keeps the ones picked
  const frontSubKey = (id: number) => slugs(id, ['front_sub'])
  const bassKey = (v: VariantRow) => `${v.bass_installation ?? 'sealed'}|${slugs(v.id, ['subwoofer'])}`
  const names = (id: number, roles: string[]) =>
    variantParts(cat, id).filter((p) => roles.includes(p.role)).map((p) => `${(p.quantity || 1) > 1 && p.role === 'subwoofer' ? `${p.quantity} × ` : ''}${partName(cat, p)}`).join(' + ')
  const ok = (v: VariantRow) => v.id === cur.id || !allowed || allowed.has(String(v.id))
  const dspSiblings = cat.variants
    .filter((v) => v.system === cur.system && ok(v) && frontSubKey(v.id) === frontSubKey(cur.id) && frontKey(v.id) === frontKey(cur.id) && bassKey(v) === bassKey(cur))
  // a DSP amp fits only some of a system's speakers and subs: the rest are still offered,
  // with the first DSP of theirs, so picking it does not hide them
  const pkgOf = (v: VariantRow) => Math.floor(v.id / 100)
  const withCurDsp = new Set(cat.variants.filter((v) => v.dsp === cur.dsp).map(pkgOf))
  const curRunsAll = cat.wholeCarDsps.has(cur.dsp ?? '')
  const sameDsp = cat.variants.filter((v) => v.system === cur.system && ok(v) && (v.dsp === cur.dsp || (curRunsAll && !withCurDsp.has(pkgOf(v)) && v.id % 100 === 0)))
  const siblings = sameDsp.filter((v) => frontSubKey(v.id) === frontSubKey(cur.id))
  const pick = (v: VariantRow, label: string): SystemChoice => ({
    sku: String(v.id), processor:v.dsp, label, current: v.id === cur.id, ampExtras: ampExtras(cat, v), wholeCarAmps: v.whole_car_amps ?? [],
    price: vehicle ? variantInstalled(cat, v, vehicle) : variantPartsTotal(cat, v.id),
  })
  const front = siblings
    .filter((v) => bassKey(v) === bassKey(cur))
    .map((v) => pick(v, `${names(v.id, ['front_set', 'midbass', 'midrange', 'wideband', 'tweeter'])}${MOUNT_NOTE[v.front_stage ?? ''] ?? ''}`))
  // A front stage sold only with its own bass (the GRS doors with one GRS 12) shares
  // no bass with the others, so it is offered with its cheapest one, named in the label.
  const curBass = new Set(siblings.filter((v) => frontKey(v.id) === frontKey(cur.id)).map(bassKey))
  const bassLabel = (v: VariantRow) => `${names(v.id, ['subwoofer'])}, ${v.bass_installation === 'infinite-baffle' ? 'infinite baffle' : v.bass_installation === 'ported' ? 'ported' : 'sealed'}`
  const frontSubLabel = (id: number) =>
    variantParts(cat, id).filter((p) => p.role === 'front_sub').map((p) => `${(p.quantity || 1) > 1 ? `${p.quantity} × ` : ''}${partName(cat, p)} front sub${(p.quantity || 1) > 1 ? 's' : ''}`).join(' + ')
  for (const fk of new Set(sameDsp.map((v) => frontKey(v.id)))) {
    // the same front subs where there are any; otherwise the front stage comes with its own
    const same = siblings.filter((v) => frontKey(v.id) === fk)
    const group = same.length ? same : sameDsp.filter((v) => frontKey(v.id) === fk)
    if (same.some((v) => curBass.has(bassKey(v)))) continue
    const cost = (v: VariantRow) => Number((vehicle ? variantInstalled(cat, v, vehicle) : variantPartsTotal(cat, v.id)) ?? Infinity)
    const v = group.reduce((a, b) => (cost(b) < cost(a) ? b : a))
    front.push(pick(v, `${names(v.id, ['front_set', 'midbass', 'midrange', 'wideband', 'tweeter'])}${MOUNT_NOTE[v.front_stage ?? ''] ?? ''} (with ${same.length ? '' : `${frontSubLabel(v.id)} and `}${bassLabel(v)})`))
  }
  const bass = siblings
    .filter((v) => frontKey(v.id) === frontKey(cur.id))
    .map((v) => pick(v, `${names(v.id, ['subwoofer'])}, ${v.bass_installation === 'infinite-baffle' ? 'infinite baffle' : v.bass_installation === 'ported' ? 'ported' : 'sealed'}`))
  const frontSub = sameDsp
    .filter((v) => frontSubKey(v.id) && frontKey(v.id) === frontKey(cur.id) && v.front_stage === cur.front_stage && bassKey(v) === bassKey(cur))
    .map((v) => pick(v, variantParts(cat, v.id).filter((p) => p.role === 'front_sub').map((p) => `${(p.quantity || 1) > 1 ? `${p.quantity} × ` : ''}${partName(cat, p)}`).join(' + ')))
  const byPrice = (a: SystemChoice, b: SystemChoice) => Number(a.price ?? Infinity) - Number(b.price ?? Infinity)
  const dsp = dspSiblings.map((v) => ({ ...pick(v, names(v.id, ['dsp'])), dsp: v.dsp }))
  return { front: front.sort(byPrice), frontSub: frontSub.sort(byPrice), bass: bass.sort(byPrice), dsp: dsp.sort(byPrice) }
}

// ------------------------------------------------------------- head unit

/** How the music gets to the DSP (Brett, 2026-11-27):
 * - factory: keep the factory radio as the source;
 * - phone: keep the factory radio for chimes and the car's own sounds, and play
 *   the phone straight into the DSP (Bluetooth, or USB; on a Helix through a
 *   USB-to-optical adapter into its optical input);
 * - carplay: keep the factory radio and add the CarPlay box picked for its screen;
 * - streaming: keep the factory radio and plug a streaming box into its factory CarPlay
 *   (only on cars with factory CarPlay; sound still comes through the factory radio);
 * - radio: replace the radio, only where any radio fits (head_unit_type 'any'),
 *   with the pick for the opening plus the dash kit. */
export type HeadUnitKind = 'factory' | 'phone' | 'carplay' | 'streaming' | 'radio'
export type HeadUnitOption = { slug: string; kind: HeadUnitKind; kit?: string; title: string; price: number }

type AccessoryRow = { slug: string; name: string | null; price: number | string | null; category?: string | null }
type HeadUnitRow = { slug: string; name: string | null; kind: string | null; radio_opening: string | null; for_makes: string | null; price: number | string | null }

/** The head-unit choices for a car and a system. Radios and CarPlay boxes live in
 * `head_units` (2026-12-02). The system's `systems.head_units` lists the radios it
 * offers; a radio is offered where any radio fits the car (head_unit_type 'any', dash
 * kit known) and its opening matches. vehicles.carplay_boxes lists what was picked for
 * the car itself: boxes that keep the factory screen (kind 'carplay') and Android head
 * units made for the car that replace the factory one (kind 'radio', no dash kit). */
export async function fetchHeadUnitOptions(v: Vehicle | null, sku?: number | string | null): Promise<HeadUnitOption[]> {
  const out: HeadUnitOption[] = [
    { slug: 'factory', kind: 'factory', title: 'Keep the factory head unit', price: 0 },
    { slug: 'phone', kind: 'phone', title: 'Use your phone, straight into the DSP', price: 0 },
  ]
  if (!v) return out
  const boxSlugs = (v.carplay_boxes ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const wantBoxes = boxSlugs
  // a plain factory DIN opening takes a single-DIN head unit with no kit
  const noKitNeeded = v.dash_kit_part?.slug === 'no-kit-needed-factory-din-opening'
  const opening = noKitNeeded && v.radio_opening === 'kit-unspecified' ? 'single-din' : v.radio_opening ?? ''
  const openings = opening === 'single-or-double-din' ? ['single-din', 'double-din'] : [opening]
  const radioFits = v.head_unit_type === 'any' && v.dash_kit_price != null && !!opening
  // the system's radios: systems.head_units of the system this sku's version belongs to
  // streaming boxes plug into factory CarPlay, so only cars that have it get them
  const factoryCarplay = (v.factory_hu_upgrade ?? '').startsWith('factory-carplay')
  let pkgSlugs: string[] = []
  const pid = Math.floor((Number(sku) - 100000) / 100)
  if ((radioFits || factoryCarplay) && pid > 0) {
    // the radios a system offers are stored once on the system (2026-12-06)
    const pk = await getItems<{ system: { head_units: string[] | null } | null }>('system_versions', {
      filter: { id: { _eq: pid } }, fields: ['system.head_units'], limit: 1,
    }).catch(() => [])
    pkgSlugs = pk[0]?.system?.head_units ?? []
  }
  const radioSlugs = radioFits ? pkgSlugs : []
  const want = [...wantBoxes, ...pkgSlugs]
  if (!want.length) return out
  const rows = await getItems<HeadUnitRow>('head_units', {
    filter: { slug: { _in: want } }, fields: ['slug', 'name', 'kind', 'radio_opening', 'for_makes', 'price'], limit: 100,
  }).catch(() => [] as HeadUnitRow[])
  if (factoryCarplay) {
    // a box made for this car's make (BMW, MINI) is the only one offered there;
    // other cars get the boxes not limited to a make; cheapest first
    const make = (v.make ?? '').toUpperCase()
    const makesOf = (r: HeadUnitRow) => (r.for_makes ?? '').split(',').map((m) => m.trim().toUpperCase()).filter(Boolean)
    const streams = rows.filter((r) => r.kind === 'streaming-box' && r.price != null && pkgSlugs.includes(r.slug))
    const own = streams.filter((r) => makesOf(r).includes(make))
    const pick = own.length ? own : streams.filter((r) => !makesOf(r).length)
    for (const r of pick.sort((a, b) => Number(a.price) - Number(b.price))) {
      out.push({ slug: r.slug, kind: 'streaming', title: `Add a streaming box: ${r.name ?? r.slug}`, price: Number(r.price) })
    }
  }
  for (const s of wantBoxes) {
    const r = rows.find((x) => x.slug === s)
    if (r?.price == null) continue
    if (isMadeForCarHeadUnit(s)) {
      out.push({ slug: s, kind: 'radio', title: `New head unit: ${(r.name ?? s).replace(/ - full radio replacement/i, '').replace(/\bradio\b/gi, 'head unit')}`, price: Number(r.price) })
    } else out.push({ slug: s, kind: 'carplay', title: `Add a CarPlay box: ${(r.name ?? s).replace(/\bradio\b/gi, 'head unit')}`, price: Number(r.price) })
  }
  const kit = Number(v.dash_kit_price)
  // double-DIN radios first, as before
  for (const o of ['double-din', 'single-din'].filter((x) => openings.includes(x))) {
    for (const s of radioSlugs) {
      const r = rows.find((x) => x.slug === s)
      if (r?.kind === 'radio' && r.radio_opening === o && r.price != null) out.push({ slug: s, kind: 'radio', kit: noKitNeeded ? undefined : v.dash_kit_part?.slug ?? undefined, title: `New head unit: ${r.name ?? s}${noKitNeeded ? '' : ' (with dash kit)'}`, price: Number(r.price) + kit })
    }
  }
  return out
}

/** Does the factory system give the DSP a signal any processor can use?
 * Decided by factory_path (Brett, 2026-12-11): 'usable' = any processor;
 * 'fixable' = only a Helix, whose input stage corrects the factory signal.
 * 'not-fixable' = only a Helix too, with the factory head unit at one volume (needsHelix).
 * Null = not known. */
/** "6 speakers" -> "factory 6-speaker system"; "Bose" -> "Bose system". */
export function factorySystemName(raw: string | null | undefined): string {
  const name = (raw ?? '').split(' – ')[0].replace(/\s+system$/i, '').trim()
  const count = name.match(/^(\d+) speakers?$/i)
  return count ? `factory ${count[1]}-speaker system`
    : /^premium( audio)?$/i.test(name) ? 'factory premium system'
      : !name || /^(base|factory audio|am\/fm)/i.test(name) ? 'factory system'
        : `${name} system`
}

/** "Your factory audio" on the trim page (Brett, 2026-12-12): only what this car has and what that means
 * for adding a system. Ways to listen are explained at the head unit choice
 * (headUnitNote). Copy says "factory head unit", never "radio". */
export function factoryOverview(fit: SystemFit | null, headUnits: HeadUnitOption[], headUnitType: string | null | undefined): string[] | null {
  const g = fit?.group
  if (!g) return null
  const sys = `Your ${factorySystemName(fit?.name)}`
  const out: string[] = []
  if (fit?.tap_point === 'digital-at-amp') out.push(`${sys} has its own amplifier. The factory head unit sends it music at one fixed level, and the amplifier sets the volume and shapes the sound for the factory speakers. That shaping isn’t made for new speakers, so a new system needs a cleaner source for music.`)
  else if (fit?.factory_path === 'usable') out.push(`${sys} gives us a clean, full-range signal, so a new system can connect to it directly.`)
  else if (fit?.factory_path === 'fixable') out.push(`${sys} shapes the sound for its own speakers before the signal reaches us. That shaping is the same at every volume, so a Helix processor can measure it and undo it.`)
  else if (fit?.factory_path === 'not-fixable') out.push('Your factory head unit changes the sound as you change the volume, to suit the factory speakers. A new system playing from it would get those same changes.')
  // What can replace the factory head unit: say only what the system pages offer.
  const replacements = headUnits.filter((o) => o.kind === 'radio')
  if (g !== 'clean') {
    if (replacements.some((o) => !isMadeForCarHeadUnit(o.slug))) out.push('An aftermarket head unit fits this car. The ones we offer are in the head unit choices on each system’s page.')
    else if (replacements.length) out.push('We know of no standard dash kit for this car, but there is an Android head unit made for it. It’s in the head unit choices on each system’s page.')
    else if (g === 'depends_on_version' || headUnitType === 'depends-on-trim') out.push('Whether an aftermarket head unit fits depends on which factory screen your car has.')
    else if (headUnitType === 'no-kit' && g !== 'replace_radio') out.push('We know of no standard dash kit for putting an aftermarket head unit in this car.')
  }
  return out.length ? out : null
}

/** In vehicles.carplay_boxes: an Android head unit made for the car, not a box. */
const isMadeForCarHeadUnit = (slug: string) => /radio|head-unit/.test(slug)

/** Does the sound skip the factory head unit? A CarPlay box feeds our processor (the phone's
 * Bluetooth or the box's own lead), except the Mazda Connect kit, which runs inside the
 * factory head unit. Such a source needs the same processor input a phone does. */
export const sourceKind = (o: Pick<HeadUnitOption, 'kind' | 'slug'> | null | undefined): HeadUnitKind =>
  !o ? 'factory' : o.kind === 'carplay' ? (o.slug.includes('mazda-carplay-usb-hub') ? 'factory' : 'phone') : o.kind

/** Hyundai/Kia/Genesis digital-amp cars (Brett, 2026-12-18): the factory head unit sends music at one
 * fixed level, so the phone plays the music and the factory amp keeps calls and navigation. Sources whose
 * music passes through the factory head unit are not offered there. */
export const playsThroughFactory = (fit: SystemFit | null, kind: HeadUnitKind): boolean =>
  fit?.tap_point === 'digital-at-amp' && (kind === 'factory' || kind === 'streaming')

/** The factory signal needs a Helix: to undo fixed shaping ('fixable'), or to run the
 * factory head unit at one volume when its shaping moves with volume ('not-fixable'). */
export const needsHelix = (fit: SystemFit | null): boolean =>
  fit?.factory_path === 'fixable' || fit?.factory_path === 'not-fixable'

/** What choosing a head unit option means for listening, in this car. */
export function headUnitNote(opt: HeadUnitOption | null, fit: SystemFit | null): string | null {
  if (!opt) return null
  if (opt.kind === 'phone' && fit?.tap_point === 'digital-at-amp') return 'Your phone plays the music straight into our processor. The factory amp stays and feeds the processor for calls, navigation and radio, and the factory volume knob controls those.'
  if (opt.kind === 'phone') return 'Your phone connects straight to our processor for music, so the music never passes through the factory head unit. The factory head unit stays for everything else. Its volume knob doesn’t control the music from your phone.'
  if (opt.kind === 'radio') return 'This replaces the factory head unit and sends our processor a clean signal.'
  if (opt.kind === 'streaming') return 'The box plugs into your factory CarPlay connection. Its sound comes through the factory head unit.'
  if (opt.slug.includes('mazda-carplay-usb-hub')) return 'This adds CarPlay to the factory head unit. Its sound comes through the factory head unit.'
  if (opt.kind === 'carplay') return 'The box puts Apple CarPlay and Android Auto on your factory screen. Its music goes to our processor without passing through the factory head unit.'
  if (fit?.factory_path === 'usable') return 'Music, calls and chimes all come from the factory head unit, and its volume knob controls the new system.'
  if (fit?.factory_path === 'fixable') return 'Music, calls and chimes all come from the factory head unit, and its volume knob controls the new system. The Helix processor undoes the factory sound shaping.'
  if (fit?.factory_path === 'not-fixable') return 'The factory head unit stays at the one volume we tune it at, and you change the volume with the Helix remote.'
  return null
}

export function factoryFullRange(v: Pick<Vehicle, 'has_fullrange_output'> | null, fit: SystemFit | null): boolean | null {
  if (fit?.factory_path === 'usable') return true
  if (fit?.factory_path === 'fixable') return false
  if (fit?.signal_state) return fit.signal_state !== 'processed_outputs_only'
  const fr = String(v?.has_fullrange_output ?? '')
  if (fr === 'false' || fr === '0') return false
  if (fr === 'true' || fr === '1') return true
  return null
}

/** Which DSPs work with a head unit choice (Brett, 2026-11-27).
 * Phone: a DSP with a phone input (Bluetooth or USB built in, or the Helix's
 * optical input through an adapter). New radio: any DSP; it gives one clean pair.
 * Factory radio or CarPlay box as the source: any DSP when the factory system
 * gives a full-range left/right pair. When it does not (processed outputs only,
 * or a factory sub with no full-range pair known), the DSP has to take every
 * factory feed and sum them - one with 8 high- or low-level inputs - or be a
 * Helix, which corrects signals that are not full range. When the factory
 * path is 'fixable' (Brett, 2026-12-11) only a Helix works. */
export function dspWorksWith(dsp: DspRow | undefined, kind: HeadUnitKind, fullRange: boolean | null, factorySub: boolean | null = null, helixOnly = false): boolean {
  if (!dsp) return false
  const helix = dsp.slug.startsWith('helix-')
  if (kind === 'phone') return !!dsp.phone_adapters?.length || /^yes/i.test(String(dsp.bluetooth_streaming ?? '')) || /^yes/i.test(String(dsp.usb_otg_in ?? ''))
  if (kind === 'radio') return true
  // needsHelix: the factory signal needs the Helix input stage;
  // summing on an 8-input DSP does not undo its EQ or delay.
  if (helixOnly) return helix
  const noFullPair = fullRange === false || (factorySub === true && fullRange !== true)
  if (noFullPair) return helix || Number(dsp.inputs) >= 8
  return true
}

export type DspRow = {
  slug: string; brand?: string | null; model?: string | null; price?: number | string | null
  bluetooth_streaming?: string | null; usb_otg_in?: string | null; optical_in?: string | null; inputs?: string | number | null
  /** Accessories slugs: the remote that comes with it, the one offered as an upgrade, and the USB adapters a phone can use. */
  remote?: string | null; upgrade_remote?: string | null; phone_adapters?: string[] | null
}

export async function fetchDspRows(): Promise<DspRow[]> {
  return getItems<DspRow>('dsp_processors', {
    fields: ['slug', 'brand', 'model', 'price', 'bluetooth_streaming', 'usb_otg_in', 'optical_in', 'inputs', 'remote', 'upgrade_remote', 'phone_adapters'],
    limit: 50,
  }).catch(() => [] as DspRow[])
}

/** Names and prices of accessories, by slug. */
export async function fetchAccessoryPrices(slugs: string[]): Promise<Record<string, { name: string; price: number }>> {
  if (!slugs.length) return {}
  const rows = await getItems<AccessoryRow>('accessories', { filter: { slug: { _in: slugs } }, fields: ['slug', 'name', 'price'], limit: 50 }).catch(() => [] as AccessoryRow[])
  const out: Record<string, { name: string; price: number }> = {}
  for (const r of rows) if (r.price != null) out[r.slug] = { name: r.name ?? r.slug, price: Number(r.price) }
  return out
}

/** One way the tweeters can be mounted, with its price over the base install
 * (0 = included). */
export type TweeterOption = { slug: string; title: string; price: number; included: boolean }

const hasSpot = (v: string | null | undefined) => v != null && v !== '' && v.toLowerCase() !== 'none'

/** Post mounting and reuse of a factory opening are distinct methods.
 * A factory tweeter behind A-pillar trim does not require custom pillars. */
/** factory_tweeter holds the factory tweeter's location (sail, dash, a-pillar,
 * door), 'yes' when the location is not on file, 'none' when the factory
 * system has no tweeter, or 'varies' when an option within the trim decided it
 * (the owner answers on the trim page). Null = not known yet. */
export function hasFactoryTweeter(v: string | null | undefined): boolean {
  return !!v && v !== 'none' && v !== 'varies'
}

/** The tweeter answer, read only where the car asks it: 'door' | 'none' | ''. */
export function tweeterAnswer(v: Pick<Vehicle, 'factory_tweeter'> | null | undefined, tw: unknown): string {
  return v?.factory_tweeter === 'varies' && (tw === 'door' || tw === 'none') ? tw : ''
}

export async function fetchTweeterOptions(
  vehicle: Pick<Vehicle, 'sail' | 'dash' | 'factory_tweeter' | 'installation'> | null,
  mount: string | null = null,
): Promise<TweeterOption[]> {
  const where: Record<string, string> = { sail: 'Sail panel', dash: 'Dash', 'a-pillar': 'Behind A-pillar trim', door: 'Door' }
  const location = vehicle?.factory_tweeter
  const spot = where[location ?? '']
  const factory = (label?: string): TweeterOption => ({
    slug: 'factory-location', title: label ? `${label} (factory location)` : 'Factory location', price: 0, included: true,
  })
  if (mount === 'factory') return [factory(spot)].filter(t=>tweeterMatches(vehicle,t.slug))
  // The original three services predate publication status. Preserve them
  // while requiring an explicit release for new priced options.
  const rows = await getItems<InstallTypeRow & {status: string}>('install_types', {
    filter: { parent_category: { _eq: 'tweeters' } },
    fields: ['id', 'slug', 'title', 'price', 'status'],
    sort: ['sort', 'slug'], limit: -1,
  })
  const out: TweeterOption[] = []
  if (!vehicle) out.push({ slug: 'post-mount', title: 'Post mount or factory location', price: 0, included: true })
  else {
    const post = { slug: 'post-mount', title: 'Post mount', price: 0, included: true }
    // Prefer explicit fitment over a speaker opening inferred from older records.
    const inferred = !location ? (hasSpot(vehicle.sail) ? 'Sail panel' : hasSpot(vehicle.dash) ? 'Dash' : undefined) : undefined
    const existing = spot || inferred || (location==='yes'?'Factory opening':undefined)
    if (existing && (inferred || location === 'sail' || location === 'dash') && mount !== 'post') out.push(factory(existing), post)
    else {
      out.push(post)
      if (existing) out.push(factory(existing))
    }
  }
  const base = rows.find(r => r.slug === 'post-mount')
  const postOption = out.find(o => o.slug === 'post-mount')
  if (base?.title && vehicle && postOption) {
    postOption.title = base.title
    if (base.price != null && Number(base.price) > 0) {
      postOption.price = Number(base.price)
      postOption.included = false
    }
  }
  for (const r of rows) {
    if (!r.slug || ['post-mount','factory-location'].includes(r.slug) || r.price == null) continue
    if (r.status !== 'published' && !(r.slug === 'custom-a-pillars' && r.status === 'draft')) continue
    const price = Number(r.price)
    if (Number.isFinite(price) && price >= 0) out.push({slug:r.slug,title:r.title || r.slug,price,included:price === 0})
  }
  return out.filter(t=>tweeterMatches(vehicle,t.slug))
}

export async function fetchBoxOptions(): Promise<BoxOption[]> {
  const cat = await loadVariantCatalog()
  return cat.boxOptions
}

/** The installations one variant can be sold in for one car, cheapest first. */
export async function fetchInstallOptions(sku: string, vehicle: SeatFacts | null): Promise<InstallOption[]> {
  const cat = await loadVariantCatalog()
  const v = cat.variants.find((x) => String(x.id) === sku)
  if (!v) return []
  return installOptions(cat, v, vehicle).sort((a, b) => a.price - b.price)
}

/** Resolve one component row for a detail block; collection per id-field.
 * Product collections use slug primary keys. */
export async function fetchComponent<T = Record<string, unknown>>(
  collection: string,
  slug: string,
): Promise<T | null> {
  const rows = await getItems<T>(collection, { filter: { slug: { _eq: slug } }, limit: 1 })
  return rows[0] ?? null
}

// ------------------------------------------------- wired PDP (packages/detail)

/** Fuller vehicle row for the PDP's vehicle blocks (spec strip, copy). */
export type VehicleDetail = Vehicle & {
  passenger_volume_cuft: number | null
  branded_system_name: string | null
  has_fullrange_output: string | boolean | null
  dash_kit: string | null
  alternator: number | null
}

export async function fetchVehicleById(vehicleId: string): Promise<VehicleDetail | null> {
  const rows = await getItems<VehicleDetail>('vehicles', {
    filter: { vehicle_id: { _eq: vehicleId } },
    fields: [
      ...VEHICLE_FIELDS,
      'passenger_volume_cuft', 'branded_system_name',
      'dash_kit', 'alternator',
    ],
    limit: 1,
  })
  return withKitPrice(rows)[0] ?? null
}

// ------------------------------------------------ factory audio (picker step)

/** One choice in the factory-audio question for a vehicle, as materialised by
 * `gen_vehicle_options.py` from `vehicles.branded_system_name`.
 *
 * `picker_help` is the owner-facing text for telling whether their own car has
 * this system — badges on the speaker grilles, a name on the radio, a subwoofer
 * in the trunk. It is copied onto every option row from `audio_choice_help` on
 * each rebuild, so it is read here rather than joined at request time. */
export type AudioOption = {
  position: number
  label: string
  system_name: string | null
  brand_key: string
  has_fullrange: string | null
  picker_help: string | null
  // The approved short overview for this car with this factory system (Brett, 2026-12-18):
  // one sentence, and a fact line joined with " · ". Blank for held-back systems and pre-2000 cars.
  overview_sentence?: string | null
  overview_facts?: string | null
  // From the choice's factory system: what the DSP has to take from it.
  fit: SystemFit | null
}

/** What a factory system decides about a package: which DSP it needs. `dsp` is
 * the Zapco that takes its feeds (HB 68 II, six speaker-level inputs, when it
 * has a factory sub; HB 46 II, four, when not); `helix_dsp` the Helix for
 * reference builds. */
export type SystemFit = {
  id: string | null
  has_sub: boolean | null
  dsp: string | null
  helix_dsp: string | null
  // full_range_at_speakers / full_range_at_amp_input / processed_outputs_only
  signal_state?: string | null
  // usable / fixable / not-fixable: can the factory path be made right, and by what
  factory_path?: string | null
  // Where we connect: speaker-wires / amp-input / digital-at-amp / ...
  tap_point?: string | null
  // The overview group of this car with this factory system (vehicle_audio_options.factory_group,
  // 2026-12-11): clean / replace_radio / helix_fixed / volume_dependent / depends_on_version.
  group?: string | null
  // The factory system's name as the picker shows it, for the overview text.
  name?: string | null
}

// `dsp` / `helix_dsp` (the old per-tier DSP assignment) were removed from
// factory_audio_systems on 2026-11-26; the DSP is now part of each variant.
const FIT_FIELDS = ['id', 'has_subwoofer', 'signal_state', 'factory_path', 'tap_point']
type FitRow = { id?: string; has_subwoofer?: boolean | null; dsp?: string | null; helix_dsp?: string | null; signal_state?: string | null; factory_path?: string | null; tap_point?: string | null }
const toFit = (r: FitRow | null | undefined): SystemFit | null =>
  r ? { id: r.id ?? null, has_sub: r.has_subwoofer ?? null, dsp: r.dsp ?? null, helix_dsp: r.helix_dsp ?? null, signal_state: r.signal_state ?? null, factory_path: r.factory_path ?? null, tap_point: r.tap_point ?? null } : null

/** The DSP a build takes once the car's factory system is known. Value keeps
 * the $69 budget DSP (four inputs) unless the system has a factory sub, which
 * needs six - then it takes the system's Zapco. Branded takes the system's
 * Zapco, reference its Helix. Null = keep the package's own DSP. */
export function dspForSystem(tier: string | null | undefined, fit: SystemFit | null): string | null {
  if (!fit) return null
  if (tier === 'reference') return fit.helix_dsp
  if (tier === 'branded') return fit.dsp
  if (tier === 'value') return fit.has_sub ? fit.dsp : null
  return null
}

/** DSP prices by slug, for repricing a build to its system's DSP. */
export async function fetchDspPrices(): Promise<Record<string, number>> {
  const rows = await getItems<{ slug: string; price: number | string | null }>('dsp_processors', {
    fields: ['slug', 'price'],
    limit: 50,
  })
  return Object.fromEntries(rows.map((r) => [r.slug, Number(r.price ?? 0)]))
}

/** A package's installed price with its DSP swapped for the system's. */
export function installedForSystem(
  pkg: Pick<PackageSummary, 'tier' | 'dsp_id' | 'price_installed'>,
  fit: SystemFit | null,
  prices: Record<string, number>,
): number | null {
  if (pkg.price_installed == null) return null
  const base = Number(pkg.price_installed)
  const dsp = dspForSystem(pkg.tier, fit)
  if (!dsp || !pkg.dsp_id || dsp === pkg.dsp_id || prices[dsp] == null || prices[pkg.dsp_id] == null) return base
  return Math.round((base + prices[dsp] - prices[pkg.dsp_id]) * 100) / 100
}

/** The factory systems this exact vehicle could have been ordered with.
 *
 * ONE row means there was never a choice — the picker asks nothing. Two or more
 * means only the owner can say which was ticked at the factory: it is not in the
 * VIN and no data vendor sells it, which is why the question is asked at all. */
export async function fetchAudioOptions(vehicleId: string): Promise<AudioOption[]> {
  type Row = Omit<AudioOption, 'fit'> & { factory_audio_system?: FitRow | null; factory_group?: string | null }
  const rows = await getItems<Row>('vehicle_audio_options', {
    filter: { vehicle_id: { _eq: vehicleId } },
    fields: ['position', 'label', 'system_name', 'brand_key', 'has_fullrange', 'picker_help', 'factory_group',
      'overview_sentence', 'overview_facts',
      ...FIT_FIELDS.map((f) => `factory_audio_system.${f}`)],
    sort: ['position'],
    limit: 10,
  })
  return rows.map(({ factory_audio_system, factory_group, ...o }) => {
    const fit = toFit(factory_audio_system)
    return { ...o, fit: fit ? { ...fit, group: factory_group ?? null, name: o.system_name || o.label || null } : null }
  })
}

/** One factory system's DSP needs (null = no such system). */
export async function fetchSystemFit(systemId: string): Promise<SystemFit | null> {
  const rows = await getItems<FitRow>('factory_audio_systems', {
    filter: { id: { _eq: systemId } },
    fields: FIT_FIELDS,
    limit: 1,
  })
  return toFit(rows[0])
}

export type ProductRow = {
  slug: string
  name?: string | null
  brand?: string | null
  model?: string | null
  price?: number | string | null
  image_filename?: string | null
  product_url?: string | null
  description?: string | null
  fs_hz?: number | null
  vd_liters?: number | null
  xmax_mm?: number | null
  rms_watts?: number | null
  rms_power?: number | string | null
  channels?: number | string | null
  snr?: number | string | null
  tier?: string | null
  type?: string | null
  size?: string | null
  volume_cuft?: number | string | null
}

export type ResolvedComponent = {
  role: string
  collection: string
  slug: string
  qty: number
  row: ProductRow | null
}

const SLOT_ROLES: [keyof PackageDetail, string, string][] = [
  ['sub_id', 'subwoofers', 'Sub stage'],
  ['sub_enclosure_id', 'sub_enclosures', 'Enclosure'],
  ['mono_amp_id', 'mono_amps', 'Sub amplification'],
  ['component_set_id', 'component_sets', 'Front stage'],
  ['multichannel_amp_id', 'multichannel_amps', 'Front amplification'],
  ['dsp_id', 'dsp_processors', 'Signal'],
]

// system_variant_parts.role -> the label a detail row carries
const PART_ROLE_LABEL: Record<string, string> = {
  // a front stage sold as one boxed set at one price (component_sets)
  front_set: 'Front stage',
  midbass: 'Front stage',
  midrange: 'Front stage door midrange',
  front_sub: 'Front subs',
  wideband: 'Front stage wideband',
  tweeter: 'Front stage tweeter',
  subwoofer: 'Sub stage',
  multichannel_amp: 'Front amplification',
  mono_amp: 'Sub amplification',
  dsp: 'Signal',
  dsp_remote: 'DSP remote',
  material: 'Charging',
}

/** Resolve every populated component slot of a package to its product row. */
export async function fetchPackageComponents(pkg: PackageDetail): Promise<ResolvedComponent[]> {
  if (pkg.parts) {
    return Promise.all(
      pkg.parts.map(async (p) => ({
        role: PART_ROLE_LABEL[p.role] ?? p.role,
        collection: p.part_collection,
        slug: p.part_slug,
        qty: p.quantity || 1,
        row: await fetchComponent<ProductRow>(p.part_collection, p.part_slug).catch(() => null),
      })),
    )
  }
  const qtyFor = (collection: string, slug: string): number => {
    const line = pkg.price_breakdown?.components?.find(
      (l) => l.collection === collection && l.slug === slug,
    )
    return line?.qty ?? (collection === 'subwoofers' ? pkg.sub_count ?? 1 : 1)
  }
  const jobs = SLOT_ROLES.filter(([key]) => pkg[key]).map(async ([key, collection, role]) => {
    const slug = String(pkg[key])
    const row = await fetchComponent<ProductRow>(
      collection === 'component_sets' && pkg.set_collection ? pkg.set_collection : collection,
      slug,
    )
    return { role, collection, slug, qty: qtyFor(collection, slug), row }
  })
  return Promise.all(jobs)
}

export type InstallationRow = { slug: string; name: string; description: string | null }

/** The install-standard narrative rows (shared by every package). */
export async function fetchInstallationRows(): Promise<InstallationRow[]> {
  return getItems<InstallationRow>('installation', { sort: ['slug'], limit: 20 })
}
