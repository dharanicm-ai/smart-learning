const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-learning-'));
process.env.DATA_DIR = dataDir;

const app = require('../src/app');
const { readDb, writeDb } = require('../src/store');

const asha = { name: 'Asha', skills: ['Python', 'SQL'], targetRoleId: 'data-analyst' };
let server;

before(() => new Promise((resolve) => { server = app.listen(0, resolve); }));
after(() => {
  server.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});
beforeEach(() => writeDb({ learners: [], progress: [] }));

async function send(method, url, body) {
  const res = await fetch(`http://localhost:${server.address().port}/api/learners${url}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

test('creates, fetches and lists a learner', async () => {
  const created = await send('POST', '', asha);
  assert.equal(created.status, 201);
  assert.ok(created.body.id);
  assert.deepEqual(created.body, { id: created.body.id, ...asha });

  assert.deepEqual((await send('GET', `/${created.body.id}`)).body, created.body);
  assert.deepEqual((await send('GET', '')).body, [created.body]);
});

test('trims input and drops empty and duplicate skills', async () => {
  const { body } = await send('POST', '', {
    ...asha, name: '  Asha ', skills: [' Python ', 'python', '', 'SQL'],
  });
  assert.equal(body.name, 'Asha');
  assert.deepEqual(body.skills, ['Python', 'SQL']);
});

test('accepts a learner with no skills', async () => {
  assert.equal((await send('POST', '', { ...asha, skills: [] })).status, 201);
});

test('rejects invalid input without saving it', async () => {
  const invalid = [
    undefined,
    { ...asha, name: '  ' },
    { ...asha, skills: 'Python' },
    { ...asha, skills: [1] },
    { ...asha, targetRoleId: 'astronaut' },
  ];
  for (const body of invalid) {
    const res = await send('POST', '', body);
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  }
  assert.equal(readDb().learners.length, 0);
});

test('updates a learner and keeps the id', async () => {
  const { body: created } = await send('POST', '', asha);
  const changes = { name: 'Asha K', skills: ['HTML'], targetRoleId: 'web-developer' };
  const updated = await send('PUT', `/${created.id}`, changes);
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body, { id: created.id, ...changes });
  assert.deepEqual(readDb().learners, [updated.body]);

  assert.equal((await send('PUT', `/${created.id}`, { ...changes, name: '' })).status, 400);
  assert.deepEqual(readDb().learners, [updated.body]);
});

test('deletes a learner and only their progress', async () => {
  const other = { learnerId: 'l2', courseId: 'sql-essentials', status: 'in_progress', score: null };
  writeDb({
    learners: [{ id: 'l1', ...asha }, { id: 'l2', ...asha, name: 'Ravi' }],
    progress: [{ ...other, learnerId: 'l1' }, other],
  });
  assert.equal((await send('DELETE', '/l1')).status, 204);
  assert.deepEqual(readDb().learners.map((l) => l.id), ['l2']);
  assert.deepEqual(readDb().progress, [other]);
});

test('returns 404 for an unknown learner', async () => {
  assert.equal((await send('GET', '/nobody')).status, 404);
  assert.equal((await send('PUT', '/nobody', asha)).status, 404);
  assert.equal((await send('DELETE', '/nobody')).status, 404);
});
