import React, { useEffect } from 'react'
import { Platform, ScrollView, View } from 'react-native'
import Head from 'expo-router/head'
import { router, useLocalSearchParams } from 'expo-router'
import { Container, Heading, Lead, colors, fluid, useFluidPx } from '@/ui'
import { SiteNav } from '@/components/SiteNav'
import { Footer } from '@/components/Footer'
import { Breadcrumb } from '@/components/Breadcrumb'
import { VehicleFinder } from '@/components/VehicleFinder'
import { readAnswers, vehicleHref } from '@/lib/packages'

// /packages used to hold the whole car picker and the system list. Those are now
// the vehicle and trim pages (Home / Vehicle / Trim / System, Brett 2026-12-12).
// An old link with a car in it goes on to that car's page; without one, this page
// asks for the car.

const outerStyle: any = Platform.OS === 'web'
  ? { height: '100dvh', flexDirection: 'column' }
  : { flex: 1, flexDirection: 'column' }

export default function PackagesScreen() {
  const a = readAnswers(useLocalSearchParams())
  const to = a.year && a.make && a.model ? vehicleHref(a) : ''
  useEffect(() => {
    if (!to) return
    const t = setTimeout(() => router.replace(to as any), 0)
    return () => clearTimeout(t)
  }, [to])
  const gap = useFluidPx(fluid(20, 14))
  const padY = useFluidPx(fluid(56, 32))
  return (
    <>
      <Head>
        <title>Find your car — North Coast Soundworks</title>
        <meta name="description" content="Pick your car to see the sound systems designed for it." />
      </Head>
      <View style={outerStyle}>
        <SiteNav />
        <ScrollView style={{ flex: 1, backgroundColor: colors.white }} contentContainerStyle={{ flexGrow: 1 }}>
          <Container>
            <Breadcrumb items={[{ label: 'Home', href: '/' }, { label: 'Find your car' }]} />
            <View style={{ paddingVertical: padY, gap } as any}>
              <Heading level="h2" as={1}>Built for your exact car.</Heading>
              <Lead>Pick your car to see the systems designed for it.</Lead>
              <VehicleFinder />
            </View>
          </Container>
          <Footer />
        </ScrollView>
      </View>
    </>
  )
}
