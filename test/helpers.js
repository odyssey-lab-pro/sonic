const path = require('node:path');

const root = path.join(__dirname, '..');

const ENV_KEYS = [
  'PORT', 'HOST', 'TRUST_PROXY', 'RATE_LIMIT_MAX', 'RATE_LIMIT_WINDOW', 'RATE_LIMIT_STRICT_MAX',
  'LOG_LEVEL', 'LOG_TO_FILE', 'LOG_FILE', 'LOG_MAX_SIZE', 'LOG_MAX_FILES', 'LOGGER_SERVICE_URL',
  'REDIS_URL', 'UPLOAD_BUCKET', 'UPLOAD_API_KEY', 'PYROSCOPE_SERVER_ADDRESS', 'PYROSCOPE_CPU_ENABLED',
  'ENV_NAME', 'DB_HOST', 'DB_NAME', 'DB_SECRET_ARN',
];

function setEnv(env) {
  const saved = {};
  for (const key of [...ENV_KEYS, ...Object.keys(env)]) {
    saved[key] = process.env[key];
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  return () => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

function clearSrcCache() {
  const src = path.join(root, 'src') + path.sep;
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(src)) delete require.cache[key];
  }
}

function setStubs(stubs) {
  const saved = [];
  for (const [name, exports] of Object.entries(stubs)) {
    const resolved = require.resolve(name, { paths: [root] });
    saved.push([resolved, require.cache[resolved]]);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
  }
  return () => {
    for (const [resolved, previous] of saved) {
      if (previous) require.cache[resolved] = previous;
      else delete require.cache[resolved];
    }
  };
}

async function withModule(file, { env = {}, stubs = {} } = {}, fn) {
  const restoreEnv = setEnv(env);
  const restoreStubs = setStubs(stubs);
  clearSrcCache();
  try {
    return await fn(require(path.join(root, file)));
  } finally {
    clearSrcCache();
    restoreStubs();
    restoreEnv();
  }
}

function fakeLog() {
  const calls = [];
  const record = (level) => (...args) => calls.push([level, ...args]);
  return { calls, info: record('info'), warn: record('warn'), error: record('error') };
}

module.exports = { root, withModule, fakeLog };
