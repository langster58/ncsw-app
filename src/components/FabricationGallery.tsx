import { useEffect, useState } from 'react'
import { Image, Linking, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { Container, fonts, colors } from '@/ui'
import { assetUrl } from '@/lib/directus'
import { examples, serviceLabel, type Example } from '@/lib/examples'

export function FabricationGallery({ targets }: { targets?: string[] }) {
  const [items, setItems] = useState<Example[]>([])
  const wide = useWindowDimensions().width >= 900
  useEffect(() => {
    let active = true
    examples().then(rows => { if (active) setItems(rows) })
      .catch(err => console.warn('Installation examples unavailable', err))
    return () => { active = false }
  }, [])
  const active = new Set(targets)
  const rows = items.filter(r => !targets || (
    (r.hero_image || r.video) && (
      (r.install_type && active.has('install_types/' + r.install_type.slug)) ||
      r.catalog_targets?.some(key => active.has(key))
    )
  ))
  if (!rows.length) return null
  const cards = rows.map(row => {
    const video = row.video && assetUrl(row.video)
    return (
      <View key={row.id} style={{ flexDirection: wide ? 'row' : 'column', gap: 22, marginTop: 22, alignItems: 'center' }}>
        {row.hero_image && <View style={{ width: wide ? '48%' : '100%' }}>
          <Image source={{ uri: assetUrl(row.hero_image) }} accessibilityLabel={row.title}
            style={{ width: '100%', aspectRatio: 1.65, borderRadius: 16 }} />
          {row.enhanced && <Text style={{ fontFamily: fonts.body, color: colors.body, marginTop: 6, fontSize: 12 }}>Enhanced photograph</Text>}
        </View>}
        <View style={{ flexShrink: 1, width: wide ? '48%' : '100%', gap: 10 }}>
          <Text style={{ color: '#076bb9', fontFamily: fonts.body, fontSize: 14 }}>{serviceLabel(row)}</Text>
          <Text style={{ fontFamily: fonts.display, fontWeight: '700', fontSize: targets ? 22 : 32 }}>{row.title}</Text>
          <Text style={{ fontFamily: fonts.body, color: colors.body, fontSize: 16, lineHeight: 24 }}>{row.summary}</Text>
          {video && <Pressable accessibilityRole="link" onPress={() => Linking.openURL(video)}
            style={{ alignSelf: 'flex-start', paddingVertical: 12, paddingHorizontal: 18, backgroundColor: '#076bb9', borderRadius: 28 }}>
            <Text style={{ color: 'white', fontFamily: fonts.body, fontWeight: '600' }}>▶  Watch the fabrication</Text>
          </Pressable>}
        </View>
      </View>
    )
  })
  return targets ? <View style={{ maxWidth: 940, width: '100%' }}>{cards}</View> : (
    <View nativeID="fabrication" style={{ paddingVertical: 48 }}>
      <Container>
        <Text style={{ fontFamily: fonts.display, fontWeight: '700', fontSize: wide ? 44 : 32 }}>Workshop installations</Text>
        {cards}
      </Container>
    </View>
  )
}
