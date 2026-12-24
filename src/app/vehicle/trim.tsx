import {InstallationFilters} from '@/components/InstallationFilters'
import {settings,parseFilters,filterQuery} from '@/lib/builder'
import React, { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import Head from 'expo-router/head'
import { Link, router, useLocalSearchParams } from 'expo-router'
import {
  Card, Container, Dropdown, Eyebrow, Heading, Metaline, Modal,
  colors, fonts, fluid, useFluidPx,
} from '@/ui'
import { StudioStart } from '@/components/StudioStart'
import { CarPhoto } from '@/components/CarPhoto'
import { SiteNav } from '@/components/SiteNav'
import { Footer } from '@/components/Footer'
import { Breadcrumb } from '@/components/Breadcrumb'
import { useCarRows, useMounted } from '@/lib/use-car'
import {
  PLAIN_SERIES,
  SYSTEM_COPY,
  systemBlurb,
  bodyOptions,
  cabOptions,
  engineLabel,
  engineOptions,
  factoryOverview,
  factorySystemName,
  fetchAudioOptions,
  fetchDspPrices,
  fetchHeadUnitOptions,
  fetchPackagesForVehicle,fetchDspRows,dspWorksWith,needsHelix,playsThroughFactory,factoryFullRange,sourceKind,
  fetchSystemFit,
  installedForSystem,
  narrowVehicleRows,
  powertrainLabel,
  readAnswers,
  tweeterAnswer,
  seriesOptions,
  trimOptions,
  trimStepName,
  vehicleHref,
  vehicleName,
  vehicleVariant,
  type AudioOption,
  type HeadUnitOption,
  type PackageSummary,
  type SystemFit,
  type Vehicle,
} from '@/lib/packages'
import { productPhotoSrcs, standInPhoto } from '@/lib/media'

// TRIM page: /vehicle/trim?year=&make=&model=&trim=&...
// Third step of Home / Vehicle / Trim / System (Brett, 2026-12-12). It asks what
// the trim leaves open for this car (series, body, doors, cab, engine, factory
// audio system, whether the rear seat folds), says what the factory audio means,
// and lists the systems that fit. Only the questions this car needs are shown.
//
// The address is the only record of the answers: a pick is written to it and
// read back from it, and it counts only while it is one of the choices offered.
// So changing an early answer drops a later one that no longer applies.

const IS_WEB = Platform.OS === 'web'
const outerStyle: any = IS_WEB
  ? { height: '100dvh', flexDirection: 'column' }
  : { flex: 1, flexDirection: 'column' }

const ALIGNMENT_LABEL: Record<string, string> = {
  sealed: 'sealed box', ported: 'ported box', trunk_ib: 'infinite baffle', true_ib: 'infinite baffle',
}

// A small square photo of one part on a system card: its own photo, else a
// photo of the same kind of part (lib/media), else nothing.
function CardPhoto({ role, slug, name }: { role: string; slug: string; name: string }) {
  const srcs = [...productPhotoSrcs(slug), ...(standInPhoto(role) ? [standInPhoto(role) as string] : [])]
  const [tries, setTries] = useState(0)
  if (!IS_WEB || !srcs[tries]) return null
  return (
    <View style={{ width: 88, height: 88, borderRadius: 6, overflow: 'hidden', backgroundColor: '#111' }}>
      {React.createElement('img', {
        src: srcs[tries],
        alt: name,
        title: name,
        onError: () => setTries((n) => n + 1),
        style: { display: 'block', width: '100%', height: '100%', objectFit: 'cover' },
      })}
    </View>
  )
}

type Question = { key: string; label: string; value: string; options: { label: string; value: string }[] }

export default function TrimScreen() {
  // The page is rendered ahead of time without a query string, and the first
  // render has to match that, so the address is read after the first paint.
  const mounted = useMounted()
  const params = useLocalSearchParams()
  const filters=parseFilters(params.install)
  const filterKey=filterQuery(filters)
  const a = readAnswers(mounted ? params : {})
  const { rows: allRows, error: carError, loading: carLoading } = useCarRows(a.year, a.make, a.model)

  // ---- trim, then what it leaves open ---------------------------------------
  const trims = useMemo(() => trimOptions(allRows, {}), [allRows])
  const trim = trims.length === 1 ? trims[0] : trims.includes(a.trim ?? '') ? (a.trim as string) : ''
  const trimOpen = trims.length > 1 && !trim

  const { questions, vehicle } = useMemo(() => {
    const qs: Question[] = []
    let rows: Vehicle[] = trimOpen ? [] : narrowVehicleRows(allRows, { trim: trim || undefined })
    // Ask one question when the rows left still differ on it; stop at the first
    // one not answered yet, since the next question depends on it.
    const ask = (key: string, label: string, options: { label: string; value: string }[], asked: string | undefined, keep: (r: Vehicle, v: string) => boolean) => {
      if (!rows.length || options.length < 2) return
      const value = options.some((o) => o.value === asked) ? (asked as string) : ''
      qs.push({ key, label, value, options })
      rows = value ? rows.filter((r) => keep(r, value)) : []
    }
    const plain = (xs: string[]) => xs.map((x) => ({ label: x, value: x }))
    const series = seriesOptions(rows)
    // the plain model sold beside a named series (F-250 and F-250 Super Duty)
    const withPlain = series.length && rows.some((r) => !r.series) ? [{ label: rows[0].model, value: PLAIN_SERIES }, ...plain(series)] : plain(series)
    ask('series', 'Series', withPlain, a.series, (r, v) => (v === PLAIN_SERIES ? !r.series : r.series === v))
    ask('body', 'Body style', plain(bodyOptions(rows, {})), a.body, (r, v) => r.body_style === v)
    ask('cab', 'Cab', plain(cabOptions(rows, {})), a.cab, (r, v) => r.cab_type_name === v)
    ask('engine', 'Engine', engineOptions(rows, {}).map((e) => ({ label: engineLabel(e), value: e })), a.engine, (r, v) => engineOptions([r], {})[0] === v)
    const doors = [...new Set(rows.map((r) => r.doors).filter((x) => x != null).map(String))].sort()
    ask('doors', 'Doors', doors.map((x) => ({ label: `${x} doors`, value: x })), a.doors, (r, v) => String(r.doors) === v)
    return { questions: qs, vehicle: rows[0] ?? null }
  }, [allRows, trim, trimOpen, a.series, a.body, a.cab, a.engine, a.doors])

  // ---- factory audio ---------------------------------------------------------
  // How THIS car was equipped, which only its owner knows. Asked once the car is
  // settled, and not asked when the car only ever came with one system.
  const carKey = vehicle ? String(vehicle.vehicle_id) : ''
  const [audio, setAudio] = useState<{ key: string; list: AudioOption[] } | null>(null)
  useEffect(() => {
    if (!carKey) return
    let live = true
    fetchAudioOptions(carKey)
      .then((list) => { if (live) setAudio({ key: carKey, list }) })
      .catch(() => { if (live) setAudio({ key: carKey, list: [] }) })
    return () => { live = false }
  }, [carKey])
  const audioKnown = !!carKey && audio?.key === carKey
  const audioOpts = audioKnown ? audio.list : []
  const needAudio = audioOpts.length > 1
  const chosenAudio = needAudio ? audioOpts.find((o) => o.fit?.id && o.fit.id === a.sys) ?? null : audioOpts[0] ?? null
  const [helpFor, setHelpFor] = useState('')
  const helpOpen = helpFor === carKey && carKey !== ''

  // When the choices cannot be read, a car that only ever had one system answers from that system.
  const singleSystemId = audioKnown && !audioOpts.length && vehicle?.factory_audio_system && !(vehicle.branded_system_name ?? '').includes('|')
    ? vehicle.factory_audio_system
    : ''
  const [sysFit, setSysFit] = useState<{ key: string; fit: SystemFit | null } | null>(null)
  useEffect(() => {
    if (!singleSystemId) return
    let live = true
    fetchSystemFit(singleSystemId)
      .then((fit) => { if (live) setSysFit({ key: singleSystemId, fit }) })
      .catch(() => { if (live) setSysFit({ key: singleSystemId, fit: null }) })
    return () => { live = false }
  }, [singleSystemId])
  const fit: SystemFit | null = chosenAudio?.fit ?? (singleSystemId && sysFit?.key === singleSystemId ? sysFit.fit : null)
  const [dspPrices, setDspPrices] = useState<Record<string, number>>({})
  useEffect(() => {
    let live = true
    fetchDspPrices().then((p) => { if (live) setDspPrices(p) }).catch(() => {})
    return () => { live = false }
  }, [])

  // ---- rear seat -------------------------------------------------------------
  // Where a folding rear seat was an option on the trim, only the owner knows
  // whether theirs folds, and that decides how the bass can go in the trunk.
  const needSeat = !!vehicle && vehicle.vehicle_category === 'trunk' && vehicle.body_style !== 'Convertible'
    && vehicle.rear_seat_fold === 'varies'
  const seat = needSeat && (a.seat === 'folds' || a.seat === 'fixed') ? a.seat : ''
  // ---- factory tweeters --------------------------------------------------------
  // Where tweeters came with an option inside the trim (GM trucks 1999–2006), only
  // the owner knows whether theirs has them, and that decides the budget versions.
  const needTweeter = vehicle?.factory_tweeter === 'varies'
  const tw = tweeterAnswer(vehicle, a.tw)
  const carForFit = useMemo(
    () => (vehicle ? { ...vehicle, ...(seat ? { rear_seat_fold: seat } : {}), ...(tw ? { factory_tweeter: tw } : {}) } : vehicle),
    [vehicle, seat, tw],
  )

  // ---- the systems that fit --------------------------------------------------
  // The answer is held against the request it belongs to, so a slow reply for a
  // car already moved on from is ignored.
  const answered = !!vehicle && audioKnown && (!needAudio || !!chosenAudio) && (!needSeat || !!seat) && (!needTweeter || !!tw)
  const reqKey = vehicle && answered && !vehicle.substage_not_offered ? [carKey, seat, tw,filterKey,fit?.id].join('|') : ''
  const [result, setResult] = useState<{ key: string; list: PackageSummary[] | 'error'; headUnits: HeadUnitOption[] | null } | null>(null)
  useEffect(() => {
    if (!reqKey || !carForFit) return
    let live = true
    settings().then(profiles=>fetchPackagesForVehicle({...carForFit,installation:{filters,profiles}}))
      .then(async (list) => {
        // what can replace the factory head unit, for "Your factory audio"; every system offers the same ones
        const headUnits = list.length ? await fetchHeadUnitOptions(carForFit, list[0].sku).catch(() => null) : null
        const processors = await fetchDspRows()
        if(list.length&&(!headUnits?.length||!processors.length))throw Error('Compatibility unavailable')
        const valid = new Set(processors.filter(d => headUnits?.some(h => !playsThroughFactory(fit,sourceKind(h))&&dspWorksWith(d,sourceKind(h),factoryFullRange(carForFit,fit),fit?.has_sub??null,needsHelix(fit)))).map(d=>d.slug))
        if (live) setResult({ key: reqKey, list:list.filter(x=>x.price_installed!=null&&x.dsp_id&&valid.has(x.dsp_id)), headUnits })
      })
      .catch(() => { if (live) setResult({ key: reqKey, list: 'error', headUnits: null }) })
    return () => { live = false }
  }, [reqKey, carForFit])
  const got = reqKey && result?.key === reqKey ? result : null
  const items = got && got.list !== 'error' ? got.list : null

  // One card per system: its lowest installed price for this car, the variant
  // that price belongs to (the card opens it), and how many choices it holds.
  const systems = useMemo(() => {
    const by = new Map<number | null, PackageSummary[]>()
    for (const p of items ?? []) {
      const k = p.system ?? null
      by.set(k, [...(by.get(k) ?? []), p])
    }
    const price = (p: PackageSummary) => Number(installedForSystem(p, fit, dspPrices) ?? p.price_installed ?? Infinity)
    return [...by.entries()].map(([system, list]) => {
      const cheapest = list.reduce((a, b) => (price(b) < price(a) ? b : a))
      const basses = [...new Set(list.map((p) =>
        `${p.bass_name ?? ''}${p.bass_alignment && ALIGNMENT_LABEL[p.bass_alignment] ? `, ${ALIGNMENT_LABEL[p.bass_alignment]}` : ''}`))]
      return {
        system, cheapest, from: price(cheapest), basses,
        fronts: new Set(list.map((p) => p.front_set)).size,
        frontSubs: new Set(list.map((p) => p.front_sub_name).filter(Boolean)).size,
        dsps: new Set(list.map((p) => p.dsp_name)).size,
      }
    }).sort((a, b) => a.from - b.from)
  }, [items, fit, dspPrices])

  const overview = got?.headUnits ? factoryOverview(fit, got.headUnits, vehicle?.head_unit_type) : null

  const gap = useFluidPx(fluid(20, 14))
  const padY = useFluidPx(fluid(56, 32))

  // ---- names -----------------------------------------------------------------
  const carName = [a.year, a.make, a.model].filter(Boolean).join(' ')
  const fullName = vehicle ? vehicleName(vehicle) : carName
  const variant = vehicle
    ? [vehicleVariant(vehicle), vehicle.powertrain && vehicle.powertrain !== 'ICE' ? powertrainLabel(vehicle.powertrain) : ''].filter(Boolean).join(', ')
    : trim
  const audioName = chosenAudio ? factorySystemName(chosenAudio.system_name || chosenAudio.label) : ''
  const trimCrumb = trimStepName(variant, audioName)

  const pick = (key: string, value: string) => router.setParams({ [key]: value } as any)
  const seatQ: Question[] = [
    ...(needSeat ? [{ key: 'seat', label: 'Does your rear seat fold down?', value: seat, options: [{ label: 'Yes, it folds down', value: 'folds' }, { label: 'No, it doesn’t fold', value: 'fixed' }] }] : []),
    ...(needTweeter ? [{ key: 'tw', label: 'Does your truck have tweeters (small speakers) up high in the front doors?', value: tw, options: [{ label: 'Yes, it has door tweeters', value: 'door' }, { label: 'No tweeters', value: 'none' }] }] : []),
  ]
  const field = (q: Question) => (
    <View key={q.key} style={{ minWidth: 220, flexGrow: 1, maxWidth: 420 }}>
      <Dropdown label={q.label} value={q.value} options={q.options} onChange={(v) => pick(q.key, v)} placeholder="Select" />
    </View>
  )
  const note = (text: string) => (
    <Card>
      <Card.Body><Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.gray }}>{text}</Text></Card.Body>
    </Card>
  )
  const unanswered = questions.find((q) => !q.value)

  return (
    <>
      <Head>
        <title>{`${[fullName, variant].filter(Boolean).join(' ') || 'Your car'} — North Coast Soundworks`}</title>
        <meta name="description" content="The sound systems designed for your exact car, with installed prices." />
      </Head>
      <View style={outerStyle}>
        <SiteNav />
        <ScrollView style={{ flex: 1, backgroundColor: colors.white }} contentContainerStyle={{ flexGrow: 1 }}>
          <Container>
            <Breadcrumb items={[{ label: 'Home', href: '/' }, ...(carName ? [{ label: carName, href: vehicleHref(a) }] : []), { label: trimCrumb }]} />
            <View style={{ paddingVertical: padY, gap } as any}>
              {!mounted || carLoading ? (
                <ActivityIndicator color={colors.ink} />
              ) : carError ? (
                note('We could not load this car. Please try again.')
              ) : !allRows.length || trimOpen ? (
                <View style={{ gap }}>
                  <Heading level="h2" as={1}>{allRows.length ? `Which ${carName} is yours?` : 'Pick your car to see its systems.'}</Heading>
                  <Link href={(allRows.length ? vehicleHref(a) : '/#find') as any} style={{ fontFamily: fonts.body, fontSize: 15, color: colors.accent, textDecorationLine: 'underline' }}>
                    {allRows.length ? 'Choose your trim' : 'Find your car'}
                  </Link>
                </View>
              ) : (
                <>
                  <View style={{ gap: 4 }}>
                    <Heading level="h2" as={1}>{fullName}</Heading>
                    {variant ? <Heading level="h2" as={2}>{variant}</Heading> : null}
                    <CarPhoto make={vehicle?.make ?? a.make} model={vehicle?.model ?? a.model} alt={fullName} />
                  </View>

                  <StudioStart vehicle={vehicle ? (String(vehicle.vehicle_id) === '11692' ? '2025 Chevrolet Silverado 1500 RST Crew Cab' : [fullName, vehicleVariant(vehicle)].filter(Boolean).join(' ')) : [allRows[0].year, allRows[0].make, allRows[0].model].join(' ')} />
                  {questions.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, zIndex: 30 }}>{questions.map(field)}</View>
                  ) : null}

                  {needAudio ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap, zIndex: 25 }}>
                      {field({
                        key: 'sys', label: 'Factory audio system', value: chosenAudio?.fit?.id ?? '',
                        options: audioOpts.filter((o) => o.fit?.id).map((o) => ({ label: o.label, value: o.fit?.id as string })),
                      })}
                      <Pressable
                        onPress={() => setHelpFor(carKey)}
                        accessibilityRole="button"
                        accessibilityLabel="How do I tell which factory audio system I have?"
                        style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 }}
                      >
                        <Text style={{ fontFamily: fonts.body, fontSize: 15, color: colors.accent }}>?</Text>
                        <Text style={{ fontFamily: fonts.body, fontSize: 15, color: colors.accent, textDecorationLine: 'underline' }}>
                          How do I tell?
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {seatQ.length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, zIndex: 24 }}>{seatQ.map(field)}</View>
                  ) : null}

                  <Modal open={helpOpen} onClose={() => setHelpFor('')} title="Which factory audio system is in your car?">
                    <Modal.Body>
                      <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.gray, marginBottom: 18 }}>
                        {fullName ? `A ${fullName} could be ordered with more than one factory system, and they are not interchangeable. Find yours below, then choose it above.` : ''}
                      </Text>
                      {audioOpts.map((o) => (
                        <View key={o.label} style={{ marginBottom: 20 }}>
                          <Text style={{ fontFamily: fonts.display, fontSize: 16, color: colors.ink, marginBottom: 6 }}>
                            {o.label}
                          </Text>
                          <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.gray }}>
                            {o.picker_help ?? 'Look for the system name on the speaker grilles, and on the face of the head unit. If there is no name anywhere, the car has the standard system.'}
                          </Text>
                        </View>
                      ))}
                    </Modal.Body>
                  </Modal>

                  {chosenAudio?.overview_sentence ? (
                    <View style={{ gap: 10 }}>
                      <Eyebrow>Your factory audio</Eyebrow>
                      <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.ink, maxWidth: 720 } as any}>{chosenAudio.overview_sentence}</Text>
                      {chosenAudio.overview_facts ? <Metaline items={chosenAudio.overview_facts.split(' · ')} /> : null}
                    </View>
                  ) : overview ? (
                    <View style={{ gap: 10 }}>
                      <Eyebrow>Your factory audio</Eyebrow>
                      {overview.map((t, i) => (
                        <Text key={i} style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.ink, maxWidth: 720 } as any}>{t}</Text>
                      ))}
                    </View>
                  ) : null}

                  {answered && vehicle && !vehicle.substage_not_offered ? <InstallationFilters filters={filters} onChange={next=>router.setParams({install:next.join(',')} as any)}/> : null}
                  {unanswered || !vehicle ? (
                    <Metaline items={['Answer the questions above to see the systems for your car.']} />
                  ) : vehicle.substage_not_offered ? (
                    <Card>
                      <Card.Body gap={8}>
                        <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.ink }}>
                          We don’t install substages in the {fullName}.
                        </Text>
                        <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.gray }}>
                          {vehicle.substage_not_offered_reason ??
                            'There is no space in this truck for a full-frame subwoofer enclosure, and we do not sell shallow-driver stages.'}
                        </Text>
                      </Card.Body>
                    </Card>
                  ) : needAudio && !chosenAudio ? (
                    note(`Choose your factory audio system above to see the systems for your ${fullName}.`)
                  ) : needSeat && !seat ? (
                    note(`Tell us whether your rear seat folds down to see the systems for your ${fullName}.`)
                  ) : needTweeter && !tw ? (
                    note(`Tell us whether your truck has tweeters in the front doors to see the systems for your ${fullName}.`)
                  ) : !got ? (
                    <ActivityIndicator color={colors.ink} />
                  ) : got.list === 'error' ? (
                    note('We could not load the systems. Please try again.')
                  ) : !systems.length && filters.length ? (
                    note('No confirmed installation matches all these choices. Clear a filter or ask us to check the car.')
                  ) : systems.length ? (
                    <View style={{ gap }}>
                      <Eyebrow>Systems for this car</Eyebrow>
                      {systems.map((g) => {
                        const copy = g.system != null ? SYSTEM_COPY[g.system] : undefined
                        const p = g.cheapest
                        const counts = [
                          g.fronts > 1 ? `${g.fronts} front speaker choices` : null,
                          g.frontSubs > 1 ? `${g.frontSubs} front sub choices` : null,
                          g.basses.length > 1 ? `${g.basses.length} bass choices` : null,
                          g.dsps > 1 ? `${g.dsps} DSP choices` : null,
                        ].filter(Boolean) as string[]
                        return (
                          <Link
                            key={g.system ?? p.id}
                            href={`/packages/detail?sku=${encodeURIComponent(p.sku ?? String(p.id))}&vid=${encodeURIComponent(vehicle.vehicle_id)}${fit?.id ? `&sys=${encodeURIComponent(fit.id)}` : ''}${seat ? `&seat=${seat}` : ''}${tw ? `&tw=${tw}` : ''}${filterKey}` as any}
                            asChild
                          >
                            <Pressable>
                              <Card>
                                <Card.Body gap={8}>
                                  {p.photos?.length ? (
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                      {p.photos.map((ph) => <CardPhoto key={`${ph.role}/${ph.slug}`} {...ph} />)}
                                    </View>
                                  ) : null}
                                  <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.ink }}>
                                    {copy?.name ?? `System ${g.system ?? ''}`}
                                  </Text>
                                  <Metaline items={[Number.isFinite(g.from) ? `from $${g.from.toLocaleString()} installed` : 'Installed price coming soon', ...counts]} />
                                  {copy ? (
                                    <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.gray }}>{systemBlurb(g.system, vehicle?.vehicle_category) ?? copy.blurb}</Text>
                                  ) : null}
                                  <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.gray }}>
                                    Bass: {g.basses.join('; ')}
                                  </Text>
                                </Card.Body>
                              </Card>
                            </Pressable>
                          </Link>
                        )
                      })}
                    </View>
                  ) : (
                    <Card>
                      <Card.Body gap={8}>
                        <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.ink }}>
                          Systems for the {fullName} are being engineered.
                        </Text>
                        <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.gray }}>
                          Every system is designed against this vehicle’s factory speaker locations and cargo
                          dimensions. Check back soon.
                        </Text>
                      </Card.Body>
                    </Card>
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
