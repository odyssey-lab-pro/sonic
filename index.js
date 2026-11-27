const fastify = require('fastify');
const config = require('./src/config');
const loggerOptions = require('./src/logger');
const { createDb } = require('./src/db');
const registerRoutes = require('./src/routes');

const app = fastify({ logger: loggerOptions });

registerRoutes(app, createDb(app.log));

app.listen({ port: config.port, host: config.host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
