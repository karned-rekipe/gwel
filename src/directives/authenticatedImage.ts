import type { ObjectDirective } from 'vue'

import { appConfig } from '@/config/env'
import { buildAuthorizedHeaders } from '@/services/http'

type ImageState = {
  abortController: AbortController | null
  objectUrl: string | null
  sourceUrl: string | null
}

const imageStates = new WeakMap<HTMLImageElement, ImageState>()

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
  state.abortController?.abort()
  state.abortController = null
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl)
  state.objectUrl = null
}

const loadImage = async (element: HTMLImageElement, sourceUrl: string | null): Promise<void> => {
  const normalizedSource = sourceUrl?.trim() || null
  const currentState = imageStates.get(element)
  if (currentState?.sourceUrl === normalizedSource) return

  const state: ImageState = currentState ?? {
    abortController: null,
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
  const abortController = new AbortController()
  state.abortController = abortController

  try {
    const response = await fetch(normalizedSource, {
      headers: await buildAuthorizedHeaders(),
      signal: abortController.signal,
    })
    if (!response.ok) throw new Error(`Media request failed with status ${response.status}`)

    const objectUrl = URL.createObjectURL(await response.blob())
    if (state.abortController !== abortController || abortController.signal.aborted) {
      URL.revokeObjectURL(objectUrl)
      return
    }

    state.abortController = null
    state.objectUrl = objectUrl
    element.src = objectUrl
  } catch (error: unknown) {
    if (abortController.signal.aborted) return
    state.abortController = null
    element.setAttribute('data-rekipe-image-error', 'true')
    element.dispatchEvent(new CustomEvent('rekipe-media-error', { detail: error }))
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
