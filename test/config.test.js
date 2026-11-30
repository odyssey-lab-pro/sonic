const test = require('node:test');
const assert = require('node:assert/strict');
const { withModule } = require('./helpers');

test('defaults when no environment is set', () =>
  withModule('src/config.js', {}, (config) => {
    assert.equal(config.port, 3000);
    assert.equal(config.host, '0.0.0.0');
    assert.equal(config.trustProxy, 'loopback');
    assert.deepEqual(config.rateLimit, { max: 100, window: '1 minute', strictMax: 10 });
    assert.equal(config.log.level, 'info');
    assert.equal(config.log.toFile, false);
    assert.equal(config.upload.maxBytes, 512000);
    assert.equal(config.upload.expiresIn, 300);
    assert.equal(config.upload.contentType, 'application/json');
    assert.equal(config.upload.bucket, undefined);
    assert.equal(config.pyroscope.serverAddress, undefined);
    assert.equal(config.pyroscope.cpuEnabled, false);
  }));

test('environment variables override the defaults', () =>
  withModule(
    'src/config.js',
    {
      env: {
        PORT: '4000',
        RATE_LIMIT_MAX: '5',
        RATE_LIMIT_STRICT_MAX: '2',
        LOG_LEVEL: 'debug',
        LOG_TO_FILE: 'true',
        LOG_MAX_FILES: '3',
        DB_HOST: 'db.example',
        DB_NAME: 'sonic_test',
        UPLOAD_BUCKET: 'bucket',
        ENV_NAME: 'dev',
      },
    },
    (config) => {
      assert.equal(config.port, '4000');
      assert.equal(config.rateLimit.max, 5);
      assert.equal(config.rateLimit.strictMax, 2);
      assert.equal(config.log.level, 'debug');
      assert.equal(config.log.toFile, true);
      assert.equal(config.log.maxFiles, 3);
      assert.equal(config.db.host, 'db.example');
      assert.equal(config.db.name, 'sonic_test');
      assert.equal(config.upload.bucket, 'bucket');
      assert.equal(config.pyroscope.envName, 'dev');
    },
  ));

test('cpu profiling is on only for the exact value "true"', async () => {
  await withModule('src/config.js', { env: { PYROSCOPE_CPU_ENABLED: 'true' } }, (config) =>
    assert.equal(config.pyroscope.cpuEnabled, true));
  await withModule('src/config.js', { env: { PYROSCOPE_CPU_ENABLED: '1' } }, (config) =>
    assert.equal(config.pyroscope.cpuEnabled, false));
});
