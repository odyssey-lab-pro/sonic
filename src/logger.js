const config = require('./config');

module.exports = {
  level: config.log.level,
  transport: {
    target: 'pino-roll',
    options: {
      file: config.log.file,
      extension: '.log',
      size: config.log.maxSize,
      limit: { count: config.log.maxFiles },
    },
  },
};
