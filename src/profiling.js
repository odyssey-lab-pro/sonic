const os = require('os');
const config = require('./config');

module.exports = function startProfiling(log) {
  const { serverAddress, cpuEnabled, envName } = config.pyroscope;
  if (!serverAddress) return;

  try {
    const Pyroscope = require('@pyroscope/nodejs').default;
    const tags = { pod: os.hostname() };
    if (envName) tags.env = envName;

    Pyroscope.init({ serverAddress, appName: 'sonic', tags });
    Pyroscope.startHeapProfiling();
    if (cpuEnabled) Pyroscope.startCpuProfiling();
    log.info({ serverAddress, cpuEnabled }, 'pyroscope profiling started');
  } catch (err) {
    log.warn({ err }, 'pyroscope profiling failed to start');
  }
};
