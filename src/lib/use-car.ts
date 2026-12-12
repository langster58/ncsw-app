import { useEffect, useState } from 'react'
import { fetchVehicleRows, type Vehicle } from '@/lib/packages'

/** False on the first render, which has to match the page as it was rendered ahead of time (no query string). */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 0)
    return () => clearTimeout(t)
  }, [])
  return mounted
}

/** Every row of one year, make and model. The reply is held against the car it was asked for. */
export function useCarRows(year: string, make: string, model: string): { rows: Vehicle[]; error: boolean; loading: boolean } {
  const key = year && make && model ? [year, make, model].join('|') : ''
  const [got, setGot] = useState<{ key: string; rows: Vehicle[] | null } | null>(null)
  useEffect(() => {
    if (!key) return
    let live = true
    fetchVehicleRows(year, make, model)
      .then((rows) => { if (live) setGot({ key, rows }) })
      .catch(() => { if (live) setGot({ key, rows: null }) })
    return () => { live = false }
  }, [key, year, make, model])
  const mine = key && got?.key === key ? got : null
  return { rows: mine?.rows ?? NONE, error: !!mine && !mine.rows, loading: !!key && !mine }
}
const NONE: Vehicle[] = []
