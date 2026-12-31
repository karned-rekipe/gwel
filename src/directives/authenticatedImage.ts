import type { ObjectDirective } from 'vue'

import { appConfig } from '@/config/env'
import { buildAuthorizedHeaders } from '@/services/http'
import { ImageRequestPool } from '@/utils/imageRequestPool'

type ImageState = {
  cancel: (() => void) | null
  observer: IntersectionObserver | null
  objectUrl: string | null
  sourceUrl: string | null
}

const imageStates = new WeakMap<HTMLImageElement, ImageState>()
const requests = new ImageRequestPool(4)

const browserOrigin = (): string => window.location.origin

export const isProtectedMediaUrl = (value: string): boolean => {
  try {
    const url = new URL(value, browserOrigin())
    const mediaBase = new URL(appConfig.services.mediaApiBaseUrl, browserOrigin())
    const mediaPath = mediaBase.pathname.replace(/\/$/, '')

    if (url.origin !== mediaBase.origin) return false
    return url.pathname === mediaPath || url.pathname.startsWith(`${mediaPath}/`)
  } catch {
    return false
  }
}

const releaseState = (state: ImageState): void => {
  state.observer?.disconnect()
  state.observer = null
  state.cancel?.()
  state.cancel = null
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl)
  state.objectUrl = null
}

const loadImage = async (element: HTMLImageElement, sourceUrl: string | null): Promise<void> => {
  const normalizedSource = sourceUrl?.trim() || null
  const currentState = imageStates.get(element)
  if (currentState?.sourceUrl === normalizedSource) return

  const state: ImageState = currentState ?? {
    cancel: null,
    observer: null,
    objectUrl: null,
    sourceUrl: null,
  }
  releaseState(state)
  state.sourceUrl = normalizedSource
  imageStates.set(element, state)

  element.removeAttribute('data-rekipe-image-error')
  if (!normalizedSource) {
    element.removeAttribute('src')
    return
  }

  if (!isProtectedMediaUrl(normalizedSource)) {
    element.src = normalizedSource
    return
  }

  // Avoid briefly rendering an image from the previously selected tenant.
  element.removeAttribute('src')
  let cancelled = false
  let release: (() => void) | null = null
  state.cancel = () => { cancelled = true; release?.() }

  const start = async (): Promise<void> => {
    if (cancelled) return
    state.observer?.disconnect()
    state.observer = null
    try {
      const headers = await buildAuthorizedHeaders()
      if (cancelled) return
      // Include identity and tenant in the transient key: never share private
      // media across authorization contexts, even when URLs are identical.
      const key = JSON.stringify([normalizedSource, headers.Authorization ?? '', headers['X-Rekipe-Tenant-Id'] ?? ''])
      const acquired = requests.acquire(key, async (signal) => {
        const response = await fetch(normalizedSource, { headers, signal })
        if (!response.ok) throw new Error(`Media request failed with status ${response.status}`)
        return response.blob()
      })
      release = acquired.release
      const blob = await acquired.promise
      if (cancelled) return
      const objectUrl = URL.createObjectURL(blob)
      state.objectUrl = objectUrl
      element.src = objectUrl
    } catch (error: unknown) {
      if (cancelled) return
      element.setAttribute('data-rekipe-image-error', 'true')
      element.dispatchEvent(new CustomEvent('rekipe-media-error', { detail: error }))
    } finally {
      release?.()
    }
  }

  if (typeof IntersectionObserver !== 'undefined') {
    state.observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void start()
    }, { rootMargin: '300px' })
    state.observer.observe(element)
  } else {
    void start()
  }
}

export const authenticatedImage: ObjectDirective<HTMLImageElement, string | null | undefined> = {
  mounted(element, binding) {
    void loadImage(element, binding.value ?? null)
  },
  updated(element, binding) {
    void loadImage(element, binding.value ?? null)
  },
  unmounted(element) {
    const state = imageStates.get(element)
    if (state) releaseState(state)
    imageStates.delete(element)
  },
}
