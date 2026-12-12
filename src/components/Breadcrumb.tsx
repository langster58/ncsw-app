import React from 'react'
import { Text, View } from 'react-native'
import { Link } from 'expo-router'
import { colors, fonts, type, useFluidPx } from '@/ui'

// Breadcrumb: Home / Vehicle / Trim / System (Brett, 2026-12-12). Every step but
// the last links back, and its address carries the answers given so far.

export type Crumb = { label: string; href?: string }

export function Breadcrumb({ items }: { items: Crumb[] }) {
  const fontSize = useFluidPx(type.meta)
  const base = { fontFamily: fonts.body, fontSize, fontWeight: '600', lineHeight: 20 } as any
  return (
    <View
      role="navigation"
      aria-label="Breadcrumb"
      style={{ paddingTop: 18, flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 4, alignItems: 'center' } as any}
    >
      {items.map((c, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <Text aria-hidden style={{ ...base, color: colors.gray }}>/</Text> : null}
          {c.href ? (
            <Link href={c.href as any} style={{ ...base, color: colors.gray, paddingVertical: 4 }}>{c.label}</Link>
          ) : (
            <Text {...({ 'aria-current': 'page' } as any)} style={{ ...base, color: colors.accent, paddingVertical: 4 }}>{c.label}</Text>
          )}
        </React.Fragment>
      ))}
    </View>
  )
}
