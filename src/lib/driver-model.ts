// driver-model — Thiele/Small enclosure modeling from catalog T/S parameters.
//
// Solves the lumped-element acoustic equivalent circuit numerically per
// frequency (the same physics WinISD implements), so sealed, ported, and
// infinite-baffle alignments share one code path. Validated against the
// hand-computed sealed alignments in the driver reviews (HC-12: Qtc 0.707 →
// 3.9 L, Fc 92.2 Hz) and against stored 1 W/1 m sensitivities.
//
// All SPL is anechoic half-space at 1 m — cabin gain is deliberately not
// modeled, matching the convention the enthusiast community reads.
//
// Units at the API boundary match the Directus subwoofers collection
// (Hz, liters, cm², mm, ohms, watts); everything internal is SI.

const RHO = 1.184 // air density, kg/m³
const C = 343 // speed of sound, m/s
const P_REF = 2e-5 // 0 dB SPL reference pressure, Pa
// Box losses, WinISD 0.7 defaults, applied to sealed and ported boxes and set at
// the boxed resonance (sealed: fc, ported: fb), as WinISD's help documents.
// Checked against WinISD 0.7.0.950 on 2026-11-28 (Skar VXF 15, 3.2 ft³ @ 32 Hz,
// 18 cm port, 522 W): response, peak excursion and port velocity within ~2%.
// Same circuit as design/eight-inch-doors/box_model.py in the NCSW folder.
const QL = 10 // leakage
const QA = 100 // absorption (stuffing)
const QP = 100 // port friction

export const LITERS_PER_FT3 = 28.3168

// Minimal complex arithmetic for the circuit solve: [real, imaginary].
type Cx = [number, number]
const cadd = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]]
const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]
const cdiv = (a: Cx, b: Cx): Cx => {
  const den = b[0] * b[0] + b[1] * b[1]
  return [(a[0] * b[0] + a[1] * b[1]) / den, (a[1] * b[0] - a[0] * b[1]) / den]
}
const cinv = (a: Cx): Cx => cdiv([1, 0], a)
const cabs = (a: Cx): number => Math.hypot(a[0], a[1])

export type DriverTS = {
  fsHz: number
  qts: number
  qes: number
  vasL: number
  sdCm2: number
  xmaxMm: number
  reOhm: number
  rmsWatts: number
  // Mechanical Q. When present, damping is built from Qes and Qms separately,
  // as WinISD does (Rae and Ram); without it, from Qts. Catalog Qts is often
  // rounded, so Qes + Qms is the more faithful pair.
  qms?: number
}

export type Alignment =
  // IB: the sub mounted in a baffle. trunkL = the trunk air behind each sub
  // (litres), which acts as a large sealed box; omit for open air (textbook IB).
  | { kind: 'ib'; trunkL?: number }
  | { kind: 'sealed'; vbL: number }
  | { kind: 'ported'; vbL: number; fbHz: number }

// Precomputed SI-domain driver constants. Bl is recovered from Qes rather
// than read from the catalog so the model stays consistent even when a row's
// bl_tm was published against a different wiring convention than re_ohm.
export type DerivedDriver = {
  ts: DriverTS
  sd: number // m²
  cas: number // acoustic compliance, m⁵/N
  mas: number // acoustic mass, kg/m⁴
  ras: number // total acoustic damping at Re, N·s/m⁵
  bl: number // motor force factor, T·m (implied by Qes at Re)
  xmax: number // m, one-way
}

export function deriveDriver(ts: DriverTS): DerivedDriver {
  const ws = 2 * Math.PI * ts.fsHz
  const sd = ts.sdCm2 * 1e-4
  const vas = ts.vasL * 1e-3
  const cas = vas / (RHO * C * C)
  const mas = 1 / (ws * ws * cas)
  const ras = ts.qms ? ws * mas * (1 / ts.qes + 1 / ts.qms) : (ws * mas) / ts.qts
  const mms = mas * sd * sd
  const bl = Math.sqrt((ws * mms * ts.reOhm) / ts.qes)
  return { ts, sd, cas, mas, ras, bl, xmax: ts.xmaxMm * 1e-3 }
}

export type SolvePoint = {
  spl: number // dB SPL, half-space 1 m, for the given RMS drive voltage
  excursion: number // m RMS phasor magnitude (× √2 for peak)
  portFlow: number // m³/s RMS volume velocity through the port (0 if none)
  phase: number // rad, phase of the radiated volume velocity (for group delay)
}

// One frequency point of the equivalent circuit. egVolts is RMS drive.
export function solveAt(d: DerivedDriver, align: Alignment, fHz: number, egVolts: number): SolvePoint {
  const w = 2 * Math.PI * fHz
  const p = (egVolts * d.bl) / (d.ts.reOhm * d.sd) // acoustic source pressure

  // Driver branch impedance Zas = Ras + jωMas + 1/(jωCas)
  const zas: Cx = [d.ras, w * d.mas - 1 / (w * d.cas)]

  // Box load (WinISD's circuit): leakage Ral in parallel with the box
  // compliance branch (Rab + 1/jωCab) and, for ported, the port branch
  // (Rap + jωMap). IB in a trunk = closed box of the trunk's air (as the NCSW
  // design tool models it); IB in open air has no box: Zb = 0.
  let zbox: Cx = [0, 0]
  let zc: Cx | null = null
  let zp: Cx | null = null
  const boxL = align.kind === 'ib' ? align.trunkL : align.vbL
  if (boxL && boxL > 0) {
    const cab = (boxL * 1e-3) / (RHO * C * C)
    const w0 =
      align.kind === 'ported'
        ? 2 * Math.PI * align.fbHz
        : 2 * Math.PI * d.ts.fsHz * Math.sqrt(1 + d.ts.vasL / boxL)
    const ral = QL / (w0 * cab)
    zc = [1 / (w0 * cab * QA), -1 / (w * cab)]
    let yb = cadd([1 / ral, 0], cinv(zc))
    if (align.kind === 'ported') {
      const map = 1 / (w0 * w0 * cab)
      zp = [1 / (w0 * cab * QP), w * map]
      yb = cadd(yb, cinv(zp))
    }
    zbox = cinv(yb)
  }

  // Cone volume velocity Ud = p / (Zas + Zb); box pressure pb = Ud·Zb.
  const ud = cdiv([p, 0], cadd(zas, zbox))
  const ur = ud[0]
  const ui = ud[1]
  const pb = cmul(ud, zbox)

  // Radiated volume velocity U0 = flow through the box compliance branch
  // (cone flow less what the port and the leak cancel). IB: the cone itself.
  const u0 = zc ? cdiv(pb, zc) : ud
  const utr = u0[0]
  const uti = u0[1]
  const portFlow = zp ? cabs(cdiv(pb, zp)) : 0

  const u = Math.hypot(utr, uti)
  const pressure = (RHO * w * u) / (2 * Math.PI * 1)
  return {
    spl: 20 * Math.log10(pressure / P_REF),
    excursion: Math.hypot(ur, ui) / (w * d.sd),
    portFlow,
    phase: Math.atan2(uti, utr),
  }
}

// Log-spaced frequency grid.
export function logSweep(f0: number, f1: number, n: number): number[] {
  const out: number[] = []
  for (let i = 0; i < n; i++) out.push(f0 * Math.pow(f1 / f0, i / (n - 1)))
  return out
}

// Drive voltages (RMS).
export function voltsFor1W(d: DriverTS): number {
  return Math.sqrt(d.reOhm)
}
export function voltsForRated(d: DriverTS): number {
  return Math.sqrt(d.rmsWatts * d.reOhm)
}

// Passband reference and -3/-10 dB corner frequencies for an alignment,
// referenced to the true high-frequency asymptote (evaluated at 2 kHz, well
// above any alignment corner and below where Le — unmodeled — would matter).
export function cornerFrequencies(d: DerivedDriver, align: Alignment) {
  const eg = voltsFor1W(d.ts)
  const ref = solveAt(d, align, 2000, eg).spl
  const at = (drop: number): number => {
    let prev: { f: number; v: number } | null = null
    for (let i = 0; i < 160; i++) {
      const f = 10 * Math.pow(400 / 10, i / 159)
      const v = solveAt(d, align, f, eg).spl - ref
      if (prev && prev.v <= -drop && v > -drop) {
        return prev.f + ((f - prev.f) * (-drop - prev.v)) / (v - prev.v)
      }
      prev = { f, v }
    }
    return NaN
  }
  return { refSpl1W: ref, f3: at(3.01), f10: at(10) }
}

// Sensitivity at 2.83 V/1 m from the 1 W passband reference.
export function sensitivity283(refSpl1W: number, reOhm: number): number {
  return refSpl1W + 10 * Math.log10(8.0089 / reOhm)
}

// Efficiency bandwidth product — the classic sealed-vs-ported heuristic.
export function ebp(d: DriverTS): number {
  return d.fsHz / d.qes
}

// Sealed box that lands a target Qtc. Returns null when Qts already exceeds
// the target (no finite box can get there) — an informative null, not a gap.
export function sealedBoxForQtc(d: DriverTS, qtc = Math.SQRT1_2): { vbL: number; fcHz: number } | null {
  const ratio = qtc / d.qts
  if (ratio <= 1.02) return null
  const alpha = ratio * ratio - 1
  return { vbL: d.vasL / alpha, fcHz: d.fsHz * Math.sqrt(1 + alpha) }
}

// Highest frequency below tuning where peak excursion crosses Xmax at the
// given power (default rated) — the subsonic-filter recommendation. NaN when
// it never crosses.
export function subsonicCrossover(
  d: DerivedDriver,
  align: Alignment & { kind: 'ported' },
  watts?: number,
): number {
  const eg = Math.sqrt((watts ?? d.ts.rmsWatts) * d.ts.reOhm)
  for (let f = align.fbHz; f >= 10; f -= 0.25) {
    if (solveAt(d, align, f, eg).excursion * Math.SQRT2 > d.xmax) return f
  }
  return NaN
}

// Port area needed to hold peak air velocity under the given limit at rated
// power (17 m/s is the community chuffing threshold). Returns m².
export function portAreaForVelocity(
  d: DerivedDriver,
  align: Alignment & { kind: 'ported' },
  maxVelocity = 17,
  watts?: number,
): number {
  const eg = Math.sqrt((watts ?? d.ts.rmsWatts) * d.ts.reOhm)
  let peak = 0
  for (const f of logSweep(Math.max(15, align.fbHz - 15), align.fbHz + 25, 60)) {
    const flow = solveAt(d, align, f, eg).portFlow * Math.SQRT2
    if (flow > peak) peak = flow
  }
  return peak / maxVelocity
}

// Max SPL at a frequency: the lesser of power-limited (given watts, default
// rated) and displacement-limited (drive scaled so peak excursion hits Xmax).
export function maxSplAt(d: DerivedDriver, align: Alignment, fHz: number, watts?: number) {
  const eg = Math.sqrt((watts ?? d.ts.rmsWatts) * d.ts.reOhm)
  const r = solveAt(d, align, fHz, eg)
  const excursionRatio = d.xmax / (r.excursion * Math.SQRT2)
  const displacementLimited = excursionRatio < 1
  return {
    spl: r.spl + (displacementLimited ? 20 * Math.log10(excursionRatio) : 0),
    displacementLimited,
  }
}

// Sealed-box alignment numbers for an arbitrary volume: Qtc, Fc, and the
// classic closed-box compliance ratio α = Vas/Vb.
export function sealedAlignment(ts: DriverTS, vbL: number) {
  const alpha = ts.vasL / vbL
  const k = Math.sqrt(1 + alpha)
  return { alpha, qtc: ts.qts * k, fcHz: ts.fsHz * k }
}

// Group delay in ms across a frequency grid: −dφ/dω of the radiated output,
// phase unwrapped, central differences. The e^{−jkr} propagation term is
// excluded (WinISD's convention).
export function groupDelaySeries(
  d: DerivedDriver,
  align: Alignment,
  freqs: number[],
  egVolts: number,
): { f: number; y: number }[] {
  const ph = freqs.map((f) => solveAt(d, align, f, egVolts).phase)
  for (let i = 1; i < ph.length; i++) {
    while (ph[i] - ph[i - 1] > Math.PI) ph[i] -= 2 * Math.PI
    while (ph[i] - ph[i - 1] < -Math.PI) ph[i] += 2 * Math.PI
  }
  return freqs.map((f, i) => {
    const i0 = Math.max(0, i - 1)
    const i1 = Math.min(freqs.length - 1, i + 1)
    const dw = 2 * Math.PI * (freqs[i1] - freqs[i0])
    return { f, y: (-(ph[i1] - ph[i0]) / dw) * 1000 }
  })
}

// Physical port length (m) that lands the tuning, from the Helmholtz
// resonance of N identical round ports of total area areaM2, with the
// standard one-flanged/one-free end correction (0.732 diameters ≈ 1.463 r).
// Negative result = the port won't fit (area too large for the tuning).
export function portLengthM(vbL: number, fbHz: number, areaM2: number, count: number): number {
  const wb = 2 * Math.PI * fbHz
  const r = Math.sqrt(areaM2 / count / Math.PI)
  return (C * C * areaM2) / (wb * wb * vbL * 1e-3) - 1.463 * r
}

// First pipe resonance of the port — a half-wave standing wave in the
// physical tunnel (c/2L). Keep it well above the passband or it colors the
// response. NaN for non-physical lengths.
export function portResonanceHz(lengthM: number): number {
  return lengthM > 0 ? C / (2 * lengthM) : NaN
}

// Peak port air velocity (m/s) across a frequency grid for a given total
// port area and drive voltage. 17 m/s is the community chuffing threshold.
export function portVelocitySeries(
  d: DerivedDriver,
  align: Alignment & { kind: 'ported' },
  areaM2: number,
  freqs: number[],
  egVolts: number,
): { f: number; y: number }[] {
  return freqs.map((f) => ({
    f,
    y: (solveAt(d, align, f, egVolts).portFlow * Math.SQRT2) / areaM2,
  }))
}

// RMS drive voltage for an arbitrary input power into Re.
export function voltsForWatts(d: DriverTS, watts: number): number {
  return Math.sqrt(watts * d.reOhm)
}
