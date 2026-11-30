const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { withModule, fakeLog, root } = require('./helpers');

const env = {
  DB_HOST: 'db.example',
  DB_NAME: 'sonic_test',
  DB_SECRET_ARN: 'arn:aws:secretsmanager:us-east-1:111111111111:secret:test',
};

function fakes({ failQuery = false } = {}) {
  const state = { pools: [], secretRequests: [], queries: [] };

  const mysql = {
    createPool(options) {
      state.pools.push(options);
      return {
        async query(sql) {
          state.queries.push(sql);
          if (failQuery) throw new Error('db down');
          return [[{ ok: 1 }]];
        },
      };
    },
  };

  class GetSecretValueCommand {
    constructor(input) {
      this.input = input;
    }
  }

  class SecretsManagerClient {
    constructor() {
      this.config = { region: async () => 'us-east-1' };
    }
    async send(command) {
      state.secretRequests.push(command.input);
      return { SecretString: JSON.stringify({ username: 'app_user', password: 'app_password' }) };
    }
  }

  const stubs = {
    'mysql2/promise': mysql,
    '@aws-sdk/client-secrets-manager': { SecretsManagerClient, GetSecretValueCommand },
  };
  return { state, stubs };
}

test('runQuery returns the rows', () => {
  const { stubs } = fakes();
  return withModule('src/db.js', { env, stubs }, async ({ createDb }) => {
    const rows = await createDb(fakeLog()).runQuery('SELECT 1');
    assert.deepEqual(rows, [{ ok: 1 }]);
  });
});

test('the pool is built from the secret and created only once', () => {
  const { state, stubs } = fakes();
  return withModule('src/db.js', { env, stubs }, async ({ createDb }) => {
    const db = createDb(fakeLog());
    await db.runQuery('SELECT 1');
    await db.runQuery('SELECT 2');
    assert.deepEqual(state.secretRequests, [{ SecretId: env.DB_SECRET_ARN }]);
    assert.deepEqual(state.pools, [
      { host: 'db.example', user: 'app_user', password: 'app_password', database: 'sonic_test' },
    ]);
    assert.deepEqual(state.queries, ['SELECT 1', 'SELECT 2']);
  });
});

test('a failing query is rethrown and counted', () => {
  const { stubs } = fakes({ failQuery: true });
  return withModule('src/db.js', { env, stubs }, async ({ createDb }) => {
    const metrics = require(path.join(root, 'src/metrics.js'));
    await assert.rejects(createDb(fakeLog()).runQuery('SELECT 1'), /db down/);
    const { values } = await metrics.dbQueryFailures.get();
    assert.equal(values[0].value, 1);
  });
});
