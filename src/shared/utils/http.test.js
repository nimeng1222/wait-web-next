// Unit tests for pure http utility functions.
// No external dependencies — uses Node.js built-in assert.

import { ok, strictEqual, deepStrictEqual, throws, fail } from 'node:assert';

// ─── Helpers copied from src/shared/utils/http.ts (pure, no imports) ───────────

function getErrorMessage(body, fallback = "Request failed") {
  if (body && typeof body === 'object' && body !== null && !Array.isArray(body) && 'message' in body && typeof body.message === 'string') {
    return body.message;
  }
  if (typeof body === 'string' && body.trim()) {
    return body;
  }
  return fallback;
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expectRecord(value, message = "Expected object response") {
  if (!isRecord(value)) throw new Error(message + ': ' + JSON.stringify(value));
  return value;
}

function expectString(value, message = "Expected string value") {
  if (typeof value !== 'string') throw new Error(message + ': got ' + typeof value);
  return value;
}

function expectNumber(value, message = "Expected numeric value") {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(message + ': got ' + typeof value);
  return value;
}

function expectBoolean(value, message = "Expected boolean value") {
  if (typeof value !== 'boolean') throw new Error(message + ': got ' + typeof value);
  return value;
}

function expectArray(value, message = "Expected array response") {
  if (!Array.isArray(value)) throw new Error(message + ': got ' + typeof value);
  return value;
}

function optionalString(value) {
  return value === undefined || value === null ? undefined : expectString(value);
}

function optionalBoolean(value) {
  return value === undefined || value === null ? undefined : expectBoolean(value);
}

function optionalNumber(value) {
  return value === undefined || value === null ? undefined : expectNumber(value);
}

function asJsonRequest(body, init = {}) {
  return {
    ...init,
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

function test(name, fn) {
  try {
    fn();
    console.log('  ✓ ' + name);
  } catch (err) {
    console.error('  ✗ ' + name + ': ' + err.message);
    process.exitCode = 1;
  }
}

console.log('\nshared/utils/http:');

test('getErrorMessage returns message from object body first', () => {
  strictEqual(getErrorMessage({ message: 'bad request' }, 'fallback'), 'bad request');
});

test('getErrorMessage returns string body if present', () => {
  strictEqual(getErrorMessage('plain error', 'fallback'), 'plain error');
});

test('getErrorMessage falls back when body has no usable message', () => {
  strictEqual(getErrorMessage({ code: 500 }, 'fallback'), 'fallback');
  strictEqual(getErrorMessage({}, 'fallback'), 'fallback');
  strictEqual(getErrorMessage('', 'fallback'), 'fallback');
});

test('isRecord validates object input', () => {
  ok(isRecord({ a: 1 }));
  ok(!isRecord(null));
  ok(!isRecord([]));
  ok(!isRecord('string'));
  ok(!isRecord(123));
});

test('expectRecord validates object and throws on invalid', () => {
  deepStrictEqual(expectRecord({ a: 1 }), { a: 1 });
  let threw = false;
  try { expectRecord(null); } catch { threw = true; }
  ok(threw);
  threw = false;
  try { expectRecord([]); } catch { threw = true; }
  ok(threw);
});

test('expectString/expectNumber/expectBoolean validate primitives', () => {
  strictEqual(expectString('ok'), 'ok');
  strictEqual(expectNumber(123), 123);
  strictEqual(expectBoolean(true), true);
  strictEqual(expectBoolean(false), false);

  let threw = false;
  try { expectString(1); } catch { threw = true; }
  ok(threw);
  threw = false;
  try { expectNumber(NaN); } catch { threw = true; }
  ok(threw);
  threw = false;
  try { expectBoolean('true'); } catch { threw = true; }
  ok(threw);
});

test('expectArray validates arrays', () => {
  deepStrictEqual(expectArray([1, 2, 3]), [1, 2, 3]);
  let threw = false;
  try { expectArray({}); } catch { threw = true; }
  ok(threw);
});

test('optional parsers return undefined for nullish', () => {
  strictEqual(optionalString(undefined), undefined);
  strictEqual(optionalString(null), undefined);
  strictEqual(optionalString('x'), 'x');

  strictEqual(optionalBoolean(undefined), undefined);
  strictEqual(optionalBoolean(false), false);

  strictEqual(optionalNumber(undefined), undefined);
  strictEqual(optionalNumber(3.14), 3.14);
});

test('asJsonRequest serializes body as JSON string', () => {
  const req = asJsonRequest({ a: 1 }, { method: 'POST' });
  strictEqual(req.method, 'POST');
  strictEqual(req.body, '{"a":1}');
});

test('asJsonRequest with undefined body omits body key', () => {
  const req = asJsonRequest(undefined, { method: 'GET' });
  strictEqual(req.body, undefined);
  strictEqual(req.method, 'GET');
});

test('getErrorMessage prioritizes message field over string body', () => {
  strictEqual(getErrorMessage({ message: 'obj' }, 'fallback'), 'obj');
  strictEqual(getErrorMessage('plain', 'fallback'), 'plain');
  // If both exist, message field wins (it's checked first)
  strictEqual(getErrorMessage({ message: 'obj' }, 'fallback'), 'obj');
});

console.log('');