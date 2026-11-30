const test = require('node:test');
const assert = require('node:assert/strict');
const { withModule } = require('./helpers');

function fakeRedis({ failGet = false, failSet = false } = {}) {
  const store = new Map();
  class Redis {
    constructor(url, options) {
      Redis.url = url;
      Redis.options = options;
    }
    on() {}
    async get(key) {
      if (failGet) throw new Error('redis down');
      return store.has(key) ? store.get(key) : null;
    }
    async set(key, value) {
      if (failSet) throw new Error('redis down');
      store.set(key, value);
    }
  }
  return Redis;
}

test('without REDIS_URL the cache is a harmless no-op', () =>
  withModule('src/cache.js', {}, async (cache) => {
    assert.equal(cache.enabled, false);
    assert.equal(await cache.get('k'), null);
    await cache.set('k', 'v', 30);
    assert.equal(await cache.get('k'), null);
  }));

test('with REDIS_URL it stores and returns values and fails fast', () => {
  const Redis = fakeRedis();
  return withModule('src/cache.js', { env: { REDIS_URL: 'redis://redis:6379' }, stubs: { ioredis: Redis } }, async (cache) => {
    assert.equal(cache.enabled, true);
    assert.equal(Redis.url, 'redis://redis:6379');
    assert.equal(Redis.options.enableOfflineQueue, false);
    assert.equal(Redis.options.commandTimeout, 300);
    await cache.set('k', 'v', 30);
    assert.equal(await cache.get('k'), 'v');
  });
});

test('a failing read returns null instead of throwing', () =>
  withModule('src/cache.js', { env: { REDIS_URL: 'redis://x' }, stubs: { ioredis: fakeRedis({ failGet: true }) } }, async (cache) => {
    assert.equal(await cache.get('k'), null);
  }));

test('a failing write is swallowed', () =>
  withModule('src/cache.js', { env: { REDIS_URL: 'redis://x' }, stubs: { ioredis: fakeRedis({ failSet: true }) } }, async (cache) => {
    await assert.doesNotReject(cache.set('k', 'v', 30));
  }));
