const path = require('path');
const config = require('./config');

function createLoggerOptions() {
  const targets = [
    { target: 'pino/file', level: config.log.level, options: { destination: 1 } },
  ];

  if (config.log.toFile) {
    targets.push({
      target: 'pino-roll',
      level: config.log.level,
      options: {
        file: config.log.file,
        extension: '.log',
        size: config.log.maxSize,
        limit: { count: config.log.maxFiles },
      },
    });
  }

  if (config.loggerServiceUrl) {
    targets.push({
      target: path.join(__dirname, 'remote-logger-transport.js'),
      level: config.log.level,
      options: { url: config.loggerServiceUrl, timeoutMs: 2000 },
    });
  }

  return {
    level: config.log.level,
    transport: { targets },
  };
}

module.exports = createLoggerOptions();
