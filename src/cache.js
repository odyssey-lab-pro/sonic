const config = require('./config');

function createCache(url) {
  if (!url) {
    return { enabled: false, get: async () => null, set: async () => {} };
  }

  const Redis = require('ioredis');
  const client = new Redis(url, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 500,
    commandTimeout: 300,
    retryStrategy: (times) => Math.min(times * 200, 5000),
  });
  client.on('error', () => {});

  return {
    enabled: true,
    async get(key) {
      try {
        return await client.get(key);
      } catch {
        return null;
      }
    },
    async set(key, value, ttlSeconds) {
      try {
        await client.set(key, value, 'EX', ttlSeconds);
      } catch {}
    },
  };
}

module.exports = createCache(config.redisUrl);
