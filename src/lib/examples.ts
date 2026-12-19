import { getItems } from './directus'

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

export function examples(slug?: string) {
  return getItems<Example>('installation_examples', {
    fields: ['id','catalog_targets','title','summary','hero_image','enhanced','video','install_type.slug','install_type.title','install_type.price','install_type.parent_category'],
    filter: { status: { _eq: 'published' }, ...(slug ? { install_type: { slug: { _eq: slug } } } : {}) },
    sort: ['sort','title','id'], limit: -1,
  })
}

export function serviceLabel(row: Example) {
  const s = row.install_type
  if (!s && row.catalog_targets?.length) return 'Workshop installation'
  if (!s || s.price == null) return 'Price on request'
  const price = Number(s.price)
  return s.title + ' · ' + (price === 0 ? 'Included where applicable' : '+' + price.toLocaleString('en-US', { style: 'currency', currency: 'USD' }))
}
