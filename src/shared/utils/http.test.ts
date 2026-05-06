import { describe, it, expect } from 'vitest'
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
