const fastify = require('fastify');

const app = fastify({ logger: false });

app.get('/healthz', async () => 'ok');

app.post('/log', async (req, reply) => {
  const body = Array.isArray(req.body) ? req.body : [req.body];
  const lines = body
    .filter((entry) => entry !== null && typeof entry === 'object')
    .map((entry) => JSON.stringify(entry));
  if (lines.length > 0) process.stdout.write(`${lines.join('\n')}\n`);
  return reply.code(204).send();
});

module.exports = app;

if (require.main === module) {
  app
    .listen({ port: Number(process.env.PORT || 3100), host: process.env.HOST || '0.0.0.0' })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
