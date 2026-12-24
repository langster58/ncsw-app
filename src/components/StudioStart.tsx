import React from 'react'
import { Platform, Text, View } from 'react-native'
import { colors, fonts } from '@/ui'

const studio = 'https://ncsw-studio-silverado.heartymochi2048.chatgpt.site/'

// Send only the public catalog label. Studio handles sign-in and confirms the
// vehicle and service before any project exists. Never forward the current URL.
export function StudioStart({ vehicle, home = false }: { vehicle: string; home?: boolean }) {
  if (Platform.OS !== 'web') return null
  const label = vehicle.trim().replace(/\s+/g, ' ')
  const params = new URLSearchParams({ start: home ? 'home' : 'vehicle' })
  if (label && label.length <= 80 && !/[<>@]|https?:|\b[A-HJ-NPR-Z0-9]{17}\b/i.test(label)) params.set('vehicle', label)
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.tableLineStrong, paddingTop: 16, gap: 6 }}>
      {React.createElement('a', {
        href: studio + '?' + params.toString(),
        referrerPolicy: 'no-referrer',
        style: { fontFamily: fonts.body, color: colors.accent, fontSize: 18, fontWeight: 600, lineHeight: '26px', textUnderlineOffset: 4, alignSelf: 'flex-start' },
      }, 'Start a private project in Studio →')}
      <Text style={{ fontFamily: fonts.body, color: colors.gray, fontSize: 15, lineHeight: 22 }}>
        {label ? 'Bring your vehicle into Studio.' : 'Plan an installation, flat pack or DIY build.'} Sign in with ChatGPT to save your plan and request a test quote. No payment required.
      </Text>
    </View>
  )
}
