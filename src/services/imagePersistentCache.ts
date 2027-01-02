interface CachedImage {
  key: string
  blob: Blob
  expiresAt: number
  accessedAt: number
}

const databaseName = 'rekipe-protected-images-v1'
const storeName = 'images'
const maxEntries = 100
const maxBytes = 32 * 1024 * 1024
let generation = 0

const openDatabase = (): Promise<IDBDatabase | null> => new Promise((resolve) => {
  if (typeof indexedDB === 'undefined') return resolve(null)
  try {
    let settled = false
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName, { keyPath: 'key' })
    }
    request.onsuccess = () => {
      if (settled) { request.result.close(); return }
      settled = true
      resolve(request.result)
    }
    request.onerror = request.onblocked = () => { settled = true; resolve(null) }
  } catch {
    resolve(null)
  }
})

const read = async (key: string): Promise<{ blob: Blob; expiresAt: number } | null> => {
  const requestGeneration = generation
  const db = await openDatabase()
  if (!db) return null
  if (generation !== requestGeneration) { db.close(); return null }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      const request = store.get(key)
      let result: { blob: Blob; expiresAt: number } | null = null
      request.onsuccess = () => {
        const entry = request.result as CachedImage | undefined
        if (!entry || !(entry.blob instanceof Blob)) return
        if (entry.expiresAt <= Date.now()) { store.delete(key); return }
        result = { blob: entry.blob, expiresAt: entry.expiresAt }
        store.put({ ...entry, accessedAt: Date.now() })
      }
      tx.oncomplete = () => { db.close(); resolve(requestGeneration === generation ? result : null) }
      tx.onerror = tx.onabort = () => { db.close(); resolve(null) }
    } catch { db.close(); resolve(null) }
  })
}

const write = async (key: string, blob: Blob, ttlMs: number, isCurrent: () => boolean = () => true): Promise<void> => {
  if (blob.size > maxBytes || ttlMs <= 0) return
  const requestGeneration = generation
  const db = await openDatabase()
  if (!db) return
  if (generation !== requestGeneration || !isCurrent()) { db.close(); return }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      const request = store.getAll()
      request.onsuccess = () => {
        if (generation !== requestGeneration || !isCurrent()) return
        const now = Date.now()
        const entries = (request.result as CachedImage[]).filter((entry) => {
          if (entry.key === key || entry.expiresAt <= now || !(entry.blob instanceof Blob)) {
            store.delete(entry.key)
            return false
          }
          return true
        }).sort((left, right) => left.accessedAt - right.accessedAt)
        let bytes = entries.reduce((total, entry) => total + entry.blob.size, 0)
        while (entries.length >= maxEntries || bytes + blob.size > maxBytes) {
          const oldest = entries.shift()
          if (!oldest) break
          bytes -= oldest.blob.size
          store.delete(oldest.key)
        }
        store.put({ key, blob, expiresAt: now + ttlMs, accessedAt: now } satisfies CachedImage)
      }
      tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); resolve() }
    } catch { db.close(); resolve() }
  })
}

const clear = async (): Promise<void> => {
  generation += 1
  const db = await openDatabase()
  if (!db) return
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite')
      tx.objectStore(storeName).clear()
      tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); resolve() }
    } catch { db.close(); resolve() }
  })
}

export const imagePersistentCache = { read, write, clear }

export const imageCacheKey = (subject: string | null | undefined, tenant: string | null, url: string): string | null => (
  subject && tenant ? JSON.stringify([subject, tenant, url]) : null
)

export const imageCacheLifetime = (cacheControl: string | null): number => {
  if (!cacheControl || /(?:^|,)\s*(?:no-store|no-cache)\b/i.test(cacheControl)) return 0
  const seconds = cacheControl.match(/(?:^|,)\s*max-age\s*=\s*(\d+)/i)?.[1]
  return seconds ? Math.min(Number(seconds) * 1000, 60 * 60_000) : 0
}
