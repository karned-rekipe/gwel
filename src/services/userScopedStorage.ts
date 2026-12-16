type MutableStorage = Pick<Storage, 'key' | 'length' | 'removeItem'>

const USER_SCOPED_EXACT_KEYS = new Set([
  'rekipe.access_token',
  'rekipe.active_tenant_id',
])

const USER_SCOPED_PREFIXES = [
  'rekipe:',
  'rekipe.chat.session.',
  'rekipe.oidc_transaction.',
]

export const isUserScopedStorageKey = (key: string): boolean => (
  USER_SCOPED_EXACT_KEYS.has(key)
  || USER_SCOPED_PREFIXES.some((prefix) => key.startsWith(prefix))
)

export const clearUserScopedStorage = (storage: MutableStorage): void => {
  const keys: string[] = []
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (key && isUserScopedStorageKey(key)) keys.push(key)
    }
  } catch {
    return
  }

  keys.forEach((key) => {
    try {
      storage.removeItem(key)
    } catch {
      // Logging out remains best effort when a browser storage backend is unavailable.
    }
  })
}
