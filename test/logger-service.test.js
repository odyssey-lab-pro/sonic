const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { root } = require('./helpers');

const app = require(path.join(root, 'services/logger/index.js'));
const marker = 'logger-service-test-marker';

function captureStdout() {
  const original = process.stdout.write;
  const chunks = [];
  process.stdout.write = function write(chunk, ...rest) {
    if (String(chunk).includes(marker)) {
      chunks.push(String(chunk));
      return true;
    }
    return original.call(process.stdout, chunk, ...rest);
  };
  return { chunks, stop: () => { process.stdout.write = original; } };
}

async function post(payload) {
  const capture = captureStdout();
  try {
    const res = await app.inject({ method: 'POST', url: '/log', payload });
    return { res, chunks: capture.chunks };
  } finally {
    capture.stop();
  }
}

test.after(() => app.close());

test('GET /healthz answers ok', async () => {
  const res = await app.inject({ url: '/healthz' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, 'ok');
});

test('an array of entries is written as newline-separated JSON in one chunk', async () => {
  const { res, chunks } = await post([{ marker, n: 1 }, { marker, n: 2 }]);
  assert.equal(res.statusCode, 204);
  assert.equal(chunks.length, 1);
  assert.deepEqual(chunks[0].trimEnd().split('\n').map((line) => JSON.parse(line).n), [1, 2]);
  assert.ok(chunks[0].endsWith('\n'));
});

test('a single object is accepted', async () => {
  const { res, chunks } = await post({ marker, msg: 'one' });
  assert.equal(res.statusCode, 204);
  assert.equal(chunks.length, 1);
  assert.equal(JSON.parse(chunks[0]).msg, 'one');
});

test('entries that are not objects are dropped', async () => {
  const { res, chunks } = await post([{ marker, keep: true }, 'text', null, 42]);
  assert.equal(res.statusCode, 204);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].trimEnd().split('\n').length, 1);
});

test('an empty array writes nothing', async () => {
  const { res, chunks } = await post([]);
  assert.equal(res.statusCode, 204);
  assert.equal(chunks.length, 0);
});
