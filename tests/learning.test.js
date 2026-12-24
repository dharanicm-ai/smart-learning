const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-learning-'));

const { writeDb } = require('../src/store');
const app = require('../src/app');

async function withServer(t, db, fn) {
  writeDb(db);
  const server = app.listen(0);
  t.after(() => server.close());
  await fn(`http://localhost:${server.address().port}`);
}

test('Python and SQL example has Statistics and Power BI gaps', async (t) => {
  await withServer(t, {
    learners: [{ id: 'l1', name: 'Asha', skills: ['Python', 'SQL'], targetRoleId: 'data-analyst' }],
    progress: [],
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/learners/l1/gap`);
    assert.equal(res.status, 200);
    const gap = await res.json();
    assert.deepEqual(gap.matchedSkills, ['Python', 'SQL']);
    assert.deepEqual(gap.missingSkills, ['Statistics', 'Power BI']);
    assert.deepEqual(gap.recommendations.map((course) => course.id),
      ['statistics-intro', 'power-bi-dashboards']);
  });
});

test('skill matching ignores case', async (t) => {
  await withServer(t, {
    learners: [{ id: 'l1', name: 'Asha', skills: ['python', ' sQL '], targetRoleId: 'data-analyst' }],
    progress: [],
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/learners/l1/gap`);
    const gap = await res.json();
    assert.deepEqual(gap.matchedSkills, ['Python', 'SQL']);
  });
});

test('passed course closes its gap', async (t) => {
  await withServer(t, {
    learners: [{ id: 'l1', name: 'Asha', skills: ['Python', 'SQL'], targetRoleId: 'data-analyst' }],
    progress: [{ learnerId: 'l1', courseId: 'statistics-intro', status: 'completed', score: 60 }],
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/learners/l1/gap`);
    const gap = await res.json();
    assert.deepEqual(gap.matchedSkills, ['Python', 'SQL', 'Statistics']);
    assert.deepEqual(gap.missingSkills, ['Power BI']);
  });
});

test('score below 60 does not close a gap', async (t) => {
  await withServer(t, {
    learners: [{ id: 'l1', name: 'Asha', skills: ['Python', 'SQL'], targetRoleId: 'data-analyst' }],
    progress: [{ learnerId: 'l1', courseId: 'statistics-intro', status: 'completed', score: 59 }],
  }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/learners/l1/gap`);
    const gap = await res.json();
    assert.deepEqual(gap.missingSkills, ['Statistics', 'Power BI']);
  });
});

test('unknown learner returns 404', async (t) => {
  await withServer(t, { learners: [], progress: [] }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/learners/missing/gap`);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'Learner not found' });
  });
});
