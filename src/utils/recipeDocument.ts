export const MAX_RECIPE_DOCUMENT_BYTES = 10 * 1024 * 1024

const mediaTypeByExtension: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
}

const allowedMediaTypes = new Set(Object.values(mediaTypeByExtension))

type FileIdentity = Pick<File, 'name' | 'type'>

export type PreparedRecipeDocument = {
  base64: string
  mediaType: string
}

const fileExtension = (name: string): string => name.split('.').pop()?.toLowerCase() ?? ''

export const resolveRecipeDocumentMediaType = (file: FileIdentity): string | null => {
  const declaredType = file.type.trim().toLowerCase()
  if (allowedMediaTypes.has(declaredType)) return declaredType
  return mediaTypeByExtension[fileExtension(file.name)] ?? null
}

const readAsBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Lecture du document impossible.'))
    reader.onload = () => {
      const result = String(reader.result || '')
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result)
    }
    reader.readAsDataURL(blob)
  })

export const prepareRecipeDocument = async (file: File): Promise<PreparedRecipeDocument> => {
  const mediaType = resolveRecipeDocumentMediaType(file)
  if (!mediaType) {
    throw new Error('Utilise un PDF ou une image JPEG, PNG, WebP, GIF, HEIC, HEIF, AVIF, BMP ou TIFF.')
  }
  if (file.size > MAX_RECIPE_DOCUMENT_BYTES) {
    throw new Error('Le document ne doit pas dépasser 10 Mo.')
  }

  return {
    base64: await readAsBase64(file),
    mediaType,
  }
}
