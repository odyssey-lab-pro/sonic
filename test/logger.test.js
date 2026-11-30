const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { withModule } = require('./helpers');

const targetsOf = (options) => options.transport.targets;

test('logs only to stdout by default', () =>
  withModule('src/logger.js', {}, (options) => {
    assert.equal(options.level, 'info');
    assert.deepEqual(targetsOf(options).map((t) => t.target), ['pino/file']);
  }));

test('adds the remote logger only when LOGGER_SERVICE_URL is set', () =>
  withModule('src/logger.js', { env: { LOGGER_SERVICE_URL: 'http://logger:3100/log' } }, (options) => {
    const targets = targetsOf(options);
    assert.equal(targets.length, 2);
    assert.equal(path.basename(targets[1].target), 'remote-logger-transport.js');
    assert.equal(targets[1].options.url, 'http://logger:3100/log');
  }));

test('adds a rolling file only when LOG_TO_FILE is true', () =>
  withModule('src/logger.js', { env: { LOG_TO_FILE: 'true', LOG_LEVEL: 'warn' } }, (options) => {
    assert.equal(options.level, 'warn');
    assert.deepEqual(targetsOf(options).map((t) => t.target), ['pino/file', 'pino-roll']);
  }));
