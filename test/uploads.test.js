const test = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');
const { withModule } = require('./helpers');

const env = {
  UPLOAD_BUCKET: 'test-bucket',
  UPLOAD_API_KEY: 'correct-key',
  AWS_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'AKIATESTTESTTESTTEST',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
};

async function withApp(options, fn) {
  return withModule('src/uploads.js', options, async (registerUploads) => {
    const app = fastify();
    registerUploads(app, {});
    try {
      return await fn(app);
    } finally {
      await app.close();
    }
  });
}

const presign = (app, payload, key = 'correct-key') =>
  app.inject({
    method: 'POST',
    url: '/uploads/presign',
    headers: key === null ? {} : { 'x-api-key': key },
    payload,
  });

test('nothing is registered when the bucket or key is missing', async () => {
  await withApp({}, async (app) => assert.equal((await app.inject({ url: '/upload' })).statusCode, 404));
  await withApp({ env: { UPLOAD_BUCKET: 'b' } }, async (app) =>
    assert.equal((await app.inject({ url: '/upload' })).statusCode, 404));
});

test('the upload page is served', () =>
  withApp({ env }, async (app) => {
    const res = await app.inject({ url: '/upload' });
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-type'], /text\/html/);
    assert.match(res.body, /Upload a JSON file/);
  }));

test('a missing or wrong API key is rejected with 401', () =>
  withApp({ env }, async (app) => {
    assert.equal((await presign(app, { filename: 'a.json' }, null)).statusCode, 401);
    assert.equal((await presign(app, { filename: 'a.json' }, 'wrong')).statusCode, 401);
    assert.equal((await presign(app, { filename: 'a.json' }, 'correct-key-but-longer')).statusCode, 401);
  }));

test('bad file names are rejected with 400', () =>
  withApp({ env }, async (app) => {
    for (const filename of ['a.txt', '../a.json', 'a b.json', 'a.json.exe', '.json', `${'x'.repeat(101)}.json`]) {
      assert.equal((await presign(app, { filename })).statusCode, 400, filename);
    }
    assert.equal((await presign(app, {})).statusCode, 400);
  }));

test('a valid request returns a size- and type-limited signed policy', () =>
  withApp({ env }, async (app) => {
    const res = await presign(app, { filename: 'data.json' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.match(body.key, /^uploads\/[0-9a-f-]{36}-data\.json$/);
    assert.equal(body.expiresIn, 300);
    assert.match(body.url, /test-bucket/);

    const policy = JSON.parse(Buffer.from(body.fields.Policy, 'base64').toString());
    const has = (condition) => policy.conditions.some((c) => JSON.stringify(c) === JSON.stringify(condition));
    assert.ok(has(['content-length-range', 1, 512000]));
    assert.ok(has({ bucket: 'test-bucket' }));
    assert.ok(has({ 'Content-Type': 'application/json' }));
    assert.ok(has({ key: body.key }));
    const seconds = (new Date(policy.expiration) - Date.now()) / 1000;
    assert.ok(seconds > 200 && seconds <= 301, `expires in ${seconds}s`);
  }));

test('every request gets a different object key', () =>
  withApp({ env }, async (app) => {
    const a = (await presign(app, { filename: 'x.json' })).json().key;
    const b = (await presign(app, { filename: 'x.json' })).json().key;
    assert.notEqual(a, b);
  }));
