import React from 'react'
import { Image, View } from 'react-native'
import { colors } from '@/ui'
import VEHICLE_IMAGES from '@/lib/vehicle-images.json'

// One photo per make and model (assets/vehicles images, web-sized into
// /images/vehicles). Variants without their own photo share the family's
// (an F-150 Hybrid shows the F-150). A model with no photo shows nothing.
const MAP = VEHICLE_IMAGES as Record<string, string>

export function vehicleImage(make?: string | null, model?: string | null): string | null {
  const file = make && model ? MAP[`${make}|${model}`] : undefined
  return file ? `/images/vehicles/${file}.webp` : null
}

export function CarPhoto({ make, model, alt }: { make?: string | null; model?: string | null; alt: string }) {
  const src = vehicleImage(make, model)
  if (!src) return null
  return (
    <View style={{ width: '100%', maxWidth: 720, aspectRatio: 3 / 2, backgroundColor: colors.white, overflow: 'hidden' }}>
      <Image source={{ uri: src }} accessibilityLabel={alt} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
    </View>
  )
}
