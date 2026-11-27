const config = require('./config');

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

module.exports = {
  level: config.log.level,
  transport: { targets },
};
