const config = require('./config');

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
};
