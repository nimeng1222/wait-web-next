import '@testing-library/jest-dom/vitest'

// review-2026-11-30: Node 25+ exposes a non-functional global localStorage/sessionStorage stub
// when --localstorage-file is not configured, shadowing jsdom's Storage in Vitest.
// Ensure both globalThis and window expose a working Storage implementation on Node 22 and Node 25+.
function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    key(index: number) {
      if (index < 0 || index >= store.size) return null
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value))
    },
  }
}

function isWorkingStorage(candidate: unknown): candidate is Storage {
  if (!candidate || typeof candidate !== 'object') return false
  const storage = candidate as Partial<Storage>
  return (
    typeof storage.getItem === 'function' &&
    typeof storage.setItem === 'function' &&
    typeof storage.removeItem === 'function' &&
    typeof storage.clear === 'function'
  )
}

function ensureStorage(name: 'localStorage' | 'sessionStorage') {
  const win = typeof window !== 'undefined' ? window : undefined
  const globalCandidate = globalThis[name]
  const windowCandidate = win?.[name]

  const working = isWorkingStorage(windowCandidate)
    ? windowCandidate
    : isWorkingStorage(globalCandidate)
      ? globalCandidate
      : createMemoryStorage()

  if (!isWorkingStorage(globalCandidate)) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value: working,
    })
  }
  if (win && !isWorkingStorage(windowCandidate)) {
    Object.defineProperty(win, name, {
      configurable: true,
      writable: true,
      value: working,
    })
  }
}

ensureStorage('localStorage')
ensureStorage('sessionStorage')
