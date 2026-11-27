const fastify = require('fastify')({ logger: true });
const mysql = require('mysql2/promise');
const { SecretsManagerClient, GetSecretValueCommand } = require('@aws-sdk/client-secrets-manager');

let pool;

async function getPool() {
  if (pool) return pool;
  const { SecretString } = await new SecretsManagerClient({}).send(
    new GetSecretValueCommand({ SecretId: process.env.DB_SECRET_ARN })
  );
  const { username, password } = JSON.parse(SecretString);
  pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: username,
    password,
    database: process.env.DB_NAME,
  });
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
