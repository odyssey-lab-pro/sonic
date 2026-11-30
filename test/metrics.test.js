const test = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');
const { withModule } = require('./helpers');

async function withApp(fn) {
  return withModule('src/metrics.js', {}, async (metrics) => {
    const app = fastify();
    metrics.registerMetrics(app);
    app.get('/ping', async () => 'pong');
    try {
      return await fn(app, metrics);
    } finally {
      await app.close();
    }
  });
}

const scrape = async (app) => (await app.inject({ url: '/metrics' })).body;

test('counts requests by route, method and status', () =>
  withApp(async (app) => {
    await app.inject({ url: '/ping' });
    const body = await scrape(app);
    assert.match(body, /http_requests_total\{route="\/ping",method="GET",status_code="200"\} 1/);
    assert.match(body, /http_request_duration_seconds_count\{route="\/ping",method="GET",status_code="200"\} 1/);
  }));

test('unknown paths are counted under the "unmatched" route', () =>
  withApp(async (app) => {
    await app.inject({ url: '/nope' });
    assert.match(await scrape(app), /http_requests_total\{route="unmatched",method="GET",status_code="404"\} 1/);
  }));

test('the /metrics endpoint is not counted itself', () =>
  withApp(async (app) => {
    await scrape(app);
    assert.doesNotMatch(await scrape(app), /route="\/metrics"/);
  }));

test('exposes the database failure counter', () =>
  withApp(async (app, metrics) => {
    metrics.dbQueryFailures.inc();
    assert.match(await scrape(app), /db_query_failures_total 1/);
  }));
