const fastify = require('fastify');
const rateLimit = require('@fastify/rate-limit');
const config = require('./src/config');
const loggerOptions = require('./src/logger');
const { createDb } = require('./src/db');
const { registerMetrics } = require('./src/metrics');
const registerRoutes = require('./src/routes');
const startProfiling = require('./src/profiling');

const app = fastify({ logger: loggerOptions, trustProxy: config.trustProxy });
startProfiling(app.log);

async function start() {
  await app.register(rateLimit, {
    max: config.rateLimit.max,
    timeWindow: config.rateLimit.window,
  });
  registerMetrics(app);
  registerRoutes(app, createDb(app.log));
  await app.listen({ port: config.port, host: config.host });
}

start().catch((err) => {
  app.log.error(err);
  process.exit(1);
});
