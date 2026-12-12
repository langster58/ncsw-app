// The homepage story, sections 02–08, in the order a customer's questions come:
// what changed and how we design -> calibration -> how it works -> hear it in
// the demo cars -> what goes into a system -> common questions -> articles.
// Copy is the approved text in docs/homepage-story.md; edit it there first.

import React from 'react'
import { Platform, Text, View } from 'react-native'
import { useViewport } from '@/ui/viewport'
import {
  Card,
  Container,
  Heading,
  IconArrow,
  Lead,
  Link,
  Section,
  SectionIntro,
  colors,
  fluidLineHeight,
  fonts,
  lineHeight,
  radius,
  space,
  type,
  useFluidPx,
} from '@/ui'
import { SITE, callLabel, telHref } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { BUILDS } from '@/lib/builds'

const IS_WEB = Platform.OS === 'web'

function useNarrow() {
  const { width } = useViewport()
  return width <= 760
}

// A body paragraph that can hold bold runs (Lead is the one paragraph style).
function P({ children }: { children: React.ReactNode }) {
  return <Lead>{children}</Lead>
}

function B({ children }: { children: React.ReactNode }) {
  return <Text style={{ fontWeight: '700', color: colors.ink } as any}>{children}</Text>
}

function Stack({ children, gap = 16 }: { children: React.ReactNode; gap?: number }) {
  return <View style={{ gap } as any}>{children}</View>
}

// A block with a hairline border, for steps, cars and system parts.
function Tile({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={
        {
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: radius.md,
          padding: 22,
          gap: 10,
          flex: 1,
          minWidth: 0,
        } as any
      }
    >
      {children}
    </View>
  )
}

function Grid({ cols, children }: { cols: number; children: React.ReactNode }) {
  const narrow = useNarrow()
  const n = narrow ? 1 : cols
  if (IS_WEB) {
    return (
      <View style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gap: 14 } as any}>
        {children}
      </View>
    )
  }
  return <View style={{ gap: 14 }}>{children}</View>
}

function BodyText({ children }: { children: React.ReactNode }) {
  const fontSize = useFluidPx(type.body)
  return (
    <Text
      style={
        {
          fontFamily: fonts.body,
          fontSize,
          lineHeight: fluidLineHeight(fontSize, lineHeight.body),
          color: colors.body,
        } as any
      }
    >
      {children}
    </Text>
  )
}

// ── 02 / Car audio has changed ──────────────────────────────────────────────
export function ChangeStory() {
  return (
    <Section>
      <Container>
        <View nativeID="design">
          <SectionIntro
            index="02"
            label="How we design"
            heading="Car audio has changed. So has the way we design systems."
          />
          <Stack>
            <P>
              For decades, a car audio system was a shopping list. You picked a set of front speakers at one price, an
              amplifier at another and a subwoofer at a third. They went into the car, and you got what you got. Nothing
              could correct the car around them, so spending more was the only way to try for better.
            </P>
            <P>
              Digital signal processors changed that. A processor measures how the system sounds inside the car and
              corrects it: the timing of each speaker, the balance between them, the peaks the car&apos;s interior adds
              on its own. Once that&apos;s possible, the price tag no longer decides the sound. Two things a processor
              can&apos;t change do: what each speaker can physically play, and how well it&apos;s installed.
            </P>
            <P>
              That&apos;s where we put the work. We&apos;ve done the math on every component we could use: how much
              clean output each speaker and subwoofer can produce, what each amplifier can drive, and which kinds of
              installs perform best in which kinds of vehicles. Every system we offer is built from those answers, with
              parts matched to each other and to the car, so each one does its job and none is wasted.
            </P>
            <P>
              <B>The result is more sound for the money at every price, not just at the top.</B>
            </P>
          </Stack>
        </View>
      </Container>
    </Section>
  )
}

// ── 03 / Calibration ────────────────────────────────────────────────────────
export function Calibration() {
  return (
    <Section>
      <Container>
        <SectionIntro
          index="03"
          label="Calibration"
          heading="Calibrated, not just installed."
          body="Once your system is in, we place a measurement microphone where you sit and set the processor so every speaker reaches you at the same moment and in balance with the others. It's the step that turns well-chosen parts into one system, and every car we build gets it."
          paddingBottom={0}
        />
      </Container>
    </Section>
  )
}

// ── 04 / How it works ───────────────────────────────────────────────────────
const STEPS: [title: string, text: string][] = [
  ['Find your car.', 'Enter its year, make and model to see the systems pre-engineered for it, each with its installed price.'],
  ['Choose a system.', 'Each one is designed for your car. Choose its speakers, bass and processor, and see the installed price as you go.'],
  [
    'Call us.',
    "We'll confirm the system for your car and set a date. For some builds we'll ask you to bring the car by first, so we can plan the install together.",
  ],
  [
    'We take the time it needs.',
    "Most systems spend a few days in the shop. Custom work, like a subwoofer built into the car's floor, takes longer, and we don't rush it.",
  ],
  ['Drive away calibrated.', 'We calibrate the system in your car and walk you through it before you leave.'],
]

// A timeline, not boxes: the steps are not things to tap, so they are drawn as
// numbered points on one line (Brett, 2026-11-27). Across the page on wide
// screens, down the page on phones.
const DOT = 36

function Dot({ n }: { n: number }) {
  return (
    <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', zIndex: 1 } as any}>
      <Text style={{ fontFamily: fonts.display, fontWeight: '800', fontSize: 16, color: colors.white } as any}>{String(n)}</Text>
    </View>
  )
}

export function HowItWorksSteps() {
  const narrow = useNarrow()
  const last = STEPS.length - 1
  return (
    <Section>
      <Container>
        <SectionIntro index="04" label="How it works" heading="How it works" />
        {narrow ? (
          <View accessibilityRole={'list' as any}>
            {STEPS.map(([title, text], i) => (
              <View key={title} accessibilityRole={'listitem' as any} style={{ flexDirection: 'row', gap: 16 } as any}>
                <View style={{ width: DOT, alignItems: 'center' } as any}>
                  <Dot n={i + 1} />
                  {i < last ? <View style={{ flex: 1, width: 2, backgroundColor: colors.line, marginVertical: 4 } as any} /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0, paddingTop: 6, paddingBottom: i < last ? 28 : 0, gap: 6 } as any}>
                  <Heading level="h5" as={3}>
                    {title}
                  </Heading>
                  <BodyText>{text}</BodyText>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View accessibilityRole={'list' as any} style={{ flexDirection: 'row' } as any}>
            {STEPS.map(([title, text], i) => (
              <View key={title} accessibilityRole={'listitem' as any} style={{ flex: 1, minWidth: 0 } as any}>
                <View style={{ height: DOT, justifyContent: 'center', position: 'relative' } as any}>
                  {/* the line runs through the dots, from the first to the last */}
                  <View style={{ position: 'absolute', left: i === 0 ? DOT / 2 : 0, right: i === last ? '100%' : 0, top: DOT / 2 - 1, height: 2, backgroundColor: colors.line } as any} />
                  <Dot n={i + 1} />
                </View>
                <View style={{ paddingTop: 18, paddingRight: 24, gap: 8 } as any}>
                  <Heading level="h5" as={3}>
                    {title}
                  </Heading>
                  <BodyText>{text}</BodyText>
                </View>
              </View>
            ))}
          </View>
        )}
      </Container>
    </Section>
  )
}

// ── 05 / Demo cars ──────────────────────────────────────────────────────────
// The demo cars are the build cards until customer builds exist (approved
// homepage story, section 6): photo, car, one line on the build. Each card opens
// that car's build documentation (/build?car=<slug>, content in lib/builds.ts),
// not the systems page (Brett, 2026-11-27).
const DEMO_CARS = BUILDS.map((b) => ({ car: b.car, text: b.summary, photo: b.photo, href: `/build?car=${b.slug}` }))

function BuildPhoto({ src, alt }: { src: string; alt: string }) {
  if (!IS_WEB) return null
  return (
    <View style={{ aspectRatio: 4 / 3, backgroundColor: colors.surface, overflow: 'hidden' } as any}>
      {React.createElement('img', { src, alt, loading: 'lazy', style: { display: 'block', width: '100%', height: '100%', objectFit: 'cover' } })}
    </View>
  )
}

export function DemoCars() {
  const call = telHref()
  return (
    <Section>
      <Container>
        <View nativeID="demo-cars">
          <SectionIntro
            index="05"
            label="Demo cars"
            heading="Hear it before you buy."
            body="Four of our builds live at the shop. Come sit in them and listen."
          />
          <Grid cols={4}>
            {DEMO_CARS.map((d) => (
              <Card key={d.car} href={d.href}>
                {d.photo ? <Card.Media><BuildPhoto src={d.photo} alt={d.car} /></Card.Media> : null}
                <Card.Body gap={8}>
                  <Heading level="h5" as={3}>
                    {d.car}
                  </Heading>
                  <BodyText>{d.text}</BodyText>
                </Card.Body>
                <Card.Footer>
                  <Link variant="door" href={d.href} icon={<IconArrow size={15} />}>
                    See the build
                  </Link>
                </Card.Footer>
              </Card>
            ))}
          </Grid>
          <View style={{ marginTop: 24 } as any}>
            {call ? (
              <Link variant="cta" href={call}>
                {`${callLabel} to set a time to listen.`}
              </Link>
            ) : (
              <P>Call to set a time to listen.</P>
            )}
          </View>
        </View>
      </Container>
    </Section>
  )
}

// ── 06 / What goes into every system ────────────────────────────────────────
const SYSTEM_PARTS: [part: string, text: string][] = [
  ['Front speakers', 'The ones you hear most, chosen for what they can play cleanly and mounted to stay that way.'],
  ['Subwoofer', 'In an enclosure built to fit your car, or built into the car itself.'],
  ['Amplifiers', 'Each one sized to the speakers it drives.'],
  ['Processor', 'The piece that makes calibration possible.'],
  [
    'Head unit',
    'Keep the factory head unit or replace it. Either way, steering-wheel controls, calls, cameras and chimes keep working.',
  ],
  [
    'Installation',
    "Sound treatment where the car's panels need it, and wiring built to come apart cleanly for service.",
  ],
  ['Calibration', 'Set with a measurement microphone in your car.'],
]

// A photo of the work beside the list: a door woofer going in on its ring, over
// sound treatment (Brett, 2026-11-27). Photo left of the list on wide screens,
// above it on phones.
const SYSTEM_PHOTO = '/images/system-door-install.jpg'

export function SystemContents() {
  const narrow = useNarrow()
  const list = (
    <View style={{ flex: 1, minWidth: 0 } as any}>
      {SYSTEM_PARTS.map(([part, text]) => (
        <View
          key={part}
          style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14, paddingBottom: 14, gap: 6 } as any}
        >
          <Heading level="h5" as={3}>
            {part}
          </Heading>
          <BodyText>{text}</BodyText>
        </View>
      ))}
    </View>
  )
  const photo = IS_WEB ? (
    <View style={{ width: narrow ? '100%' : '38%', aspectRatio: narrow ? 4 / 3 : 3 / 4, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, flexShrink: 0 } as any}>
      {React.createElement('img', {
        src: SYSTEM_PHOTO,
        alt: 'A door woofer being installed on its mounting ring over sound treatment',
        loading: 'lazy',
        style: { display: 'block', width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 55%' },
      })}
    </View>
  ) : null
  return (
    <Section>
      <Container>
        <SectionIntro index="06" label="Every system" heading="What goes into every system" />
        <View style={{ flexDirection: narrow ? 'column' : 'row', gap: narrow ? 20 : 48, alignItems: 'flex-start' } as any}>
          {photo}
          {list}
        </View>
      </Container>
    </Section>
  )
}

// ── 07 / Common questions ───────────────────────────────────────────────────
// On web each answer is a native <details>: it opens on tap, and the answer's
// text is in the page whether open or closed, so search engines and LLMs read
// every one. The same list feeds the FAQ business details below.
export const QUESTIONS: [q: string, a: string][] = [
  [
    'How much does a system cost?',
    "It depends on your car and the system. Enter your year, make and model to see the installed price of every system we've engineered for it.",
  ],
  [
    'How long does an install take?',
    "Most systems spend a few days in the shop. Custom work takes longer, and we'll tell you how long when we plan it.",
  ],
  [
    'Is the work guaranteed?',
    "Yes, for as long as you own the vehicle. If something we installed stops working because of how we installed it, we fix it at no charge. Work that someone else changes afterward isn't covered. Parts carry their manufacturer's warranty, which is between you and the manufacturer. For some brands, such as Helix and Sundown, we handle the claim for you.",
  ],
  [
    "Will it affect my car's warranty?",
    "Under US law, adding an aftermarket system doesn't void your car's warranty by itself. The manufacturer would have to show that the installation caused the problem.",
  ],
  ['Can I keep my factory head unit?', 'Yes, or we can replace it. Either way, everything tied to it keeps working.'],
  ['Will my phone still work?', 'Yes. Calls, voice commands and music come through the new system.'],
  ['Can I buy parts without installation?', "Yes. Call or text us with what you're looking for."],
]

function QuestionWeb({ q, a }: { q: string; a: string }) {
  const qSize = useFluidPx(type.h5)
  const aSize = useFluidPx(type.body)
  return React.createElement(
    'details',
    { style: { borderTop: `1px solid ${colors.line}`, padding: '16px 0' } },
    React.createElement(
      'summary',
      {
        style: {
          cursor: 'pointer',
          fontFamily: fonts.body,
          fontWeight: 700,
          fontSize: qSize,
          color: colors.ink,
          listStylePosition: 'inside',
        },
      },
      q,
    ),
    React.createElement(
      'p',
      {
        style: {
          margin: '12px 0 0',
          fontFamily: fonts.body,
          fontSize: aSize,
          lineHeight: 1.58,
          color: colors.body,
          maxWidth: 760,
        },
      },
      a,
    ),
  )
}

export function CommonQuestions() {
  return (
    <Section>
      <Container>
        <View nativeID="questions">
          <SectionIntro index="07" label="Questions" heading="Common questions" paddingBottom={12} />
          <View style={{ maxWidth: 900 } as any}>
            {QUESTIONS.map(([q, a]) =>
              IS_WEB ? (
                <QuestionWeb key={q} q={q} a={a} />
              ) : (
                <View key={q} style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 16, gap: 8 }}>
                  <Heading level="h5" as={3}>
                    {q}
                  </Heading>
                  <BodyText>{a}</BodyText>
                </View>
              ),
            )}
          </View>
        </View>
      </Container>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: QUESTIONS.map(([q, a]) => ({
            '@type': 'Question',
            name: q,
            acceptedAnswer: { '@type': 'Answer', text: a },
          })),
        }}
      />
    </Section>
  )
}

// ── 08 / Articles ───────────────────────────────────────────────────────────
// Only articles that exist. Add a row here when one is published.
const ARTICLES: [title: string, dek: string, href: string][] = [
  [
    'The Sub Value Frontier',
    "Plot every subwoofer's measured output against its installed price and a curve emerges. The bend is where added spend stops buying bass you can hear. We build to the bend.",
    '/article',
  ],
]

export function Articles() {
  return (
    <Section>
      <Container>
        <View nativeID="articles">
          <SectionIntro
            index="08"
            label="Articles"
            heading="The reasoning behind our systems"
            body="Every engineering call we make comes from measurement. These write-ups walk through the tests and the data behind them."
          />
          <Grid cols={3}>
            {ARTICLES.map(([title, dek, href]) => (
              <Tile key={title}>
                <Heading level="h4" as={3}>
                  {title}
                </Heading>
                <BodyText>{dek}</BodyText>
                <Link variant="door" href={href}>
                  Read the article
                </Link>
              </Tile>
            ))}
          </Grid>
        </View>
      </Container>
    </Section>
  )
}

// ── Closing band: the finder again, for the visitor who read everything ─────
export function ClosingFinder({ children }: { children: React.ReactNode }) {
  // The last band before the footer: give it the same room below as a section
  // gets above, so the button doesn't sit on the footer's edge.
  const bottom = useFluidPx(space.sectionTop)
  return (
    <Section style={{ paddingBottom: bottom }}>
      <Container>
        <SectionIntro
          label="Find your car"
          heading="See what we'd build for your car."
          body={SITE.phone ? `Or ${callLabel.toLowerCase()} ${SITE.phoneDisplay ?? ''}.` : undefined}
        />
        {children}
      </Container>
    </Section>
  )
}
