export type Preset = {
  driver: string
  count: 1 | 2
  volume: number
} & ({ mode: 'sealed' } | { mode: 'ported'; tuning: number })

export function parsePreset(p: Record<string, string | string[] | undefined>): Preset | null {
  const { driver, mode, count, volume, tuning } = p
  if (typeof driver !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,179}$/.test(driver)) return null
  if ((count !== '1' && count !== '2') || typeof volume !== 'string') return null
  const n = count === '1' ? 1 : 2
  const v = Number(volume)
  if (mode === 'sealed' && v >= 0.1 * n && v <= 8 * n)
    return { driver, mode, count: n, volume: v }
  if (mode === 'ported' && v >= 0.15 * n && v <= 12 * n &&
      typeof tuning === 'string' && Number(tuning) >= 18 && Number(tuning) <= 50)
    return { driver, mode, count: n, volume: v, tuning: Number(tuning) }
  return null
}

export function startingBox(p: Preset, base: {
  vbFt3: number; sealedVbFt3: number; rmsWatts: number; fbHz: number; portCount: number
}, ports: number) {
  return {
    driverCount: p.count,
    driveW: base.rmsWatts * p.count,
    vbFt3: p.mode === 'ported' ? p.volume : base.vbFt3 * p.count,
    sealedVbFt3: p.mode === 'sealed' ? p.volume : base.sealedVbFt3 * p.count,
    fbHz: p.mode === 'ported' ? p.tuning : base.fbHz,
    portCount: p.mode === 'ported' ? ports : base.portCount,
  }
}

// A deep link for a retired driver must never display the catalog default.
export function hasRequestedDriver(rows: {slug: string}[], slug?: string) {
  return slug === undefined || rows.some(row => row.slug === slug)
}
