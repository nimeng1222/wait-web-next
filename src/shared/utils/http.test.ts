import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getErrorMessage,
  isRecord,
  expectRecord,
  expectString,
  expectNumber,
  expectBoolean,
  expectArray,
  optionalString,
  optionalBoolean,
  optionalNumber,
  asJsonRequest,
  ApiError,
  requestRaw,
  requestJsonWithHeaders,
} from './http'

describe('getErrorMessage', () => {
  it('returns message from object body', () => {
    expect(getErrorMessage({ message: 'bad request' }, 'fallback')).toBe('bad request')
  })

  it('returns string body if present', () => {
    expect(getErrorMessage('plain error', 'fallback')).toBe('plain error')
  })

  it('falls back when body has no usable message', () => {
    expect(getErrorMessage({ code: 500 }, 'fallback')).toBe('fallback')
    expect(getErrorMessage({}, 'fallback')).toBe('fallback')
    expect(getErrorMessage('', 'fallback')).toBe('fallback')
    expect(getErrorMessage(null, 'fallback')).toBe('fallback')
  })
})

describe('isRecord', () => {
  it('validates object input', () => {
    expect(isRecord({ a: 1 })).toBe(true)
    expect(isRecord(null)).toBe(false)
    expect(isRecord([])).toBe(false)
    expect(isRecord('string')).toBe(false)
    expect(isRecord(123)).toBe(false)
  })
})

describe('expectRecord', () => {
  it('returns object when valid', () => {
    expect(expectRecord({ a: 1 })).toEqual({ a: 1 })
  })

  it('throws on invalid input', () => {
    expect(() => expectRecord(null)).toThrow()
    expect(() => expectRecord([])).toThrow()
  })
})

describe('primitive validators', () => {
  it('expectString', () => {
    expect(expectString('ok')).toBe('ok')
    expect(() => expectString(1)).toThrow()
  })

  it('expectNumber', () => {
    expect(expectNumber(123)).toBe(123)
    expect(() => expectNumber(NaN)).toThrow()
  })

  it('expectBoolean', () => {
    expect(expectBoolean(true)).toBe(true)
    expect(expectBoolean(false)).toBe(false)
    expect(() => expectBoolean('true')).toThrow()
  })

  it('expectArray', () => {
    expect(expectArray([1, 2, 3])).toEqual([1, 2, 3])
    expect(() => expectArray({})).toThrow()
  })
})

describe('optional parsers', () => {
  it('returns undefined for nullish values', () => {
    expect(optionalString(undefined)).toBeUndefined()
    expect(optionalString(null)).toBeUndefined()
    expect(optionalString('x')).toBe('x')
  })

  it('optionalBoolean handles false correctly', () => {
    expect(optionalBoolean(undefined)).toBeUndefined()
    expect(optionalBoolean(null)).toBeUndefined()
    expect(optionalBoolean(false)).toBe(false)
    expect(optionalBoolean(true)).toBe(true)
  })

  it('optionalNumber', () => {
    expect(optionalNumber(undefined)).toBeUndefined()
    expect(optionalNumber(null)).toBeUndefined()
    expect(optionalNumber(3.14)).toBe(3.14)
  })
})

describe('asJsonRequest', () => {
  it('serializes body as JSON string', () => {
    const req = asJsonRequest({ a: 1 }, { method: 'POST' })
    expect(req.method).toBe('POST')
    expect(req.body).toBe('{"a":1}')
  })

  it('omits body when undefined', () => {
    const req = asJsonRequest(undefined, { method: 'GET' })
    expect(req.body).toBeUndefined()
    expect(req.method).toBe('GET')
  })
})

// review C7：requestRaw / requestJsonWithHeaders 的回归保护。
// 这两个封装的语义关键点是「带 401 自动登录兜底」——原裸 fetch 调用点漏掉了这一点。
describe('requestRaw 401 fallback', () => {
  let originalFetch: typeof globalThis.fetch

  beforeEach(() => {
    originalFetch = globalThis.fetch
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  function mockFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
    const response = new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    })
    globalThis.fetch = vi.fn(async () => response) as unknown as typeof globalThis.fetch
  }

  it('dispatches wait:unauthorized on 401 (non-login endpoint)', async () => {
    mockFetch(401, { message: 'session expired' })
    const handler = vi.fn()
    window.addEventListener('wait:unauthorized', handler)

    await expect(requestRaw('/api/admin/something')).rejects.toThrow(ApiError)
    expect(handler).toHaveBeenCalledTimes(1)
    window.removeEventListener('wait:unauthorized', handler)
  })

  it('does NOT dispatch wait:unauthorized on /api/login 401 (业务错误)', async () => {
    mockFetch(401, { message: 'wrong password' })
    const handler = vi.fn()
    window.addEventListener('wait:unauthorized', handler)

    await expect(requestRaw('/api/login')).rejects.toThrow(ApiError)
    expect(handler).not.toHaveBeenCalled()
    window.removeEventListener('wait:unauthorized', handler)
  })

  it('returns Response on success (for blob readers)', async () => {
    mockFetch(200, { ok: true })
    const response = await requestRaw('/api/admin/blob')
    expect(response).toBeInstanceOf(Response)
  })

  it('keeps multipart content type browser-managed', async () => {
    mockFetch(200, { ok: true })
    const form = new FormData()
    form.append('file', new Blob(['theme']), 'theme.zip')

    await requestRaw('/api/admin/theme/upload', { method: 'PUT', body: form })
    const init = vi.mocked(globalThis.fetch).mock.calls[0]?.[1]
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false)
  })

  it('does not throw when csrf_token cookie contains malformed percent-encoding', async () => {
    mockFetch(200, { ok: true })
    document.cookie = 'csrf_token=%E0%A4%A; path=/'
    try {
      await expect(requestRaw('/api/admin/action', { method: 'POST' })).resolves.toBeInstanceOf(Response)
      const init = vi.mocked(globalThis.fetch).mock.calls[0]?.[1]
      expect(new Headers(init?.headers).has('X-CSRF-Token')).toBe(false)
    } finally {
      document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
    }
  })

  it('attaches X-CSRF-Token header from csrf_token cookie on unsafe methods', async () => {
    mockFetch(200, { ok: true })
    document.cookie = 'csrf_token=valid-token-abc; path=/'
    try {
      await requestRaw('/api/admin/action', { method: 'POST' })
      const init = vi.mocked(globalThis.fetch).mock.calls[0]?.[1]
      expect(new Headers(init?.headers).get('X-CSRF-Token')).toBe('valid-token-abc')
    } finally {
      document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
    }
  })
})

describe('requestJsonWithHeaders', () => {
  let originalFetch: typeof globalThis.fetch

  beforeEach(() => {
    originalFetch = globalThis.fetch
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('returns parsed body along with response headers (X-Page / X-Total-Count etc.)', async () => {
    const response = new Response(JSON.stringify([{ uuid: 'a' }, { uuid: 'b' }]), {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'X-Page': '2',
        'X-Total-Count': '42',
      },
    })
    globalThis.fetch = vi.fn(async () => response) as unknown as typeof globalThis.fetch

    const { data, headers, status } = await requestJsonWithHeaders(
      '/api/admin/client/list',
      {},
      (body) => (Array.isArray(body) ? body : []),
    )
    expect(status).toBe(200)
    expect(data).toHaveLength(2)
    expect(headers.get('X-Page')).toBe('2')
    expect(headers.get('X-Total-Count')).toBe('42')
  })

  it('dispatches wait:unauthorized on 401 (same fallback as requestJson)', async () => {
    const response = new Response(JSON.stringify({ message: 'session expired' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })
    globalThis.fetch = vi.fn(async () => response) as unknown as typeof globalThis.fetch
    const handler = vi.fn()
    window.addEventListener('wait:unauthorized', handler)

    await expect(requestJsonWithHeaders('/api/admin/list', {}, (b) => b)).rejects.toThrow(ApiError)
    expect(handler).toHaveBeenCalledTimes(1)
    window.removeEventListener('wait:unauthorized', handler)
  })
})
