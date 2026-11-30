const test = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');
const { withModule } = require('./helpers');

const row = { database_name: 'sonic_test', server_time: '2026-01-01T00:00:00.000Z' };
const fakeDb = { runQuery: async () => [row] };

async function withApp(options, fn) {
  return withModule('src/routes.js', options, async (registerRoutes) => {
    const app = fastify();
    registerRoutes(app, fakeDb);
    try {
      return await fn(app);
    } finally {
      await app.close();
    }
  });
}

function fakeRedis() {
  const store = new Map();
  return class Redis {
    on() {}
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    }
    async set(key, value) {
      store.set(key, value);
    }
  };
}

test('the simple routes answer', () =>
  withApp({}, async (app) => {
    for (const [url, body] of [['/home', 'Home'], ['/login', 'Login'], ['/logout', 'Logout']]) {
      const res = await app.inject({ url });
      assert.equal(res.statusCode, 200, url);
      assert.equal(res.body, body, url);
    }
  }));

test('/db returns the first row from the database', () =>
  withApp({}, async (app) => {
    const res = await app.inject({ url: '/db' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json(), row);
  }));

test('/cache-demo reports misses and enabled=false without Redis', () =>
  withApp({}, async (app) => {
    for (let i = 0; i < 2; i += 1) {
      const body = (await app.inject({ url: '/cache-demo' })).json();
      assert.equal(body.cache, 'miss');
      assert.equal(body.enabled, false);
    }
  }));

test('/cache-demo misses first and hits afterwards with Redis', () =>
  withApp({ env: { REDIS_URL: 'redis://x' }, stubs: { ioredis: fakeRedis() } }, async (app) => {
    const first = (await app.inject({ url: '/cache-demo' })).json();
    const second = (await app.inject({ url: '/cache-demo' })).json();
    assert.equal(first.cache, 'miss');
    assert.equal(first.enabled, true);
    assert.equal(second.cache, 'hit');
    assert.equal(second.value, first.value);
  }));

test('upload routes do not exist unless uploads are configured', () =>
  withApp({}, async (app) => {
    assert.equal((await app.inject({ url: '/upload' })).statusCode, 404);
    assert.equal((await app.inject({ method: 'POST', url: '/uploads/presign', payload: {} })).statusCode, 404);
  }));
