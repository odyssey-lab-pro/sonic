module.exports = function registerRoutes(app, db) {
  app.get('/home', async () => 'Home');
  app.get('/login', async () => 'Login');
  app.get('/logout', async () => 'Logout');
  app.get('/db', async () => {
    const rows = await db.runQuery('SELECT DATABASE() AS database_name, NOW() AS server_time');
    return rows[0];
  });
};
