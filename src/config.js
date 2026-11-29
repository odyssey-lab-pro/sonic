const path = require('path');

module.exports = {
  port: process.env.PORT || 3000,
  host: process.env.HOST || '0.0.0.0',
  trustProxy: process.env.TRUST_PROXY || 'loopback',
  rateLimit: {
    max: Number(process.env.RATE_LIMIT_MAX || 100),
    window: process.env.RATE_LIMIT_WINDOW || '1 minute',
    strictMax: Number(process.env.RATE_LIMIT_STRICT_MAX || 10),
  },
  log: {
    level: process.env.LOG_LEVEL || 'info',
    toFile: process.env.LOG_TO_FILE === 'true',
    file: process.env.LOG_FILE || path.join(__dirname, '..', 'sonic'),
    maxSize: process.env.LOG_MAX_SIZE || '10m',
    maxFiles: Number(process.env.LOG_MAX_FILES || 1),
  },
  loggerServiceUrl: process.env.LOGGER_SERVICE_URL,
  redisUrl: process.env.REDIS_URL,
  pyroscope: {
    serverAddress: process.env.PYROSCOPE_SERVER_ADDRESS,
    cpuEnabled: process.env.PYROSCOPE_CPU_ENABLED === 'true',
    envName: process.env.ENV_NAME,
  },
  upload: {
    bucket: process.env.UPLOAD_BUCKET,
    apiKey: process.env.UPLOAD_API_KEY,
    maxBytes: 500 * 1024,
    expiresIn: 300,
    contentType: 'application/json',
  },
  db: {
    host: process.env.DB_HOST,
    name: process.env.DB_NAME,
    secretArn: process.env.DB_SECRET_ARN,
  },
};
