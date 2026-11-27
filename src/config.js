const path = require('path');

module.exports = {
  port: process.env.PORT || 3000,
  host: process.env.HOST || '0.0.0.0',
  log: {
    level: process.env.LOG_LEVEL || 'info',
    toFile: process.env.LOG_TO_FILE === 'true',
    file: process.env.LOG_FILE || path.join(__dirname, '..', 'sonic'),
    maxSize: process.env.LOG_MAX_SIZE || '10m',
    maxFiles: Number(process.env.LOG_MAX_FILES || 1),
  },
  db: {
    host: process.env.DB_HOST,
    name: process.env.DB_NAME,
    secretArn: process.env.DB_SECRET_ARN,
  },
};
