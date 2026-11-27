const mysql = require('mysql2/promise');
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');
const config = require('./config');
const { dbQueryFailures, dbQueryDuration } = require('./metrics');

function createDb(log) {
  let pool;

  async function getPool() {
    if (pool) return pool;
    const client = new SecretsManagerClient({});
    log.info(
      { secretId: config.db.secretArn, region: await client.config.region(), dbHost: config.db.host },
      'fetching DB secret'
    );
    const { SecretString } = await client.send(new GetSecretValueCommand({ SecretId: config.db.secretArn }));
    log.info('DB secret fetched');
    const { username, password } = JSON.parse(SecretString);
    pool = mysql.createPool({
      host: config.db.host,
      user: username,
      password,
      database: config.db.name,
    });
    log.info({ dbHost: config.db.host, dbUser: username }, 'DB pool created');
    return pool;
  }

  async function runQuery(sql) {
    const db = await getPool();
    const start = Date.now();
    try {
      const [rows] = await db.query(sql);
      log.info({ database: config.db.name, sql, ms: Date.now() - start }, 'db query');
      return rows;
    } catch (err) {
      dbQueryFailures.inc();
      throw err;
    } finally {
      dbQueryDuration.observe((Date.now() - start) / 1000);
    }
  }

  return { runQuery };
}

module.exports = { createDb };
