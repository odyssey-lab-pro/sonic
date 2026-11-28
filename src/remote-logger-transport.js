const build = require('pino-abstract-transport');

const BATCH_SIZE = 50;
const FLUSH_MS = 1000;
const MAX_BUFFER = 1000;

module.exports = async function remoteLoggerTransport({ url, timeoutMs = 2000 }) {
  const buffer = [];
  let inflight = null;

  function send() {
    if (inflight || buffer.length === 0) return inflight;
    const batch = buffer.splice(0, BATCH_SIZE);
    inflight = fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(timeoutMs),
    })
      .then((res) => {
        res.body?.cancel();
        return res.ok;
      })
      .catch(() => false)
      .then((ok) => {
        inflight = null;
        if (ok && buffer.length >= BATCH_SIZE) send();
        return ok;
      });
    return inflight;
  }

  const timer = setInterval(send, FLUSH_MS);
  timer.unref();

  return build(
    async (source) => {
      for await (const entry of source) {
        buffer.push(entry);
        if (buffer.length > MAX_BUFFER) buffer.splice(0, buffer.length - MAX_BUFFER);
        if (buffer.length >= BATCH_SIZE) send();
      }
    },
    {
      close: async () => {
        clearInterval(timer);
        if (inflight) await inflight;
        while (buffer.length > 0 && (await send())) {}
      },
    },
  );
};
