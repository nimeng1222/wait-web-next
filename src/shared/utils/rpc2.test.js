// Unit tests for rpc2 pure logic (zero dependencies)

import { strictEqual, deepStrictEqual, ok } from 'node:assert';

function isRecord(value) {
  return typeof value === 'object' && value !== null;
}

function isValidJSONRPCId(value) {
  return value === null || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
}

function isValidJSONRPCError(value) {
  return isRecord(value) && typeof value.code === 'number' && typeof value.message === 'string';
}

function parseJSONRPCResponse(value) {
  if (!isRecord(value) || value.jsonrpc !== '2.0' || !isValidJSONRPCId(value.id)) {
    throw new Error('Invalid RPC2 response envelope');
  }

  const hasResult = Object.prototype.hasOwnProperty.call(value, 'result');
  const hasError = Object.prototype.hasOwnProperty.call(value, 'error');

  if (hasResult === hasError) {
    throw new Error('Invalid RPC2 response payload');
  }

  if (hasError) {
    if (!isValidJSONRPCError(value.error)) {
      throw new Error('Invalid RPC2 error payload');
    }
    return value;
  }

  return value;
}

function parseJSONRPCBatchResponse(value) {
  if (!Array.isArray(value)) {
    throw new Error('Invalid RPC2 batch response payload');
  }
  return value.map((entry) => parseJSONRPCResponse(entry));
}

function shouldSuppressReconnectForCloseCode(code) {
  if (code === 1000 || code === 1001 || code === 1008) return true;
  if (code >= 4001 && code <= 4999) return true;
  return false;
}

function buildDisconnectMessage(code, reason) {
  const normalizedReason = typeof reason === 'string' ? reason.trim() : '';
  switch (code) {
    case 1000:
      return normalizedReason || 'WebSocket 连接已正常关闭';
    case 1001:
      return normalizedReason || 'WebSocket 连接已关闭，服务端正在离线';
    case 1008:
      return normalizedReason || 'WebSocket 连接被服务端策略拒绝 (1008)';
    case 1011:
      return normalizedReason || 'WebSocket 连接因服务端内部错误关闭 (1011)';
    default:
      if (code >= 4001 && code <= 4999) {
        return normalizedReason || `WebSocket 连接被服务端拒绝 (code=${code})`;
      }
      return normalizedReason || `WebSocket 连接已关闭 (code=${code})`;
  }
}

function test(name, fn) {
  try {
    fn();
    console.log('  ✓ ' + name);
  } catch (err) {
    console.error('  ✗ ' + name + ': ' + err.message);
    process.exitCode = 1;
  }
}

console.log('\nshared/utils/rpc2:');

test('isValidJSONRPCId accepts string/number/null and rejects NaN/object', () => {
  strictEqual(isValidJSONRPCId('abc'), true);
  strictEqual(isValidJSONRPCId(1), true);
  strictEqual(isValidJSONRPCId(null), true);
  strictEqual(isValidJSONRPCId(NaN), false);
  strictEqual(isValidJSONRPCId({}), false);
});

test('parseJSONRPCResponse accepts success envelope', () => {
  const input = { jsonrpc: '2.0', result: { ok: true }, id: 1 };
  const out = parseJSONRPCResponse(input);
  deepStrictEqual(out, input);
});

test('parseJSONRPCResponse accepts error envelope', () => {
  const input = { jsonrpc: '2.0', error: { code: -32601, message: 'Method not found' }, id: 'x' };
  const out = parseJSONRPCResponse(input);
  deepStrictEqual(out, input);
});

test('parseJSONRPCResponse rejects invalid envelopes', () => {
  let threw = false;
  try { parseJSONRPCResponse({ result: 1, id: 1 }); } catch { threw = true; }
  ok(threw);

  threw = false;
  try { parseJSONRPCResponse({ jsonrpc: '2.0', result: 1, error: { code: 1, message: 'x' }, id: 1 }); } catch { threw = true; }
  ok(threw);

  threw = false;
  try { parseJSONRPCResponse({ jsonrpc: '2.0', id: 1 }); } catch { threw = true; }
  ok(threw);
});

test('parseJSONRPCBatchResponse validates array payload', () => {
  const input = [
    { jsonrpc: '2.0', result: 1, id: 1 },
    { jsonrpc: '2.0', error: { code: -32602, message: 'bad params' }, id: 2 },
  ];
  const out = parseJSONRPCBatchResponse(input);
  deepStrictEqual(out, input);

  let threw = false;
  try { parseJSONRPCBatchResponse({}); } catch { threw = true; }
  ok(threw);
});

test('shouldSuppressReconnectForCloseCode follows policy', () => {
  strictEqual(shouldSuppressReconnectForCloseCode(1000), true);
  strictEqual(shouldSuppressReconnectForCloseCode(1001), true);
  strictEqual(shouldSuppressReconnectForCloseCode(1008), true);
  strictEqual(shouldSuppressReconnectForCloseCode(4001), true);
  strictEqual(shouldSuppressReconnectForCloseCode(4999), true);
  strictEqual(shouldSuppressReconnectForCloseCode(1011), false);
  strictEqual(shouldSuppressReconnectForCloseCode(3000), false);
});

test('buildDisconnectMessage prioritizes reason and has stable defaults', () => {
  strictEqual(buildDisconnectMessage(1000, ''), 'WebSocket 连接已正常关闭');
  strictEqual(buildDisconnectMessage(1001, ''), 'WebSocket 连接已关闭，服务端正在离线');
  strictEqual(buildDisconnectMessage(1008, ''), 'WebSocket 连接被服务端策略拒绝 (1008)');
  strictEqual(buildDisconnectMessage(1011, ''), 'WebSocket 连接因服务端内部错误关闭 (1011)');
  strictEqual(buildDisconnectMessage(4002, ''), 'WebSocket 连接被服务端拒绝 (code=4002)');
  strictEqual(buildDisconnectMessage(3200, ''), 'WebSocket 连接已关闭 (code=3200)');
  strictEqual(buildDisconnectMessage(3200, 'custom reason'), 'custom reason');
});

console.log('');