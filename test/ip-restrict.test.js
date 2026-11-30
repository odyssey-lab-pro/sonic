const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./helpers');

const mine = '203.0.113.7';
const other = '198.51.100.9';

const template = fs.readFileSync(path.join(root, 'terraform/ip_restrict.js.tftpl'), 'utf8');
const code = template.replace('${allowed_ip}', mine);
const handler = new Function(`${code}\nreturn handler;`)();

const run = (uri, ip) => handler({ viewer: { ip }, request: { uri, headers: {} } });
const status = (result) => result.statusCode ?? 'pass';

test('the template placeholder is filled in', () => {
  assert.ok(template.includes('${allowed_ip}'));
  assert.ok(!code.includes('${allowed_ip}'));
});

test('public paths pass for everyone', () => {
  for (const uri of ['/home', '/prod/home', '/', '/devices', '/DEV/home']) {
    assert.equal(status(run(uri, other)), 'pass', uri);
  }
});

test('restricted paths give 403 to other viewers', () => {
  for (const uri of ['/dev/home', '/dev', '/staging/x', '/preview/home']) {
    const result = run(uri, other);
    assert.equal(result.statusCode, 403, uri);
    assert.equal(result.statusDescription, 'Forbidden', uri);
  }
});

test('restricted paths pass for the allowed IP', () => {
  for (const uri of ['/dev/home', '/dev', '/staging/x', '/preview/home']) {
    assert.equal(status(run(uri, mine)), 'pass', uri);
  }
});

test('a passing request is returned unchanged', () => {
  const request = { uri: '/dev/home', headers: {} };
  assert.equal(handler({ viewer: { ip: mine }, request }), request);
});

test('odd paths give 400 to everyone, so they cannot dodge the check', () => {
  for (const uri of ['/x/../dev/home', '/%64ev/home', '//dev/home', '/./dev/home', '/dev\\home']) {
    for (const ip of [mine, other]) {
      assert.equal(run(uri, ip).statusCode, 400, `${uri} from ${ip}`);
    }
  }
});
