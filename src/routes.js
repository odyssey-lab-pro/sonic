const config = require('./config');
const cache = require('./cache');
const registerUploads = require('./uploads');

const strictLimit = {
  config: { rateLimit: { max: config.rateLimit.strictMax, timeWindow: config.rateLimit.window } },
};

module.exports = function registerRoutes(app, db) {
  app.get('/home', async () => 'Home');
  app.get('/login', strictLimit, async () => 'Login');
  app.get('/logout', async () => 'Logout');
  app.get('/db', strictLimit, async () => {
    const rows = await db.runQuery('SELECT DATABASE() AS database_name, NOW() AS server_time');
    return rows[0];
  });
  app.get('/cache-demo', async () => {
    const cached = await cache.get('cache-demo');
    if (cached !== null) return { cache: 'hit', enabled: cache.enabled, value: cached };
    const value = new Date().toISOString();
    cache.set('cache-demo', value, 30);
    return { cache: 'miss', enabled: cache.enabled, value };
  });
  registerUploads(app, strictLimit);
};
