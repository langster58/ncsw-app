import { useEffect, useState } from 'react'
import { Platform, useWindowDimensions, type ScaledSize } from 'react-native'

// useViewport — useWindowDimensions that is safe for the static web build.
//
// The website's pages are rendered to HTML at build time, where there is no
// window: react-native-web reports a 0×0 viewport, so every width check picks
// the phone layout (hamburger menu, full-width copy, …). If the browser's first
// render used the real width instead, the markup would differ from that HTML
// and React would throw error #418 and rebuild the page from scratch.
//
// So on web this reports the build-time size until the page has hydrated, then
// the real size. After the first hydration the flag stays set, so components
// mounted later (route changes, modals) get the real size immediately.
// Native apps have no server render and always get the live size.

const BUILD_TIME_SIZE: ScaledSize = { width: 0, height: 0, scale: 1, fontScale: 1 }
let hydrated = Platform.OS !== 'web'

export function useViewport(): ScaledSize {
  const live = useWindowDimensions()
  const [ready, setReady] = useState(hydrated)
  useEffect(() => {
    hydrated = true
    if (!ready) setReady(true)
  }, [ready])
  return ready ? live : BUILD_TIME_SIZE
}
