// Link and tooltip standard (Brett, 2026-12-16). Blue means "link"; the hue shifts across the six system
// categories in list order. All pass 4.7:1 or better on white. Links keep a dotted underline so color is
// never the only cue. Tooltip = preview card: category (this color) + size letter, line item, 2-3 sentences,
// one "Full page" link in the same tab. Only the maker's site opens a new tab, marked ↗, on the part's page.
export const CATEGORY_COLORS = {
  Source: '#087F91',
  Signal: '#0977AE',
  'Front stage': '#0A60C2',
  Subwoofers: '#0A35C2',
  Enclosure: '#160AC2',
  Amplification: '#4E0AC2',
} as const

export type SystemCategory = keyof typeof CATEGORY_COLORS
