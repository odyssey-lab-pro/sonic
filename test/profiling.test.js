const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const { withModule, fakeLog } = require('./helpers');

function fakeSdk({ initThrows = false } = {}) {
  const calls = [];
  let touched = false;
  const sdk = {
    init(options) {
      if (initThrows) throw new Error('bad config');
      calls.push(['init', options]);
    },
    startHeapProfiling: () => calls.push(['heap']),
    startCpuProfiling: () => calls.push(['cpu']),
  };
  return {
    calls,
    wasTouched: () => touched,
    exports: {
      get default() {
        touched = true;
        return sdk;
      },
    },
  };
}

const address = 'http://pyroscope:4040';

test('does nothing and logs nothing when no server address is set', () => {
  const sdk = fakeSdk();
  const log = fakeLog();
  return withModule('src/profiling.js', { stubs: { '@pyroscope/nodejs': sdk.exports } }, (startProfiling) => {
    startProfiling(log);
    assert.equal(sdk.wasTouched(), false);
    assert.deepEqual(log.calls, []);
  });
});

test('starts heap profiling with the app name and tags', () => {
  const sdk = fakeSdk();
  const log = fakeLog();
  const env = { PYROSCOPE_SERVER_ADDRESS: address, ENV_NAME: 'dev' };
  return withModule('src/profiling.js', { env, stubs: { '@pyroscope/nodejs': sdk.exports } }, (startProfiling) => {
    startProfiling(log);
    assert.deepEqual(sdk.calls, [
      ['init', { serverAddress: address, appName: 'sonic', tags: { pod: os.hostname(), env: 'dev' } }],
      ['heap'],
    ]);
    assert.equal(log.calls[0][0], 'info');
  });
});

test('leaves out the env tag when ENV_NAME is not set', () => {
  const sdk = fakeSdk();
  return withModule('src/profiling.js', { env: { PYROSCOPE_SERVER_ADDRESS: address }, stubs: { '@pyroscope/nodejs': sdk.exports } }, (startProfiling) => {
    startProfiling(fakeLog());
    assert.deepEqual(sdk.calls[0][1].tags, { pod: os.hostname() });
  });
});

test('cpu profiling starts only when PYROSCOPE_CPU_ENABLED is true', async () => {
  const withCpu = fakeSdk();
  await withModule('src/profiling.js', { env: { PYROSCOPE_SERVER_ADDRESS: address, PYROSCOPE_CPU_ENABLED: 'true' }, stubs: { '@pyroscope/nodejs': withCpu.exports } }, (startProfiling) => startProfiling(fakeLog()));
  assert.deepEqual(withCpu.calls.map((c) => c[0]), ['init', 'heap', 'cpu']);

  const withoutCpu = fakeSdk();
  await withModule('src/profiling.js', { env: { PYROSCOPE_SERVER_ADDRESS: address }, stubs: { '@pyroscope/nodejs': withoutCpu.exports } }, (startProfiling) => startProfiling(fakeLog()));
  assert.deepEqual(withoutCpu.calls.map((c) => c[0]), ['init', 'heap']);
});

test('a failing SDK is caught and logged, never thrown', () => {
  const sdk = fakeSdk({ initThrows: true });
  const log = fakeLog();
  return withModule('src/profiling.js', { env: { PYROSCOPE_SERVER_ADDRESS: address }, stubs: { '@pyroscope/nodejs': sdk.exports } }, (startProfiling) => {
    assert.doesNotThrow(() => startProfiling(log));
    assert.equal(log.calls.length, 1);
    assert.equal(log.calls[0][0], 'warn');
    assert.equal(log.calls[0][2], 'pyroscope profiling failed to start');
  });
});
