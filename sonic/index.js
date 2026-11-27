const path = require('path');
const fastify = require('fastify')({
  logger: {
    level: process.env.LOG_LEVEL || 'info',
    transport: {
      target: 'pino-roll',
      options: {
        file: process.env.LOG_FILE || path.join(__dirname, 'sonic'),
        extension: '.log',
        size: process.env.LOG_MAX_SIZE || '10m',
        limit: { count: Number(process.env.LOG_MAX_FILES || 1) },
      },
    },
  },
});
const mysql = require('mysql2/promise');
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

let pool;

async function getPool() {
  if (pool) return pool;
  const client = new SecretsManagerClient({});
  fastify.log.info(
    { secretId: process.env.DB_SECRET_ARN, region: await client.config.region(), dbHost: process.env.DB_HOST },
    'fetching DB secret'
  );
  const { SecretString } = await client.send(new GetSecretValueCommand({ SecretId: process.env.DB_SECRET_ARN }));
  fastify.log.info('DB secret fetched');
  const { username, password } = JSON.parse(SecretString);
  pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: username,
    password,
    database: process.env.DB_NAME,
  });
  fastify.log.info({ dbHost: process.env.DB_HOST, dbUser: username }, 'DB pool created');
  return pool;
}

fastify.get('/home', async () => 'Home');
fastify.get('/login', async () => 'Login');
fastify.get('/logout', async () => 'Logout');
fastify.get('/db', async () => {
  const [rows] = await (await getPool()).query('SELECT 1 AS ok');
  return rows[0];
});

const port = process.env.PORT || 3000;
const host = process.env.HOST || '0.0.0.0';

fastify.listen({ port, host }).catch((err) => {
  fastify.log.error(err);
  process.exit(1);
});
