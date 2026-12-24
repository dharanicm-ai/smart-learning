const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-learning-'));
process.env.DATA_DIR = dataDir;

const { writeDb } = require('../src/store');
const app = require('../src/app');

const learner = {
  id: 'l1',
  name: 'Asha',
  skills: ['Python', 'SQL'],
  targetRoleId: 'data-analyst',
};

test.beforeEach(() => {
  writeDb({ learners: [learner], progress: [] });
});

test.after(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function withServer(callback) {
  const server = app.listen(0);
  await once(server, 'listening');
  const baseUrl = `http://localhost:${server.address().port}`;
  try {
    await callback(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function request(baseUrl, route, options) {
  const response = await fetch(`${baseUrl}${route}`, {
    ...options,
    headers: options && options.body ? { 'Content-Type': 'application/json' } : undefined,
    body: options && options.body ? JSON.stringify(options.body) : undefined,
  });
  return {
    status: response.status,
    body: response.status === 204 ? null : await response.json(),
  };
}

test('saves and updates a learner course record', async () => {
  await withServer(async (baseUrl) => {
    const route = '/api/learners/l1/progress/statistics-intro';
    const first = await request(baseUrl, route, {
      method: 'PUT',
      body: { status: 'completed', score: 85 },
    });
    assert.equal(first.status, 200);
    assert.deepEqual(first.body, {
      learnerId: 'l1',
      courseId: 'statistics-intro',
      status: 'completed',
      score: 85,
    });

    const updated = await request(baseUrl, route, {
      method: 'PUT',
      body: { status: 'in_progress', score: 99 },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.score, null);

    const records = await request(baseUrl, '/api/learners/l1/progress');
    assert.equal(records.status, 200);
    assert.equal(records.body.length, 1);
    assert.equal(records.body[0].status, 'in_progress');
  });
});

test('requires a valid score when marking a course completed', async () => {
  await withServer(async (baseUrl) => {
    const result = await request(baseUrl, '/api/learners/l1/progress/statistics-intro', {
      method: 'PUT',
      body: { status: 'completed' },
    });
    assert.equal(result.status, 400);
    assert.match(result.body.error, /score/i);
  });
});

test('rejects scores above 100', async () => {
  await withServer(async (baseUrl) => {
    const result = await request(baseUrl, '/api/learners/l1/progress/statistics-intro', {
      method: 'PUT',
      body: { status: 'completed', score: 101 },
    });
    assert.equal(result.status, 400);
  });
});

test('returns 404 for an unknown course', async () => {
  await withServer(async (baseUrl) => {
    const result = await request(baseUrl, '/api/learners/l1/progress/unknown-course', {
      method: 'PUT',
      body: { status: 'in_progress' },
    });
    assert.equal(result.status, 404);
  });
});

test('reports readiness using profile skills and passed courses', async () => {
  const { readDb } = require('../src/store');
  const db = readDb();
  db.progress.push({
    learnerId: 'l1',
    courseId: 'statistics-intro',
    status: 'completed',
    score: 85,
  });
  writeDb(db);

  await withServer(async (baseUrl) => {
    const result = await request(baseUrl, '/api/learners/l1/report');
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.currentSkills, ['Python', 'SQL', 'Statistics']);
    assert.deepEqual(result.body.missingSkills, ['Power BI']);
    assert.equal(result.body.readinessPercent, 75);
    assert.deepEqual(result.body.courses, [
      {
        courseId: 'statistics-intro',
        title: 'Introduction to Statistics',
        status: 'completed',
        score: 85,
      },
    ]);
  });
});

test('returns 404 for an unknown learner', async () => {
  await withServer(async (baseUrl) => {
    const result = await request(baseUrl, '/api/learners/missing/report');
    assert.equal(result.status, 404);
  });
});
