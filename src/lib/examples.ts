import { Platform } from 'react-native'

export type Example = {
  catalog_targets?: string[] | null
  id: string
  title: string
  summary: string
  hero_image: string | null
  enhanced: boolean
  video: string | null
  install_type: { slug: string; title: string; price: string | number | null; parent_category: string } | null
}

export async function examples(slug?: string): Promise<Example[]> {
  const base = Platform.OS === 'web' && process.env.NODE_ENV === 'production' ? '' : 'https://northcoastsoundworks.com'
  const response = await fetch(base + '/api/installations?view=examples')
  if (!response.ok) throw Error('Gallery unavailable')
  const { data }: { data: Example[] } = await response.json()
  return slug ? data.filter(row => row.install_type?.slug === slug || row.catalog_targets?.includes('install_types/' + slug)) : data
}

export function serviceLabel(row: Example) {
  const s = row.install_type
  if (!s && row.catalog_targets?.length) return 'Workshop installation'
  if (!s || s.price == null) return 'Price on request'
  const price = Number(s.price)
  return s.title + ' · ' + (price === 0 ? 'Included where applicable' : '+' + price.toLocaleString('en-US', { style: 'currency', currency: 'USD' }))
}
