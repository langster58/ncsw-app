import React, { useMemo, useState } from 'react'
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import Head from 'expo-router/head'
import { Link, useLocalSearchParams } from 'expo-router'
import { Container, Heading, SpecStrip, colors, fonts, fluid, useFluidPx, type SpecCell } from '@/ui'
import { SiteNav } from '@/components/SiteNav'
import { Footer } from '@/components/Footer'
import { Breadcrumb } from '@/components/Breadcrumb'
import { StudioStart } from '@/components/StudioStart'
import { CarPhoto } from '@/components/CarPhoto'
import { useCarRows, useMounted } from '@/lib/use-car'
import {
  bodyOptions, cabOptions, displayTrim, factorySystemLabels, readAnswers, trimHref, trimOptions, vehicleHref,
  type Vehicle,
} from '@/lib/packages'

// VEHICLE page: /vehicle?year=&make=&model=
// Second step of Home / Vehicle / Trim / System (Brett, 2026-12-12): what we know
// about the car, and its trims to choose from. Everything else the car needs
// asked comes on the trim page.

const outerStyle: any = Platform.OS === 'web'
  ? { height: '100dvh', flexDirection: 'column' }
  : { flex: 1, flexDirection: 'column' }

const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))]

/** What is the same or varies across the car's rows. A fact we do not hold is left out. */
function carFacts(rows: Vehicle[]): SpecCell[] {
  const cells: SpecCell[] = []
  const bodies = bodyOptions(rows, {})
  if (bodies.length && bodies.join() !== 'Truck') cells.push({ label: bodies.length > 1 ? 'Body styles' : 'Body style', value: bodies.join(', ') })
  const cabs = cabOptions(rows, {})
  if (cabs.length) cells.push({ label: cabs.length > 1 ? 'Cabs' : 'Cab', value: cabs.join(', ') })
  const cargo = rows.map((r) => Number(r.luggage_volume_cuft)).filter((x) => x > 0)
  if (cargo.length) {
    const lo = Math.min(...cargo), hi = Math.max(...cargo)
    cells.push({ label: 'Cargo space', value: lo === hi ? `${lo} ft³` : `${lo} to ${hi} ft³` })
  }
  const audio = uniq(rows.flatMap(factorySystemLabels))
  if (audio.length) cells.push({ label: audio.length > 1 ? 'Factory audio systems' : 'Factory audio system', value: audio.join(', ') })
  return cells
}

export default function VehicleScreen() {
  const mounted = useMounted()
  const params = useLocalSearchParams()
  const a = readAnswers(mounted ? params : {})
  const { rows, error, loading } = useCarRows(a.year, a.make, a.model)
  const name = [a.year, a.make, a.model].filter(Boolean).join(' ')
  const trims = useMemo(() => trimOptions(rows, {}), [rows])
  const facts = useMemo(() => carFacts(rows), [rows])
  const gap = useFluidPx(fluid(28, 20))
  const padY = useFluidPx(fluid(56, 32))
  const text = { fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.gray } as const

  // Under each trim, only what tells it apart: its series, bodies and cabs.
  const under = (trim: string) => {
    const mine = rows.filter((r) => displayTrim(r) === trim)
    const bodies = bodyOptions(rows, {}).length > 1 ? bodyOptions(mine, {}) : []
    return [...uniq(mine.map((r) => r.series)), ...bodies, ...cabOptions(mine, {})].join(', ')
  }

  return (
    <>
      <Head>
        <title>{`${name || 'Your car'} — North Coast Soundworks`}</title>
        <meta name="description" content={name ? `Sound systems designed for the ${name}. Choose your trim.` : 'Choose your car to see the sound systems designed for it.'} />
      </Head>
      <View style={outerStyle}>
        <SiteNav />
        <ScrollView style={{ flex: 1, backgroundColor: colors.white }} contentContainerStyle={{ flexGrow: 1 }}>
          <Container>
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: name || 'Your car' }]} />
            <View style={{ paddingVertical: padY, gap } as any}>
              {!mounted || loading ? (
                <ActivityIndicator color={colors.ink} />
              ) : error ? (
                <Text style={text}>We could not load this car. Please try again.</Text>
              ) : !rows.length ? (
                <>
                  <Heading level="h2" as={1}>{name ? `We don’t have the ${name}.` : 'Pick your car to see its systems.'}</Heading>
                  <Link href={'/#find' as any} style={{ ...text, color: colors.accent, textDecorationLine: 'underline' }}>Find your car</Link>
                </>
              ) : (
                <>
                  <Heading level="h2" as={1}>{name}</Heading>
                  <CarPhoto make={rows[0]?.make} model={rows[0]?.model} alt={name} />
                  {facts.length ? <SpecStrip cells={facts} /> : null}
                  <StudioStart vehicle={rows[0] ? [rows[0].year, rows[0].make, rows[0].model].join(' ') : ''} />
                  {trims.length > 1 ? (
                    <View style={{ gap: 14 }}>
                      <Heading level="h3" as={2}>Which trim is yours?</Heading>
                      <View style={{ borderTopWidth: 1, borderTopColor: colors.tableLineStrong }}>
                        {trims.map((t) => (
                          <TrimRow key={t} trim={t} detail={under(t)} picked={t === a.trim} href={trimHref({ ...a, trim: t })} />
                        ))}
                      </View>
                    </View>
                  ) : (
                    <View style={{ borderTopWidth: 1, borderTopColor: colors.tableLineStrong }}>
                      <TrimRow trim={trims[0] ? `${trims[0]}: see systems` : 'See systems for this car'} detail="" picked={false} href={trimHref({ ...a, trim: trims[0] ?? '' })} />
                    </View>
                  )}
                </>
              )}
            </View>
          </Container>
          <Footer />
        </ScrollView>
      </View>
    </>
  )
}

/** One trim, the whole line a link. */
function TrimRow({ trim, detail, picked, href }: { trim: string; detail: string; picked: boolean; href: string }) {
  const [hovered, setHovered] = useState(false)
  // The look sits on the View inside: a style function on a Pressable is lost under Link asChild.
  return (
    <Link href={href as any} asChild>
      <Pressable onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}>
        <View
          style={{
            flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16,
            minHeight: 56, paddingVertical: 14, paddingHorizontal: 12,
            borderBottomWidth: 1, borderBottomColor: colors.tableLine,
            backgroundColor: hovered || picked ? colors.accentSoft : 'transparent',
          }}
        >
          <View style={{ flexShrink: 1, gap: 2 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.ink }}>{trim}</Text>
            {detail ? <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.gray }}>{detail}</Text> : null}
          </View>
          <Text aria-hidden style={{ fontFamily: fonts.body, fontSize: 18, color: colors.accent }}>→</Text>
        </View>
      </Pressable>
    </Link>
  )
}
