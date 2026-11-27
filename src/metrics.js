const client = require('prom-client');

const registry = new client.Registry();

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['route', 'method', 'status_code'],
  registers: [registry],
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['route', 'method', 'status_code'],
  registers: [registry],
});

const dbQueryFailures = new client.Counter({
  name: 'db_query_failures_total',
  help: 'Total failed database queries',
  registers: [registry],
});

const dbQueryDuration = new client.Histogram({
  name: 'db_query_duration_seconds',
  help: 'Database query duration in seconds',
  registers: [registry],
});

function registerMetrics(app) {
  app.addHook('onResponse', async (req, reply) => {
    const route = req.routeOptions.url ?? 'unmatched';
    if (route === '/metrics') return;
    const labels = { route, method: req.method, status_code: reply.statusCode };
    httpRequests.inc(labels);
    httpDuration.observe(labels, reply.elapsedTime / 1000);
  });

  app.get('/metrics', async (req, reply) => {
    reply.type(registry.contentType);
    return registry.metrics();
  });
}

module.exports = { registerMetrics, dbQueryFailures, dbQueryDuration };
