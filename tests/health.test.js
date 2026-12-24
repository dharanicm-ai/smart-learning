const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

test('health endpoint returns ok', async () => {
  const server = app.listen(0);
  try {
    const res = await fetch(`http://localhost:${server.address().port}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  } finally {
    server.close();
  }
});
