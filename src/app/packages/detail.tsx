import {BuildComparison} from '@/components/BuildComparison'
import {settings,parseFilters,filterQuery} from '@/lib/builder'
import { FabricationGallery } from '@/components/FabricationGallery'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Platform, ScrollView, Text, View } from 'react-native'
import { useViewport } from '@/ui/viewport'
import Head from 'expo-router/head'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Button,
  Container,
  Eyebrow,
  FilterChipGroup,
  Heading,
  Lead,
  Link,
  FullWidthCopyContext,
  Metaline,
  PriceSummary,
  SpecStrip,
  type SpecCell,
  colors,
  fonts,
  type,
  useFluidPx,
} from '@/ui'
import { SiteNav, type NavLinkItem } from '@/components/SiteNav'
import { Footer } from '@/components/Footer'
import { Breadcrumb } from '@/components/Breadcrumb'
import { Band, PdpSection, PhotoSlot, SysRow, useVal } from '@/components/PdpBlocks'
import {
  type PackageSummary,

  fetchInstallationRows,
  fetchPackageBySku,
  fetchInstallOptions,
  fetchBoxOptions,
  type BoxOption,
  type InstallOption,
  fetchTweeterOptions,
  type TweeterOption,
  fetchSystemChoices,
  type SystemChoice,
  type AmpJob,
  matchAmp,
  fetchHeadUnitOptions,
  type HeadUnitOption,
  factoryFullRange,
  dspWorksWith,
  fetchDspRows,
  type DspRow,
  fetchAccessoryPrices,
  type SystemFit,
  fetchSystemFit,
  fetchPackageComponents,
  fetchVehicleById,
  fetchAudioOptions,
  SYSTEM_COPY,
  answersFor,
  tweeterAnswer,
  trimHref,
  trimStepName,
  vehicleHref,
  factorySystemName,
  headUnitNote,
  needsHelix,
  sourceKind,
  playsThroughFactory,
  fetchPackagesForVehicle,
  type InstallationRow,
  type PackageDetail,
  type ResolvedComponent,
  type VehicleDetail,
  powertrainLabel,
  vehicleName as formatVehicleName,
  vehicleVariant,
  boxOptionPrice,
} from '@/lib/packages'
import { installArt, productPhotoSrcs, standInPhoto } from '@/lib/media'

// The WIRED product-detail page: /packages/detail?sku=...&vid=...
// Renders a real package row — component slots resolved to their product
// collections, prices from the package's computed ledger, vehicle blocks from
// the vehicle row. The /pdp route remains the design comp; this page is the
// template fed by data. Copy here is generated at the grain the data supports
// (package template + vehicle-generated lines); platform-grain paragraphs
// (factory_integration) join when that wiring lands.

const NAV_LINKS: NavLinkItem[] = [
  ['Packages', '/packages'],
  ['Subwoofers', '/methodology/subwoofers'],
  ['Install Types', '/'],
  ['Editorial', '/'],
  ['About', '/'],
  ['Location', '/#location'],
]
const PHONE = '(216) 555-0114'
const IS_WEB = Platform.OS === 'web'
const outerStyle: any = IS_WEB
  ? { height: '100dvh', flexDirection: 'column' }
  : { flex: 1, flexDirection: 'column' }

const ALIGNMENT_LABEL: Record<string, string> = {
  sealed: 'sealed box', ported: 'ported box', trunk_ib: 'infinite baffle', true_ib: 'infinite baffle',
}

function money(v: number | string | null | undefined): string {
  if (v == null) return ''
  return `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// Product photo. Tries the part's own photos in turn (lib/media), then a photo
// of the same kind of part marked "Representative photo", then the
// pending-photo slot.
function SafeMedia({ srcs, standIn, alt }: { srcs: string[]; standIn?: string | null; alt: string }) {
  const all = standIn ? [...srcs, standIn] : srcs
  const [tries, setTries] = useState(0)
  const src = all[tries]
  const setFailed = () => setTries((n) => n + 1)
  if (!src || !IS_WEB) return <PhotoSlot label={'Product photo\npending'} />
  const representative = !!standIn && tries >= srcs.length
  return (
    <View
      style={{
        aspectRatio: 4 / 3,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 8,
        backgroundColor: colors.figBg,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {React.createElement('img', {
        src,
        alt,
        onError: setFailed,
        style: { display: 'block', width: '100%', height: '100%', objectFit: 'cover' },
      })}
      {representative ? (
        <View style={{ position: 'absolute', left: 8, bottom: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3 }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 11, color: '#fff' }}>Representative photo</Text>
        </View>
      ) : null}
    </View>
  )
}

// Line drawing of the chosen installation, under its choice row.
function InstallArt({ slug, title }: { slug: string | null | undefined; title: string }) {
  const src = installArt(slug)
  if (!src || !IS_WEB) return null
  return (
    <View style={{ maxWidth: 520, aspectRatio: 1168 / 880, borderWidth: 1, borderColor: colors.line, borderRadius: 8, overflow: 'hidden', backgroundColor: '#fff', marginTop: 4, marginBottom: 12 }}>
      {React.createElement('img', {
        src,
        alt: title,
        style: { display: 'block', width: '100%', height: '100%', objectFit: 'contain' },
      })}
    </View>
  )
}

function componentTitle(c: ResolvedComponent): string {
  if (c.row?.brand || c.row?.model) return [c.row?.brand, c.row?.model].filter(Boolean).join(' ')
  return c.row?.name ?? c.slug
}

function componentMeta(c: ResolvedComponent): string[] {
  const bits: string[] = [c.role]
  if (c.qty > 1) bits.push(`×${c.qty}`)
  if (c.row?.rms_watts) bits.push(`${c.row.rms_watts} W RMS`)
  if (c.row?.rms_power) bits.push(`${c.row.rms_power} W`)
  if (c.row?.channels) bits.push(`${c.row.channels}-channel`)
  // 'Not published' = the maker publishes no figure; some stored values already carry their unit.
  const snr = c.row?.snr == null ? '' : String(c.row.snr).trim()
  if (snr && !/^(not published|na)$/i.test(snr)) bits.push(/db/i.test(snr) ? `${snr} SNR` : `${snr} dB SNR`)
  if (c.collection === 'sub_enclosures' && c.row?.volume_cuft) bits.push(`${c.row.volume_cuft} ft³ net`)
  return bits
}

const AMP_PARAM: Record<AmpJob, string> = { door: 'da', front_sub: 'fa', sub: 'sa' }
const AMP_ROLE: Record<AmpJob, string> = { door: 'Front amplification', front_sub: 'Front sub amplification', sub: 'Sub amplification' }

export default function PackageDetailScreen() {
  const params = useLocalSearchParams<{ install?:string; sku?: string; vid?: string; sys?: string; hu?: string; ad?: string; rm?: string; seat?: string; tw?: string; da?: string; fa?: string; sa?: string }>()
  const sku = typeof params.sku === 'string' ? params.sku : ''
  const filters=parseFilters(params.install)
  const filterKey=filterQuery(filters)
  const [referenceRows,setReferenceRows]=useState<PackageSummary[]>([])
  const vid = typeof params.vid === 'string' ? params.vid : ''
  // The car's factory system, when the owner has said which: it decides the DSP.
  const sys = typeof params.sys === 'string' ? params.sys : ''
  // Whether the rear seat folds, when the owner has said (cars where the fold
  // was an option): it decides the trunk installations.
  const seat = params.seat === 'folds' || params.seat === 'fixed' ? params.seat : ''
  // Whether the truck has the optional factory tweeters, where that varied within the trim.
  const twParam = params.tw === 'door' || params.tw === 'none' ? params.tw : ''

  const [pkg, setPkg] = useState<PackageDetail | null>(null)
  const [components, setComponents] = useState<ResolvedComponent[]>([])
  const [vehicle, setVehicle] = useState<VehicleDetail | null>(null)
  const [install, setInstall] = useState<InstallationRow[]>([])
  const [options, setOptions] = useState<InstallOption[]>([])
  // the amp picked for each job, kept while the other choices change; a system that
  // does not offer it uses its standard amp
  const [amps, setAmps] = useState<Record<AmpJob, string>>(() => {
    const at = (x: unknown) => (typeof x === 'string' ? x : '')
    return { door: at(params.da), front_sub: at(params.fa), sub: at(params.sa) }
  })
  const [ampComponents, setAmpComponents] = useState<ResolvedComponent[]>([])
  const [chosen, setChosen] = useState('')
  const [boxOptions, setBoxOptions] = useState<BoxOption[]>([])
  const [material, setMaterial] = useState('')
  const [finish, setFinish] = useState('')
  const [tweeterOpts, setTweeterOpts] = useState<TweeterOption[]>([])
  const [tweeterChosen, setTweeterChosen] = useState('')
  const [allChoices, setChoices] = useState<{ front: SystemChoice[]; frontSub: SystemChoice[]; bass: SystemChoice[]; dsp: (SystemChoice & { dsp: string | null })[] }>({ front: [], frontSub: [], bass: [], dsp: [] })
  const [huOpts, setHuOpts] = useState<HeadUnitOption[]>([])
  const [hu, setHu] = useState(typeof params.hu === 'string' ? params.hu : 'factory')
  const [adapter, setAdapter] = useState(typeof params.ad === 'string' ? params.ad : '')
  const [dspRows, setDspRows] = useState<DspRow[]>([])
  const [accPrices, setAccPrices] = useState<Record<string, { name: string; price: number }>>({})
  const [upgradeRemote, setUpgradeRemote] = useState(params.rm === 'upgrade')
  const [sysFit, setSysFit] = useState<SystemFit | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'nocar' | 'question' | 'notoffered' | 'error'>('loading')

  // Navigating from one package to another restarts the load. Adjusted during
  // render rather than set inside the effect, so the previous package's content
  // is never committed under the new URL. The first render deliberately does not
  // fire: it has to match the statically rendered HTML, which has no query string.
  const reqKey = `${sku}|${vid}|${sys}|${seat}|${twParam}|${filterKey}`
  const [seenKey, setSeenKey] = useState(reqKey)
  if (seenKey !== reqKey) {
    setSeenKey(reqKey)
    setState(sku ? 'loading' : 'missing')
  }

  useEffect(() => {
    // That first render is also why "no sku" cannot simply be derived: the server
    // would paint "missing" for every URL. On mount it is deferred instead.
    if (!sku) { const t = setTimeout(() => setState('missing'), 0); return () => clearTimeout(t) }
    let live = true
    Promise.all([
      fetchPackageBySku(sku),
      settings(),
      // only a whole number can be a car; anything else in the address is no car
      /^\d{1,9}$/.test(vid) ? fetchVehicleById(vid) : Promise.resolve(null),
      fetchInstallationRows().catch(() => []),
    ])
      .then(async ([found, profiles, v0, inst]) => {
        if (!live) return
        setPkg(null); setVehicle(v0)
        const v1 = v0 && seat && v0.rear_seat_fold === 'varies' ? { ...v0, rear_seat_fold: seat } : v0
        const v = v1 ? { ...v1, ...(tweeterAnswer(v1,twParam)?{factory_tweeter:twParam}:{}),installation:{filters,profiles}} : null
        // The address alone decides nothing (Brett, 2026-11-29): the page shows a
        // system and its price only when the packages page would offer it to this
        // car, with the same questions answered.
        if (!found) { setState('missing'); return }
        if (!v) { setState('nocar'); return }
        if (v.substage_not_offered) { setState('notoffered'); return }
        const audio = await fetchAudioOptions(String(v.vehicle_id))
        if (!live) return
        let fit: SystemFit | null
        if (audio.length > 1) fit = audio.find((o) => o.fit?.id && o.fit.id === sys)?.fit ?? null
        else if (audio.length === 1) fit = audio[0].fit
        else {
          const only = v.factory_audio_system && !(v.branded_system_name ?? '').includes('|') ? v.factory_audio_system : ''
          fit = only ? await fetchSystemFit(only) : null
          if(only&&!fit){setState('error');return}
          if (!live) return
        }
        const seatOpen = v.vehicle_category === 'trunk' && v.body_style !== 'Convertible' && v.rear_seat_fold === 'varies'
        if ((audio.length > 1 && !fit) || seatOpen || v.factory_tweeter === 'varies') { setState('question'); return }
        const offered = await fetchPackagesForVehicle(v)
        if (!live) return
        if (!offered.some((o) => o.sku === sku && o.price_installed != null)) { setState('notoffered'); return }
        const p=found
        const reference=profiles['systems/'+p.system]?.reference
        setReferenceRows(reference ? offered.filter(x=>x.system===p.system&&x.price_installed!=null&&Math.floor((Number(x.sku)-100000)/100)===reference):[])
        setPkg(p); setVehicle(v); setInstall(inst)
        const opts = await fetchInstallOptions(sku, v).catch(() => [] as InstallOption[])
        if (!live) return
        if(!opts.length){setState('notoffered');return}
        setOptions(opts); setChosen(opts[0]?.slug ?? '')
        const tw = await fetchTweeterOptions(v, p.tweeter_mount ?? null).catch(() => [] as TweeterOption[])
        if (!live) return
        if(!p.topology?.startsWith('wideband')&&!tw.length){setState('notoffered');return}
        const mounts=p.topology?.startsWith('wideband')?[]:tw
        setTweeterOpts(mounts); setTweeterChosen(mounts[0]?.slug ?? '')
        const ch = await fetchSystemChoices(sku, v).catch(() => ({ front: [], frontSub: [], bass: [], dsp: [] }))
        if (!live) return
        setChoices(ch)
        const [hus, dr] = await Promise.all([
          fetchHeadUnitOptions(v, sku).catch(() => [] as HeadUnitOption[]),
          fetchDspRows(),
        ])
        if (!live) return
        setHuOpts(hus); setDspRows(dr); setSysFit(fit)
        // No head unit chosen yet: start on the factory radio, unless this
        // variant's DSP cannot take the factory signal; then start on the phone.
        const d = dr.find((x) => x.slug === p.dsp_id)
        const fr = factoryFullRange(v, fit)
        if(!d||!hus.length){setState('error');return}
        const supports=(h:HeadUnitOption)=>!playsThroughFactory(fit,sourceKind(h))&&dspWorksWith(d,sourceKind(h),fr,fit?.has_sub??null,needsHelix(fit))
        const supported=hus.find(h=>h.slug===params.hu&&supports(h))||hus.find(supports)
        if(!supported){setState('notoffered');return}
        setHu(supported.slug)
        setAccPrices(await fetchAccessoryPrices([...new Set(dr.flatMap((x) => [x.remote, x.upgrade_remote, ...(x.phone_adapters ?? [])]).filter((x): x is string => !!x))]).catch(() => ({})))
        if (!live) return
        const bo = await fetchBoxOptions().catch(() => [] as BoxOption[])
        if (!live) return
        setBoxOptions(bo)
        setMaterial(bo.find((b) => b.kind === 'material')?.label ?? '')
        setFinish(bo.find((b) => b.kind === 'finish')?.label ?? '')
        const ampParts = (p.amp_choices ?? []).flatMap((c) => c.options.flatMap((o) => o.parts))
        const [comps, ampComps] = await Promise.all([fetchPackageComponents(p), fetchPackageComponents({ ...p, parts: ampParts })])
        if (!live) return
        setComponents(comps); setAmpComponents(ampComps)
        setState('ready')
      })
      .catch(() => live && setState('error'))
    return () => { live = false }
  }, [sku, vid, sys, seat, twParam,filterKey])

  // All fluid values hoisted here — hooks must never sit inside the
  // conditional branches below (loading/ready changes the hook count).
  const { width } = useViewport()
  const narrow = width <= 900
  const gap = useVal(28, 22)
  const heroTop = useVal(80, 52)
  const priceSize = useFluidPx(type.h4)
  const metaSize = useFluidPx(type.meta)
  const smallSize = useFluidPx(type.small)
  const priceRowTop = useVal(24, 20)
  const stripTop = useVal(40, 30)
  const tableTop = useVal(26, 22)
  const installTop = useVal(120, 70)
  const installRuleGap = useVal(28, 22)
  const ctaTop = useVal(96, 56)
  const ctaPadTop = useVal(40, 34)
  const ctaPadBottom = useVal(48, 40)

  const vehicleName = vehicle ? formatVehicleName(vehicle) : ''
  const title = pkg?.display_name ?? sku
  // the space an infinite baffle sub stage uses as its enclosure (Brett 2026-12-16: never 'no box')
  const ibSpace = /cab|pickup|truck/i.test(String(vehicle?.body_style ?? '')) ? 'cab' : /sedan|coupe|convertible/i.test(String(vehicle?.body_style ?? '')) || !vehicle?.body_style ? 'trunk' : 'cargo area'

  // ---- amps ----------------------------------------------------------------
  const ampPicks = (pkg?.amp_choices ?? []).map((c) => ({ ...c, picked: c.options.find((o) => o.slug === matchAmp(c.options.map((x) => x.slug), amps[c.job])) ?? c.options[0] }))
  // one amp can run the subs as well: then there is no sub amp
  const wholeCar = ampPicks.some((c) => c.picked.wholeCar)
  const ampsTotal = (picks: { job: AmpJob; picked: { price: number; wholeCar?: boolean } }[]) => {
    const whole = picks.some((c) => c.picked.wholeCar)
    return picks.reduce((a, c) => a + (whole && c.job === 'sub' ? 0 : c.picked.price), 0)
  }
  const ampExtra = ampsTotal(ampPicks) - ampPicks.reduce((a, c) => a + c.options[0].price, 0)
  const pickAmp = (job: AmpJob, slug: string) => {
    setAmps((a) => ({ ...a, [job]: slug }))
    router.setParams({ [AMP_PARAM[job]]: slug } as any)
  }
  const isAmp = (c: ResolvedComponent) => c.collection === 'mono_amps' || c.collection === 'multichannel_amps'
  const pickedAmps = ampPicks.filter((c) => !(wholeCar && c.job === 'sub')).flatMap((c) => c.picked.parts.flatMap((x) => {
    const row = ampComponents.find((a) => a.collection === x.part_collection && a.slug === x.part_slug)
    return row ? [{ ...row, qty: x.quantity, role: x.part_slug === c.picked.subAmp ? AMP_ROLE.sub : x.part_slug === c.picked.frontSubAmp ? AMP_ROLE.front_sub : AMP_ROLE[c.job] }] : []
  }))
  // the picked amps stand where the package's own amps were, after the subs
  const firstAmp = components.findIndex(isAmp)
  const withAmps = ampPicks.length && firstAmp >= 0
    ? [...components.slice(0, firstAmp), ...pickedAmps, ...components.slice(firstAmp).filter((c) => !isAmp(c))]
    : components
  const dspRow = (slug: string | null | undefined) => dspRows.find((d) => d.slug === slug)
  const curDsp = dspRow(pkg?.dsp_id)
  // A DSP comes with its `remote`; its `upgrade_remote` takes that one's place for the difference in price.
  const remoteStep = (d: DspRow | undefined) => {
    const from = d?.remote ? accPrices[d.remote] : undefined
    const to = d?.upgrade_remote ? accPrices[d.upgrade_remote] : undefined
    return from && to ? Math.round((to.price - from.price) * 100) / 100 : null
  }
  const remoteExtra = (d: DspRow | undefined) => (upgradeRemote ? remoteStep(d) ?? 0 : 0)
  const upgraded = upgradeRemote && remoteStep(curDsp) != null && curDsp?.upgrade_remote ? { slug: curDsp.upgrade_remote, ...accPrices[curDsp.upgrade_remote] } : null
  const shown = upgraded
    ? withAmps.map((c) => (c.slug === curDsp?.remote ? { ...c, slug: upgraded.slug, row: { ...(c.row ?? {}), ...upgraded } as ResolvedComponent['row'] } : c))
    : withAmps

  const partsBase = pkg?.price_total != null ? Number(pkg.price_total) + ampExtra : null
  const partsN = partsBase != null ? partsBase + remoteExtra(curDsp) : partsBase
  const baseInstallN = pkg?.install_price != null ? Number(pkg.install_price) : null
  const option = options.find((o) => o.slug === chosen) ?? options[0] ?? null
  const materials = boxOptions.filter((b) => b.kind === 'material')
  const finishes = boxOptions.filter((b) => b.kind === 'finish')
  const largeBox = !!option?.largeBox
  const boxExtra = option?.takesBoxOptions
    ? boxOptionPrice(materials.find((m) => m.label === material), largeBox) + boxOptionPrice(finishes.find((f) => f.label === finish), largeBox)
    : 0
  const subStageN = option ? option.price + boxExtra : null
  // under-seat boxes in some trucks are priced as an estimate until the truck is seen (Brett, 2026-12-06)
  const estimateNote = option && /^(underseat|behind-seat)/.test(option.place ?? option.slug) ? vehicle?.substage_estimate_note ?? null : null
  const subStageLabel = option
    ? `Bass installed: ${option.title}${option.takesBoxOptions && material && finish ? ` (${material}, ${finish.toLowerCase()})` : ''}${estimateNote ? ' (inspection required)' : ''}`
    : ''
  // ---- head unit and DSP ---------------------------------------------------
  const huOpt = huOpts.find((o) => o.slug === hu) ?? huOpts[0] ?? null
  const huKind = huOpt?.kind ?? 'factory'
  const huNote = headUnitNote(huOpt, sysFit)
  const huSrc = sourceKind(huOpt)
  const fullRange = factoryFullRange(vehicle, sysFit)
  const dspOk = !!huOpt && !playsThroughFactory(sysFit,huSrc) && dspWorksWith(curDsp, huSrc, fullRange, sysFit?.has_sub ?? null, needsHelix(sysFit))
  const supportedChoice=(c:SystemChoice)=> c.price!=null && dspWorksWith(dspRow(c.processor),huSrc,fullRange,sysFit?.has_sub??null,needsHelix(sysFit))
  const choices={...allChoices,front:allChoices.front.filter(supportedChoice),frontSub:allChoices.frontSub.filter(supportedChoice),bass:allChoices.bass.filter(supportedChoice)}
  const referenceSku=referenceRows.find(c=>dspWorksWith(dspRow(c.dsp_id),huSrc,fullRange,sysFit?.has_sub??null,needsHelix(sysFit)))?.sku||''
  const dspChoices = choices.dsp.filter((c) => c.price!=null && dspWorksWith(dspRow(c.dsp), huSrc, fullRange, sysFit?.has_sub ?? null, needsHelix(sysFit)))
  // Only head unit options some processor of this system can take are offered.
  const huWorks = (o: HeadUnitOption) => !playsThroughFactory(sysFit, sourceKind(o)) && ([curDsp, ...choices.dsp.filter(c=>c.price!=null).map((c) => dspRow(c.dsp))]
    .some((d) => dspWorksWith(d, sourceKind(o), fullRange, sysFit?.has_sub ?? null, needsHelix(sysFit))))
  const huShown = huOpts.filter(huWorks)
  const factoryNeedsHelix = needsHelix(sysFit) && huShown.length > 0 && !huShown.some((o) => o.kind === 'factory')
  // The USB adapter that takes a phone into this DSP: the one picked, or its first.
  const adaptersOf = (d: DspRow | undefined) => (d?.phone_adapters ?? []).filter((a) => accPrices[a])
  const adapterFor = (d: DspRow | undefined) => adaptersOf(d).find((a) => a === adapter) ?? adaptersOf(d)[0]
  const phoneLinesFor = (d: DspRow | undefined) => {
    const lines: { label: string; value: number }[] = []
    // The DSP's remote is already one of the system's components (withDsps), so it is never added here.
    const a = huKind === 'phone' ? adapterFor(d) : undefined
    if (a) lines.push({ label: accPrices[a].name, value: accPrices[a].price })
    return lines
  }
  const phoneLines = phoneLinesFor(curDsp)
  const huN = (huOpt?.price ?? 0) + phoneLines.reduce((a, l) => a + l.value, 0)
  const goVariant = (next: string, nextHu = hu) =>
    router.replace(`/packages/detail?sku=${next}${vid ? `&vid=${vid}` : ''}${sys ? `&sys=${sys}` : ''}${seat ? `&seat=${seat}` : ''}${twParam ? `&tw=${twParam}` : ''}${filterKey}&hu=${encodeURIComponent(nextHu)}${adapter ? `&ad=${adapter}` : ''}${upgradeRemote ? '&rm=upgrade' : ''}${(['door', 'front_sub', 'sub'] as const).map((j) => (amps[j] ? `&${AMP_PARAM[j]}=${encodeURIComponent(amps[j])}` : '')).join('')}` as any)
  const pickHu = (slug: string) => {
    const kind = sourceKind(huOpts.find((o) => o.slug === slug))
    setHu(slug)
    if (dspRows.length && !dspWorksWith(curDsp, kind, fullRange, sysFit?.has_sub ?? null, needsHelix(sysFit))) {
      const alt = choices.dsp.find((c) => c.price!=null && dspWorksWith(dspRow(c.dsp), kind, fullRange, sysFit?.has_sub ?? null, needsHelix(sysFit)))
      if (alt) { goVariant(alt.sku, slug); return }
    }
    router.setParams({ hu: slug } as any)
  }

  const tweeter = tweeterOpts.find((t) => t.slug === tweeterChosen) ?? tweeterOpts[0] ?? null
  // Match only the selected configuration, including parts inside component sets.
  const mediaTargets: string[] = [...(pkg?.catalog_keys ?? [])]
  const versionKey = mediaTargets.find(k => k.startsWith('system_versions/'))
  if (versionKey && pkg?.dsp_id) mediaTargets.push('variants/' + versionKey.split('/')[1] + '/' + pkg.dsp_id)
  for (const step of install) mediaTargets.push('installation/' + step.slug)
  const catalogHref = (key: string) => {
    const [group, id] = key.split('/')
    return 'https://northcoastsoundworks.com/catalog/' + group.replace(/_/g, '-') + '/' + encodeURIComponent(id)
  }
  function target(collection: string, id?: string | number | null) {
    if (id != null && id !== '') mediaTargets.push(collection + '/' + id)
  }
  for (const c of shown) {
    target(c.collection, c.slug)
    if (c.collection === 'component_sets') {
      const set = c.row as {midbass_slug?: string; tweeter_slug?: string} | null
      target('midbass_drivers', set?.midbass_slug)
      target('tweeters', set?.tweeter_slug)
    }
  }
  if (!String(pkg?.topology ?? '').startsWith('wideband')) target('install_types', tweeter?.slug)
  target('install_types', pkg?.base_service)
  for (const service of option?.services ?? []) target('install_types', service)
  target('enclosures', option?.slug)
  if (option?.takesBoxOptions) {
    target('box_options', materials.find(m => m.label === material)?.id)
    target('box_options', finishes.find(f => f.label === finish)?.id)
    if (largeBox) target('box_options', boxOptions.find(b => b.kind === 'large-box-base')?.id)
  }
  if (huKind === 'phone') target('accessories', adapterFor(curDsp))
  if (huOpt && !['factory','phone'].includes(huOpt.kind)) target('head_units', huOpt.slug)
  target('dash_kits', huOpt?.kit)
  const tweeterN = tweeter ? tweeter.price : 0
  const installedN = dspOk && partsN != null && baseInstallN != null && subStageN != null ? partsN + baseInstallN + subStageN + tweeterN + huN : null
  // A choice button shows the total the page would show after picking it: that
  // variant's price (parts + install + its cheapest sub installation) plus the
  // head unit, the phone parts for its DSP, the tweeter mounting, and - where the
  // bass stays the same - the installation and box options picked here.
  const cheapestInstall = options.length ? Math.min(...options.map((o) => o.price)) : 0
  const pickedInstallExtra = subStageN != null ? subStageN - cheapestInstall : 0
  const choiceTotal = (c: SystemChoice, dspSlug: string | null | undefined, sameBass: boolean) =>
    c.price == null ? null
      : c.price + (['door', 'front_sub', 'sub'] as const).reduce((a, j) => a + (j === 'sub' && c.wholeCarAmps?.includes(amps.door) ? 0 : c.ampExtras?.[j]?.[matchAmp(Object.keys(c.ampExtras[j] ?? {}), amps[j]) ?? ''] ?? 0), 0) + tweeterN + remoteExtra(dspRow(dspSlug)) + (huOpt?.price ?? 0) + phoneLinesFor(dspRow(dspSlug)).reduce((a, l) => a + l.value, 0) + (sameBass ? pickedInstallExtra : 0)

  // ---- generated copy (package grain + vehicle grain) -----------------------
  // the box describes the main sub stage; front subs are their own line and come first in the list
  const sub = components.find((c) => c.collection === 'subwoofers' && c.role !== 'Front subs')
  const frontSub = components.find((c) => c.collection === 'subwoofers' && c.role === 'Front subs')
  const fstage = components.find((c) => c.role === 'Front stage')
  const dsp = components.find((c) => c.collection === 'dsp_processors')
  const alignmentLabel = pkg?.bass_alignment ? ALIGNMENT_LABEL[pkg.bass_alignment] ?? pkg.bass_alignment : ''

  const p1 = pkg
    ? `A complete, engineered ${pkg.topology ?? ''} system${vehicleName ? ` for the ${vehicleName}` : ''}: ` +
      `${sub ? componentTitle(sub) + (sub.qty > 1 ? ` ×${sub.qty}` : '') : 'the sub stage'} ${pkg.bass_alignment === 'sealed' ? 'in a sealed box' : pkg.bass_alignment === 'ported' ? 'in a ported box' : `in infinite baffle, with the ${ibSpace} as the enclosure`}, ` +
      `${frontSub ? `${componentTitle(frontSub)}${frontSub.qty > 1 ? ` ×${frontSub.qty}` : ''} front sub${frontSub.qty > 1 ? 's' : ''}, ` : ''}` +
      `${fstage ? `the ${componentTitle(fstage)} front stage` : pkg.set_collection === 'factory' ? 'the factory front speakers, kept and high-passed above a front sub' : 'a matched front stage'}, amplification sized to both, ` +
      `and ${dsp ? `the ${componentTitle(dsp)}` : 'DSP'} tuned in the car.`
    : ''

  // Bass culture systems (11, 12; Brett 2026-12-16): the sub stage's trade-off, from the model (memory bass-culture-systems)
  const bassCulture = pkg?.system === 11 || pkg?.system === 12
  const doorIn = Math.max(0, ...withAmps.map((c) => Number((c.row as Record<string, unknown> | null)?.driver_size_in ?? 0)).filter((x) => x > 0 && x < 12)) || 6.5
  const bigDoors = doorIn >= 7.5
  const pBass = !bassCulture ? '' : 'In this bass culture system the subs are tuned to run about 30 dB over the music below 40 Hz, held flat down to 20 Hz, so the bass is felt as much as heard while the front speakers carry the vocals. ' + (
    pkg?.bass_alignment === 'ported'
      ? 'The ported box, tuned at 23 Hz, gives the most output of any bass culture choice, about 5 dB beyond what 8 in front doors need at full volume. The trade is timing: the port keeps sounding after the cones stop, so the lowest bass arrives about 14 to 22 ms late, two to three times the delay of the infinite baffle choices.'
      : `In infinite baffle, with the ${ibSpace} as the enclosure, the two 18s start and stop quickly: about 5 to 9 ms of delay in the lowest octave, against 14 to 22 ms for the ported choice, and they roll off at the same rate the cabin adds bass back. ${bigDoors ? 'The trade is output: with 8 in front doors, these subs reach their limit 2 to 4 dB before the doors do, so in this system the subs set full volume.' : `With ${doorIn} in front doors, these subs play the full tune with room to spare, so the doors set full volume.`}`)

  // Category list under the heading (Brett 2026-12-16): the approved six categories, each with its line items.
  const catOf = (c: ResolvedComponent): string | null =>
    c.collection === 'dsp_processors' ? 'Signal'
      : c.collection === 'subwoofers' ? 'Subwoofers'
      : c.collection === 'sub_enclosures' ? 'Enclosure'
      : isAmp(c) ? 'Amplification'
      : /front|midbass|midrange|tweeter|wideband/i.test(c.role) ? 'Front stage' : null
  const catItems = new Map<string, string[]>()
  const addItem = (k: string, v: string) => { const l = catItems.get(k) ?? []; if (!l.includes(v)) l.push(v); catItems.set(k, l) }
  addItem('Source', huKind === 'factory' || !huOpt ? 'Factory head unit, kept' : huOpt.title)
  for (const c of withAmps) {
    const k = catOf(c)
    if (k) addItem(k, `${c.qty > 1 ? `${c.qty} × ` : ''}${componentTitle(c)}${c.role === 'Front subs' ? ', front' : ''}`)
  }
  if (!catItems.has('Enclosure') && pkg?.bass_alignment) {
    addItem('Enclosure', pkg.bass_alignment === 'ported' ? 'Ported box' : pkg.bass_alignment === 'sealed' ? 'Sealed box' : `Infinite baffle, the ${ibSpace} is the enclosure`)
  }
  if (bassCulture && pkg?.bass_alignment === 'ported') catItems.set('Enclosure', (catItems.get('Enclosure') ?? ['Ported box']).map((x) => `${x}, tuned 23 Hz`))
  // Standard size scale XXS-XXL (Brett 2026-12-16): one physical measure per category, fixed cut-offs
  // set from every part in a live system (thread "bass culture"). No box and the source get no letter.
  const SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL']
  const grade = (x: number | null, cuts: number[]) => (x == null || !Number.isFinite(x) || x <= 0 ? null : SIZES[cuts.filter((c) => x >= c).length])
  const num = (v: unknown) => (v == null || v === '' ? NaN : Number(v))
  const rowOf = (c: ResolvedComponent) => (c.row ?? {}) as Record<string, unknown>
  const subAir = withAmps.filter((c) => c.collection === 'subwoofers').reduce((a, c) => {
    const r = rowOf(c); const x = num(r.effective_xmax_mm ?? r.xmax_mm); const sd = num(r.sd_cm2)
    return Number.isFinite(x) && Number.isFinite(sd) ? a + c.qty * sd * x / 10 : a
  }, 0)
  const doorSize = Math.max(0, ...withAmps.filter((c) => catOf(c) === 'Front stage').map((c) => num(rowOf(c).driver_size_in)).filter(Number.isFinite))
  const ampWatts = withAmps.filter(isAmp).reduce((a, c) => a + c.qty * (num(rowOf(c).watts_rms) || 0), 0)
  const dspOuts = withAmps.filter((c) => c.collection === 'dsp_processors').map((c) => num(rowOf(c).outputs)).find(Number.isFinite) ?? null
  const sizeOf: Record<string, string | null> = {
    'Front stage': grade(doorSize, [4.5, 6, 6.8, 7.5, 9, 11]),
    Subwoofers: grade(subAir, [750, 1100, 1600, 2300, 3400, 5000]),
    // infinite baffle: the vehicle's own space is the enclosure, always over 6 cu ft = XXL (Brett 2026-12-16)
    Enclosure: pkg?.bass_alignment === 'sealed' || pkg?.bass_alignment === 'ported' ? grade(pkg?.box_ft3 ?? null, [0.9, 1.3, 1.8, 2.5, 4, 6]) : pkg?.bass_alignment ? 'XXL' : null,
    Amplification: grade(ampWatts, [1400, 2000, 2800, 3800, 5000, 6500]),
    Signal: grade(dspOuts, [4, 5, 7, 10, 14, 20]),
  }
  const catList = ['Source', 'Signal', 'Front stage', 'Subwoofers', 'Enclosure', 'Amplification']
    .filter((k) => catItems.has(k)).map((k) => ({ label: k, size: sizeOf[k] ?? null, item: (catItems.get(k) ?? []).join(' + ') }))

  let p2 = ''
  if (vehicle) {
    const sys = vehicle.branded_system_name
    const fr = String(vehicle.has_fullrange_output ?? '')
    if (huOpt && sysFit?.group) {
      // "Your factory audio" on the trim page describes the signal; this says what happens to the head unit.
      p2 = huKind === 'radio'
        ? 'The factory head unit comes out and the new one goes in its place.'
        : 'The factory head unit stays in the dash, and your chimes and prompts keep working.'
    } else if (sys && (fr === 'false' || fr === '0')) {
      p2 = `The ${vehicleName} carries the ${sys} factory system, which offers no full-range output — integration reconstructs the signal ahead of the DSP, and your chimes, prompts, and warnings survive. The factory unit stays in the dash.`
    } else if (sys && fr === 'option') {
      p2 = `The ${vehicleName} carries the ${sys} factory system on some trims; whether its output is full-range depends on the trim, and we verify yours at intake before a single panel comes off.`
    } else if (sys && (fr === 'true' || fr === '1')) {
      p2 = `The ${vehicleName} carries the ${sys} factory system with a usable full-range output — integration taps it directly, and the factory unit stays in the dash.`
    } else {
      p2 = `Integration works from the factory head unit — it stays in the dash, and your chimes and prompts survive.`
    }
  }

  const p3 = 'Every price on this page is computed from the live catalog — the ledger below is the current arithmetic of the parts, the flat installation price and the sub stage, not a quote that drifts.'

  // ---- spec strip (cells render only where the data exists) -----------------
  const cells: SpecCell[] = []
  if (vehicle) {
    if (vehicle.body_style) cells.push({ label: 'Body style', value: vehicle.body_style, sub: vehicle.segment ?? undefined })
    if (vehicle.acoustic_volume_cuft) {
      const split = vehicle.passenger_volume_cuft && vehicle.luggage_volume_cuft
        ? `${vehicle.passenger_volume_cuft} cabin + ${vehicle.luggage_volume_cuft} cargo`
        : undefined
      cells.push({ label: 'Acoustic volume', value: `${vehicle.acoustic_volume_cuft} ft³`, sub: split })
    }
    if (vehicle.branded_system_name) {
      // The chosen factory system decides (factory_path); the car-level field
      // is only the fallback when no system is known.
      const known = sysFit ? factoryFullRange(vehicle, sysFit) : null
      const fixable = sysFit?.factory_path === 'fixable'
      const moving = sysFit?.factory_path === 'not-fixable'
      const fr = known === true ? 'true' : known === false ? 'false' : String(vehicle.has_fullrange_output ?? '')
      cells.push({ label: 'Factory system', value: vehicle.branded_system_name, sub: fr === 'false' && !fixable ? 'DSP-managed · factory amp' : undefined })
      // A blank answer means the system has not been answered yet: say nothing rather than guess.
      if (fr === 'true' || fr === 'false' || fr === 'option') cells.push({
        label: 'Factory signal',
        value: moving ? 'Changes with volume' : fixable ? 'Factory-processed' : fr === 'false' ? 'No full-range output' : fr === 'option' ? 'Trim-dependent' : 'Full-range output',
        sub: moving ? undefined : fixable ? 'a Helix can correct it' : fr === 'false' ? 'reconstruction included' : fr === 'option' ? 'verified at intake' : 'direct integration',
      })
    }
    cells.push({
      label: 'Head unit',
      value: huKind === 'radio' ? 'Replaced' : 'Factory, retained',
      sub: huKind !== 'radio' && huShown.some((o) => o.kind === 'radio') ? 'a new head unit is available' : undefined,
    })
    if (vehicle.alternator) {
      cells.push({ label: 'Charging system', value: 'Stock alternator', sub: `HO upgrade quoted ${money(vehicle.alternator)}`, accent: true })
    }
  }
  if (pkg?.bass_alignment && sub) {
    const enc = components.find((c) => c.collection === 'sub_enclosures')
    cells.push({
      label: 'Bass',
      value: `${sub.qty} sub${sub.qty > 1 ? 's' : ''}, ${alignmentLabel}`,
      sub: enc?.row?.volume_cuft ? `${enc.row.volume_cuft} ft³ enclosure` : undefined,
    })
  }

  // ---- breadcrumb: Home / Vehicle / Trim / System ----------------------------
  const answers = vehicle ? answersFor(vehicle, sys, seat, twParam) : null
  const trimCrumb = vehicle
    ? trimStepName([vehicleVariant(vehicle), vehicle.powertrain && vehicle.powertrain !== 'ICE' ? powertrainLabel(vehicle.powertrain) : ''].filter(Boolean).join(', '),
      sysFit?.name ? factorySystemName(sysFit.name) : '')
    : ''
  const systemName = pkg?.system != null ? SYSTEM_COPY[pkg.system]?.name ?? 'System' : 'System'
  const crumbs = [
    { label: 'Home', href: '/' },
    ...(vehicle && answers ? [
      { label: [vehicle.year, vehicle.make, vehicle.model].join(' '), href: vehicleHref(answers) },
      { label: trimCrumb, href: trimHref(answers)+filterKey },
    ] : []),
    { label: systemName },
  ]

  return (
    <>
      <Head>
        <title>{`${title}${vehicleName ? ` · ${vehicleName}` : ''} — North Coast Soundworks`}</title>
        <meta name="description" content={pkg?.summary ?? 'A pre-engineered, pre-priced NCSW sound system package.'} />
      </Head>
      <View style={outerStyle}>
        <SiteNav links={NAV_LINKS} phone={PHONE} />
        <ScrollView style={{ flex: 1, backgroundColor: colors.white }} contentContainerStyle={{ flexGrow: 1 }}>
          <Container>
            <Breadcrumb items={crumbs} />
          </Container>

          {state === 'loading' ? (
            <Container>
              <View style={{ paddingVertical: 120, alignItems: 'center' }}>
                <ActivityIndicator color={colors.ink} />
              </View>
            </Container>
          ) : state !== 'ready' || !pkg || !dspOk ? (
            <Container>
              <View style={{ paddingVertical: 80, gap: 10 }}>
                <Heading level="h3">
                  {state==='ready'&&!dspOk?'No compatible signal path for this selection.':state === 'error' ? 'The catalog could not be reached.'
                    : state === 'nocar' ? 'Pick your car to see its systems.'
                    : state === 'question' ? `Tell us a little more about your ${vehicleName}.`
                    : state === 'notoffered' ? `This system isn’t offered in the ${vehicleName}.`
                    : 'That package is not in the current catalog.'}
                </Heading>
                <Text style={{ fontFamily: fonts.body, fontSize: smallSize, color: colors.gray, maxWidth: 560 } as any}>
                  {state === 'notoffered' && vehicle?.substage_not_offered_reason ? vehicle.substage_not_offered_reason
                    : state === 'nocar' ? 'Every system is designed and priced for a particular car.'
                    : state === 'question' ? 'Answer the questions on your car’s page, and we will show the systems that fit it.'
                    : state === 'notoffered' ? 'Your car’s page shows the systems that are.'
                    : (<>
                  Pick your car to see the systems designed for it.
                  </>)}
                </Text>
                {state === 'error' ? null : (
                  <Link variant="text" href={answers ? trimHref(answers)+filterKey : '/packages'}>
                    {vehicle ? `Systems for the ${vehicleName}` : 'Pick your car'}
                  </Link>
                )}
              </View>
            </Container>
          ) : (
            <>
              {/* Hero lockup */}
              <Container>
                <View style={{ paddingTop: heroTop } as any}>
                  <Heading level="h2">NCSW System</Heading>
                  <Heading level="h2">{`SKU ${pkg.sku}`}</Heading>
                  {vehicle ? <Heading level="h2">{`${vehicle.year} ${vehicle.make}`}</Heading> : null}
                  {vehicle ? <Heading level="h2">{[vehicle.model, vehicle.series].filter(Boolean).join(' ')}</Heading> : null}
                  {vehicle && vehicleVariant(vehicle) ? <Heading level="h2">{vehicleVariant(vehicle)}</Heading> : null}
                  {vehicle && vehicle.powertrain && vehicle.powertrain !== 'ICE'
                    ? <Heading level="h2">{powertrainLabel(vehicle.powertrain)}</Heading>
                    : null}
                </View>
              </Container>

              {/* 01 / Overview */}
              <PdpSection>
                <Band index="01" label="Overview" action={vehicle ? 'All systems for this car' : 'Find your car'} actionHref={answers ? trimHref(answers)+filterKey : '/packages'} />
                <View style={{ marginBottom: gap } as any}>
                  <Heading level="h2sm">{systemName}</Heading>
                  <View style={{ marginTop: 16, gap: 6 } as any}>
                    {catList.map((r) => (
                      <View key={r.label} style={{ flexDirection: 'row', gap: 16, alignItems: 'baseline' } as any}>
                        <Text style={{ fontFamily: fonts.body, fontSize: metaSize as any, color: colors.gray, width: 130 } as any}>{r.label}</Text>
                        <Text style={{ fontFamily: fonts.body, fontSize: metaSize as any, fontWeight: '600', color: colors.ink, width: 40 } as any}>{r.size ?? ''}</Text>
                        <Text style={{ fontFamily: fonts.body, fontSize: metaSize as any, color: colors.ink, flex: 1 } as any}>{r.item}</Text>
                      </View>
                    ))}
                  </View>
                </View>
                <FullWidthCopyContext.Provider value={true}>
                  <Lead>{p1}</Lead>
                  {p2 ? (<><View style={{ height: 14 }} /><Lead>{p2}</Lead></>) : null}
                  {pBass ? (<><View style={{ height: 14 }} /><Lead>{pBass}</Lead></>) : null}
                  <View style={{ height: 14 }} />
                  <Lead>{p3}</Lead>

                  <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'baseline', gap: 14, marginTop: priceRowTop as any }}>
                    <Eyebrow>{installedN != null ? 'Total installed' : 'Parts total'}</Eyebrow>
                    <Text style={{ fontFamily: fonts.body, fontSize: priceSize as any, fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.ink } as any}>
                      {money(installedN ?? partsN)}
                    </Text>
                  </View>
                </FullWidthCopyContext.Provider>

                {answers&&<Link href={trimHref(answers)+filterKey}>Installation filters{filters.length?' ('+filters.length+')':''} · Change vehicle requirements →</Link>}
                {vehicle&&option&&huOpt&&installedN!=null&&partsN!=null&&subStageN!=null&&
                <BuildComparison current={{pkg,parts:shown,option,mount:tweeter??undefined,source:huOpt,box:option.takesBoxOptions?[String(materials.find(x=>x.label===material)?.id||''),String(finishes.find(x=>x.label===finish)?.id||'')]:['',''],total:installedN,partsPrice:partsN,boxPrice:subStageN,sourcePrice:huN,adapter:huKind==='phone'?adapterFor(curDsp)||'':''}}
                  vehicle={vehicle} fit={sysFit?.id||''} dsps={dspRows} prices={accPrices} design={vehicle.installation?.profiles['systems/'+pkg.system]?.reference||null} reference={referenceSku} />}
                {cells.length > 0 ? (
                  <View style={{ marginTop: stripTop as any }}>
                    <Text style={{ fontFamily: fonts.body, fontWeight: '600', fontSize: metaSize as any, color: colors.gray, marginBottom: 12 } as any}>
                      {vehicle ? 'This car, on record' : 'This system, on record'}
                    </Text>
                    <SpecStrip cells={cells} />
                  </View>
                ) : null}
              </PdpSection>

              {/* 02 / System */}
              <PdpSection>
                <Band index="02" label="System" />
                <Heading level="h2sm">System components</Heading>
                {versionKey && <Link href={catalogHref(versionKey)}>Explore this package version →</Link>}
                {pkg.system && <Link href={catalogHref('systems/' + pkg.system)}>Explore this system family →</Link>}
                <View style={{ marginTop: 16 }}>
                  <Lead>
                    Each component below is the row our evaluation selected, read live from the catalog — the
                    prices are the ledger, and what the part costs is what the line reads.
                  </Lead>
                </View>
                <View style={{ marginTop: tableTop as any, borderTopWidth: 1, borderTopColor: colors.tableLineStrong }}>
                  {shown.map((c, i) => c.collection === 'accessories' ? (
                    <View
                      key={`${c.role}/${c.collection}/${c.slug}`}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 22, paddingVertical: 18, borderBottomWidth: i === shown.length - 1 ? 0 : 1, borderBottomColor: colors.tableLine } as any}
                    >
                      <View style={{ flexShrink: 1 }}><Link href={catalogHref(c.collection + "/" + c.slug)}>{componentTitle(c)}</Link></View>
                      {c.row?.price != null ? <Text style={{ fontFamily: fonts.body, fontSize: smallSize, fontWeight: '600', fontVariant: ['tabular-nums'], color: colors.tableInk } as any}>{money(Number(c.row.price) * c.qty)}</Text> : null}
                    </View>
                  ) : (
                    <SysRow
                      key={`${c.role}/${c.collection}/${c.slug}`}
                      media={<SafeMedia
                        key={c.slug}
                        srcs={productPhotoSrcs(c.slug, c.row?.image_filename)}
                        standIn={standInPhoto(c.collection)}
                        alt={componentTitle(c)}
                      />}
                      title={componentTitle(c)}
                      meta={<View><Metaline items={componentMeta(c)} /><Link href={catalogHref(c.collection + "/" + c.slug)}>Component details →</Link></View>}
                      desc={c.row?.description ?? ''}
                      price={(() => {
                        const line = pkg.price_breakdown?.components?.find((l) => l.slug === c.slug)
                        const unit = line?.unit ?? (c.row?.price != null ? Number(c.row.price) : null)
                        return unit != null ? money(unit * c.qty) : undefined
                      })()}
                      priceSub={c.qty > 1 ? `${c.qty} × ${money(pkg.price_breakdown?.components?.find((l) => l.slug === c.slug)?.unit ?? (c.row?.price != null ? Number(c.row.price) : undefined))}` : undefined}
                      last={i === shown.length - 1}
                    />
                  ))}
                </View>
                {adaptersOf(curDsp).length ? (
                  <Text style={{ fontFamily: fonts.body, fontSize: smallSize, color: colors.ink, marginTop: 14 } as any}>Supports bit-perfect streaming from Samsung phones.</Text>
                ) : null}

                {/* Installation standard */}
                {install.length > 0 ? (
                  <View style={{ marginTop: installTop as any }}>
                    <Heading level="h2sm">{install[0]?.name ?? 'Installation'}</Heading>
                    <View style={{ borderTopWidth: 1, borderTopColor: colors.ink, marginTop: 18, marginBottom: installRuleGap as any }} />
                    {install[0]?.description ? <Lead>{install[0].description}</Lead> : null}
                    <View style={{ marginTop: tableTop as any, borderTopWidth: 1, borderTopColor: colors.tableLineStrong }}>
                      {install.slice(1).map((row, i, arr) => (
                        <SysRow
                          key={row.slug}
                          media={<PhotoSlot label={'Install photo\npending'} />}
                          title={row.name}
                          desc={row.description ?? ''}
                          last={i === arr.length - 1}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}

                {huShown.length ? (
                  <View style={{ marginTop: tableTop as any }}>
                    <FilterChipGroup
                      label="Head unit"
                      value={huOpt?.slug ?? ''}
                      options={huShown.map((o) => o.slug)}
                      onChange={pickHu}
                      renderOption={(s) => {
                        const o = huOpts.find((x) => x.slug === s)
                        return o ? `${o.title} · ${o.price > 0 ? `+${money(o.price)}` : 'Included'}` : s
                      }}
                    />
                    {huNote ? (
                      <Text style={{ fontFamily: fonts.body, fontSize: smallSize as any, color: colors.ink, maxWidth: 720, marginBottom: 18 } as any}>{huNote}</Text>
                    ) : null}
                    {factoryNeedsHelix ? (
                      <Text style={{ fontFamily: fonts.body, fontSize: smallSize as any, color: colors.gray, maxWidth: 720, marginBottom: 18 } as any}>
                        Playing music through this car’s factory head unit takes a Helix processor, which this system doesn’t come with.
                      </Text>
                    ) : null}
                    {huKind === 'phone' && adaptersOf(curDsp).length > 1 ? (
                      <FilterChipGroup
                        label="USB adapter for your phone"
                        value={adapterFor(curDsp) ?? ''}
                        options={adaptersOf(curDsp)}
                        onChange={(a) => { setAdapter(a); router.setParams({ ad: a } as any) }}
                        renderOption={(a) => `${/charging/i.test(accPrices[a].name) ? 'Charges the phone' : 'No charging'} · +${money(accPrices[a].price)}`}
                      />
                    ) : null}
                    {dspChoices.length ? (
                      <FilterChipGroup
                        label={huSrc === 'factory' || huSrc === 'streaming'
                          ? needsHelix(sysFit) ? 'DSP (this car’s factory signal takes a Helix)' : fullRange === false || (sysFit?.has_sub && fullRange !== true) ? "DSP (no full-range pair from this car's factory head unit: a Helix corrects the signal, or a DSP with 8 inputs sums the factory feeds)" : 'DSP'
                          : huSrc === 'phone' ? 'DSP (with a phone input)' : 'DSP'}
                        value={dspOk ? sku : ''}
                        options={dspChoices.map((c) => c.sku)}
                        onChange={(next) => { if (next !== sku) goVariant(next) }}
                        renderOption={(s) => {
                          const c = dspChoices.find((x) => x.sku === s)
                          const t = c ? choiceTotal(c, c.dsp, true) : null
                          return c ? `${c.label}${t != null ? ` · ${money(t)}` : ''}` : s
                        }}
                      />
                    ) : null}
                    {curDsp?.remote && curDsp.upgrade_remote && remoteStep(curDsp) != null ? (
                      <FilterChipGroup
                        label="Remote"
                        value={upgradeRemote ? curDsp.upgrade_remote : curDsp.remote}
                        options={[curDsp.remote, curDsp.upgrade_remote]}
                        onChange={(x) => { const up = x === curDsp.upgrade_remote; setUpgradeRemote(up); router.setParams({ rm: up ? 'upgrade' : 'included' } as any) }}
                        renderOption={(x) => `${accPrices[x].name} · ${x === curDsp.remote ? 'Included' : `+${money(remoteStep(curDsp) ?? 0)}`}`}
                      />
                    ) : null}
                  </View>
                ) : null}

                {choices.front.length > 1 || choices.frontSub.length > 1 || choices.bass.length > 1 ? (
                  <View style={{ marginTop: tableTop as any }}>
                    {([['Front speakers', choices.front], ['Front subs', choices.frontSub], ['Bass', choices.bass]] as const).map(([label, list]) =>
                      list.length > 1 ? (
                        <FilterChipGroup
                          key={label}
                          label={label}
                          value={sku}
                          options={list.map((c) => c.sku)}
                          onChange={(next) => {
                            if (next === sku) return
                            goVariant(next)
                          }}
                          renderOption={(s) => {
                            const c = list.find((x) => x.sku === s)
                            const t = c ? choiceTotal(c, c.processor, label === 'Front speakers') : null
                            return c ? `${c.label}${t != null ? ` · ${money(t)}` : ''}` : s
                          }}
                        />
                      ) : null,
                    )}
                  </View>
                ) : null}

                {ampPicks.some((c) => c.options.length > 1) ? (
                  <View style={{ marginTop: tableTop as any }}>
                    {ampPicks.map((c) => c.options.length > 1 && !(wholeCar && c.job === 'sub') ? (
                      <FilterChipGroup
                        key={c.job}
                        label={c.label}
                        value={c.picked.slug}
                        options={c.options.map((o) => o.slug)}
                        onChange={(slug) => pickAmp(c.job, slug)}
                        renderOption={(slug) => {
                          const o = c.options.find((x) => x.slug === slug)
                          return o ? `${o.label}${installedN != null ? ` · ${money(installedN - ampsTotal(ampPicks) + ampsTotal(ampPicks.map((x) => (x.job === c.job ? { ...x, picked: o } : x))))}` : ''}` : slug
                        }}
                      />
                    ) : null)}
                  </View>
                ) : null}

                {options.length > 1 ? (
                  <View style={{ marginTop: tableTop as any }}>
                    <FilterChipGroup
                      label="How the bass is installed"
                      value={option?.slug ?? ''}
                      options={options.map((o) => o.slug)}
                      onChange={setChosen}
                      renderOption={(slug) => {
                        const o = options.find((x) => x.slug === slug)
                        return o ? `${o.title} · ${money(o.price)}` : slug
                      }}
                    />
                  </View>
                ) : null}
                <InstallArt slug={option?.place ?? option?.slug} title={option?.title ?? ''} />

                {tweeterOpts.length && !String(pkg?.topology ?? '').startsWith('wideband') ? (
                  <View style={{ marginTop: 8 }}>
                    <FilterChipGroup
                      label="Tweeter mounting"
                      value={tweeter?.slug ?? ''}
                      options={tweeterOpts.map((t) => t.slug)}
                      onChange={setTweeterChosen}
                      renderOption={(slug) => {
                        const t = tweeterOpts.find((x) => x.slug === slug)
                        return t ? `${t.title} · ${t.included ? 'Included' : `+${money(t.price)}`}` : slug
                      }}
                    />
                    {tweeter && ['post-mount', 'factory-location', 'custom-a-pillars'].includes(tweeter.slug) && (
                      <Link href={`https://northcoastsoundworks.com/installations/${tweeter.slug}`}>Explore {tweeter.title} →</Link>
                    )}
                    <InstallArt slug={tweeter?.slug} title={tweeter?.title ?? ''} />
                  </View>
                ) : null}

                <View style={{gap: 6}}>
                  {[...new Set(mediaTargets)].filter(k => /^(enclosures|box_options|install_types|head_units|dash_kits)\//.test(k) && k !== 'install_types/' + tweeter?.slug).map(k => {
                    const [collection, id] = k.split('/')
                    const title = collection === 'box_options' ? boxOptions.find(b => String(b.id) === id)?.label : collection === 'enclosures' ? option?.title : null
                    return <Link key={k} href={catalogHref(k)}>Explore {title || id.replace(/-/g, ' ')} →</Link>
                  })}
                </View>
                <FabricationGallery targets={mediaTargets} />
                {option?.takesBoxOptions && materials.length && finishes.length ? (
                  <View style={{ marginTop: 8 }}>
                    <FilterChipGroup
                      label="Box material"
                      value={material}
                      options={materials.map((m) => m.label)}
                      onChange={setMaterial}
                      renderOption={(l) => {
                        const add = boxOptionPrice(materials.find((x) => x.label === l), largeBox)
                        return add > 0 ? `${l} · +${money(add)}` : l
                      }}
                    />
                    <FilterChipGroup
                      label="Box finish"
                      value={finish}
                      options={finishes.map((f) => f.label)}
                      onChange={setFinish}
                      renderOption={(l) => {
                        const add = boxOptionPrice(finishes.find((x) => x.label === l), largeBox)
                        return add > 0 ? `${l} · +${money(add)}` : l
                      }}
                    />
                  </View>
                ) : null}

                <View style={{ marginTop: tableTop as any }}>
                  <PriceSummary
                    lines={installedN != null && option
                      ? [
                          { label: 'Components', value: money(partsN) },
                          { label: 'Installation', value: money(baseInstallN) },
                          { label: subStageLabel, value: money(subStageN) },
                          ...(tweeter && tweeter.price > 0 ? [{ label: `Tweeter mounting: ${tweeter.title}`, value: money(tweeter.price) }] : []),
                          ...(huOpt && huOpt.price > 0 ? [{ label: huOpt.title, value: money(huOpt.price) }] : []),
                          ...phoneLines.map((l) => ({ label: l.label, value: money(l.value) })),
                        ]
                      : [{ label: 'Components', value: money(partsN) }]}
                    total={installedN != null
                      ? { label: 'Total, installed & tuned', value: money(installedN) }
                      : { label: 'Parts total', value: money(partsN) }}
                  />
                  {estimateNote && installedN != null ? (
                    <Text style={{ fontFamily: fonts.body, fontSize: smallSize, color: colors.gray, marginTop: 8, maxWidth: 560 } as any}>
                      {estimateNote}
                    </Text>
                  ) : null}
                </View>
              </PdpSection>

              {/* CTA */}
              <View style={{ marginTop: ctaTop as any, borderTopWidth: 1, borderTopColor: colors.ink }}>
                <Container>
                  <View
                    style={
                      {
                        flexDirection: narrow ? 'column' : 'row',
                        justifyContent: 'space-between',
                        alignItems: narrow ? 'flex-start' : 'center',
                        gap: 28,
                        flexWrap: 'wrap',
                        paddingTop: ctaPadTop as any,
                        paddingBottom: ctaPadBottom as any,
                      } as any
                    }
                  >
                    <View>
                      <Heading level="h2sm">Schedule this install</Heading>
                      <Text style={{ fontFamily: fonts.body, fontSize: smallSize as any, color: colors.gray, marginTop: 10, maxWidth: 420 } as any}>
                        {vehicleName
                          ? `Leave the ${vehicleName} with us for two days. It comes back tuned, measured, and documented.`
                          : 'Leave the car with us for two days. It comes back tuned, measured, and documented.'}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Text style={{ fontFamily: fonts.body, fontWeight: '600', fontSize: priceSize as any, fontVariant: ['tabular-nums'], color: colors.ink } as any}>{PHONE}</Text>
                      <Button variant="primary">Schedule install</Button>
                      <Button variant="secondary">Ask about this system</Button>
                    </View>
                  </View>
                </Container>
              </View>
            </>
          )}
          <Footer />
        </ScrollView>
      </View>
    </>
  )
}
