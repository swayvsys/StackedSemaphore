/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const moduleApi = require('node:module');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');

if (typeof moduleApi.registerHooks === 'function') {
  const asyncStorageStub = `
    const store = new Map();
    export default {
      getItem: async (k) => (store.has(k) ? store.get(k) : null),
      setItem: async (k, v) => { store.set(k, String(v)); },
      removeItem: async (k) => { store.delete(k); },
      multiRemove: async (keys) => { for (const k of keys) store.delete(k); },
    };
  `;
  moduleApi.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@react-native-async-storage/async-storage') {
        return {
          url: `data:text/javascript,${encodeURIComponent(asyncStorageStub)}`,
          shortCircuit: true,
        };
      }
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        !path.extname(specifier) &&
        context.parentURL?.startsWith('file:')
      ) {
        const basePath = path.resolve(
          path.dirname(fileURLToPath(context.parentURL)),
          specifier
        );
        const candidatePath = `${basePath}.js`;
        if (fs.existsSync(candidatePath)) {
          return { url: pathToFileURL(candidatePath).href, shortCircuit: true };
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

function toFileUrl(rel) {
  return pathToFileURL(path.resolve(__dirname, '..', rel)).href;
}

function createMockResponse({ status = 200, body = '', contentType = 'application/json' }) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => (String(name).toLowerCase() === 'content-type' ? contentType : null),
    },
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

(async () => {
  const api = await import(toFileUrl('src/services/semaphoreApi.js'));
  const storage = await import(toFileUrl('src/services/storage.js'));
  const ansi = await import(toFileUrl('src/utils/ansiParser.js'));
  const helpers = await import(toFileUrl('src/utils/taskHelpers.js'));
  const dates = await import(toFileUrl('src/utils/formatDate.js'));

  const buildOpt = require('../plugins/withAndroidBuildOptimization.js');
  const releaseSign = require('../plugins/withAndroidReleaseSigning.js');

  let passed = 0;
  function check(name, fn) {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  }
  async function checkAsync(name, fn) {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  }

  // Storage helpers
  check('normalizeServerUrl and sanitizeToken handle homelab inputs', () => {
    assert.strictEqual(storage.normalizeServerUrl('192.168.1.50:3000/'), 'http://192.168.1.50:3000');
    assert.strictEqual(storage.normalizeServerUrl('semaphore.example.org///'), 'https://semaphore.example.org');
    assert.strictEqual(storage.sanitizeToken('Bearer my_secret_token '), 'my_secret_token');
    assert.strictEqual(storage.sanitizeToken('"abc123"'), 'abc123');
    assert.strictEqual(storage.deriveHostLabel('http://10.0.0.5:3000/api'), '10.0.0.5');
  });

  // Semaphore API client tests
  await checkAsync('testConnection sends Bearer auth to GET /api/projects and reads version', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, method: init.method, auth: init.headers.Authorization });
      if (url.endsWith('/api/projects')) {
        return createMockResponse({ body: [{ id: 1, name: 'Homelab' }] });
      }
      if (url.endsWith('/api/info')) {
        return createMockResponse({ body: { version: '2.10.22' } });
      }
      return createMockResponse({ status: 404, body: {} });
    };

    const res = await api.testConnection({
      serverUrl: 'https://sem.example.org/',
      apiToken: 'Bearer tok_xyz',
      fetchImpl: mockFetch,
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.projects.length, 1);
    assert.strictEqual(res.serverVersion, '2.10.22');
    assert.strictEqual(calls[0].url, 'https://sem.example.org/api/projects');
    assert.strictEqual(calls[0].auth, 'Bearer tok_xyz');
  });

  await checkAsync('testConnection reports UNAUTHORIZED cleanly on 401', async () => {
    const mockFetch = async () =>
      createMockResponse({ status: 401, body: { error: 'Unauthorized' } });
    const res = await api.testConnection({
      serverUrl: 'http://10.0.0.2:3000',
      apiToken: 'bad',
      fetchImpl: mockFetch,
    });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.code, 'UNAUTHORIZED');
  });

  await checkAsync('fetchLastTasks, fetchTemplates, runTask, fetchTaskOutput, stopTask hit exact endpoints', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
      if (url.endsWith('/tasks/last')) {
        return createMockResponse({ body: [{ id: 42, status: 'running', template_id: 7 }] });
      }
      if (url.endsWith('/templates')) {
        return createMockResponse({ body: [{ id: 7, name: 'Patch Nodes', playbook: 'patch.yml' }] });
      }
      if (url.endsWith('/tasks') && init.method === 'POST') {
        return createMockResponse({ status: 201, body: { id: 99, status: 'waiting', template_id: 7 } });
      }
      if (url.endsWith('/tasks/99/output')) {
        return createMockResponse({
          body: [{ task_id: 99, time: '2026-12-31T12:00:00Z', output: 'ok: [node1]' }],
        });
      }
      if (url.endsWith('/tasks/99/stop') && init.method === 'POST') {
        return createMockResponse({ status: 204, body: '' });
      }
      return createMockResponse({ status: 404, body: {} });
    };

    const opts = { serverUrl: 'http://10.0.0.2:3000', apiToken: 'tok', projectId: 1, fetchImpl: mockFetch };

    const tasks = await api.fetchLastTasks(opts);
    assert.strictEqual(tasks[0].id, 42);

    const templates = await api.fetchTemplates(opts);
    assert.strictEqual(templates[0].playbook, 'patch.yml');

    const started = await api.runTask({
      ...opts,
      templateId: 7,
      limit: 'web01',
      message: 'manual test',
    });
    assert.strictEqual(started.id, 99);
    const runCall = calls.find((c) => c.url.endsWith('/tasks') && c.method === 'POST');
    assert.deepStrictEqual(runCall.body, {
      template_id: 7,
      limit: 'web01',
      message: 'manual test',
      debug: false,
      dry_run: false,
      diff: false,
    });

    const output = await api.fetchTaskOutput({ ...opts, taskId: 99 });
    assert.strictEqual(output.length, 1);
    assert.strictEqual(output[0].output, 'ok: [node1]');

    const stopRes = await api.stopTask({ ...opts, taskId: 99 });
    assert.strictEqual(stopRes, null);
  });

  await checkAsync('fetchTaskOutput assigns unique keys when Semaphore returns id: 0 for every line', async () => {
    const mockFetch = async () =>
      createMockResponse({
        body: [
          { id: 0, task_id: 77, time: '2026-12-31T12:00:00Z', output: 'PLAY [all]' },
          { id: 0, task_id: 77, time: '2026-12-31T12:00:01Z', output: 'ok: [node1]' },
          { id: 0, task_id: 77, time: '2026-12-31T12:00:02Z', output: 'changed: [node1]' },
        ],
      });
    const lines = await api.fetchTaskOutput({
      serverUrl: 'http://10.0.0.2:3000',
      apiToken: 'tok',
      projectId: 1,
      taskId: 77,
      fetchImpl: mockFetch,
    });
    const ids = lines.map((l) => l.id);
    assert.strictEqual(ids.length, 3);
    assert.strictEqual(new Set(ids).size, 3);
    assert.deepStrictEqual(ids, ['77-0', '77-1', '77-2']);
  });

  await checkAsync('fetchTaskOutput also handles plain-text response fallback', async () => {
    const mockFetch = async () =>
      createMockResponse({ body: 'PLAY [all]\nok: [host1]', contentType: 'text/plain' });
    const lines = await api.fetchTaskOutput({
      serverUrl: 'http://10.0.0.2:3000',
      apiToken: 'tok',
      projectId: 1,
      taskId: 5,
      fetchImpl: mockFetch,
    });
    assert.strictEqual(lines.length, 2);
    assert.strictEqual(lines[1].output, 'ok: [host1]');
  });

  // ANSI parser tests
  check('parseAnsiLine parses SGR ANSI colors and strips escape sequences', () => {
    const line = '\x1b[0;32mok: [web01]\x1b[0m \x1b[1;31mFAILED!\x1b[0m';
    const parsed = ansi.parseAnsiLine(line);
    assert.strictEqual(parsed.plainText, 'ok: [web01] FAILED!');
    assert.strictEqual(parsed.segments[0].colorKey, 'green');
    assert.strictEqual(parsed.segments[0].text, 'ok: [web01]');
    assert.strictEqual(parsed.segments[2].colorKey, 'red');
    assert.strictEqual(parsed.segments[2].bold, true);
    assert.strictEqual(ansi.stripAnsi(line), 'ok: [web01] FAILED!');
  });

  check('parseAnsiLine applies Ansible semantic fallback colors when no ANSI codes exist', () => {
    assert.strictEqual(ansi.parseAnsiLine('ok: [host1]').segments[0].colorKey, 'ok');
    assert.strictEqual(ansi.parseAnsiLine('changed: [host1]').segments[0].colorKey, 'changed');
    assert.strictEqual(ansi.parseAnsiLine('fatal: [host1]: FAILED!').segments[0].colorKey, 'error');
    assert.strictEqual(ansi.parseAnsiLine('[WARNING]: Host file empty').segments[0].colorKey, 'warning');
    assert.strictEqual(ansi.parseAnsiLine('TASK [Install packages] ***').segments[0].colorKey, 'header');
  });

  check('isErrorOrWarningLine catches real errors/warnings and ignores zero-failure recap', () => {
    assert.strictEqual(ansi.isErrorOrWarningLine('ok: [host1]'), false);
    assert.strictEqual(ansi.isErrorOrWarningLine('changed: [host1]'), false);
    assert.strictEqual(
      ansi.isErrorOrWarningLine('host1 : ok=5 changed=1 unreachable=0 failed=0 skipped=0'),
      false
    );
    assert.strictEqual(
      ansi.isErrorOrWarningLine('host1 : ok=5 changed=0 unreachable=0 failed=1 skipped=0'),
      true
    );
    assert.strictEqual(ansi.isErrorOrWarningLine('fatal: [db01]: UNREACHABLE!'), true);
    assert.strictEqual(ansi.isErrorOrWarningLine('\x1b[0;35m[WARNING]: Deprecation\x1b[0m'), true);
  });

  // Task helpers & duration
  check('taskHelpers filter, count, and detect active tasks accurately', () => {
    const list = [
      { id: 1, status: 'running', tpl_alias: 'Deploy' },
      { id: 2, status: 'waiting', template_id: 10 },
      { id: 3, status: 'success', template_id: 10 },
      { id: 4, status: 'error', template_id: 11 },
      { id: 5, status: 'stopped', template_id: 12 },
    ];
    assert.strictEqual(helpers.hasActiveTasks(list), true);
    assert.deepStrictEqual(helpers.countTasksByFilter(list), { all: 5, running: 2, error: 1 });
    assert.strictEqual(helpers.filterTasks(list, 'all').length, 5);
    assert.strictEqual(helpers.filterTasks(list, 'running').length, 2);
    assert.strictEqual(helpers.filterTasks(list, 'error').length, 1);
    assert.strictEqual(helpers.resolveTemplateName(list[0], {}), 'Deploy');
    assert.strictEqual(helpers.resolveTemplateName(list[1], { 10: { name: 'Backup' } }), 'Backup');
    assert.strictEqual(helpers.resolveTemplateName(list[4], {}), 'Template #12');
  });

  check('formatDuration formats compact runtimes', () => {
    assert.strictEqual(dates.formatDuration('2026-01-01T10:00:00Z', '2026-01-01T10:00:00.500Z'), '<1s');
    assert.strictEqual(dates.formatDuration('2026-01-01T10:00:00Z', '2026-01-01T10:00:42Z'), '42s');
    assert.strictEqual(dates.formatDuration('2026-01-01T10:00:00Z', '2026-01-01T10:03:07Z'), '3m 07s');
    assert.strictEqual(dates.formatDuration('2026-01-01T10:00:00Z', '2026-01-01T11:05:00Z'), '1h 05m');
    assert.strictEqual(dates.formatDuration(null, null), '—');
  });

  // Expo plugin pure helper checks
  check('withAndroidBuildOptimization injects stackedSemaphoreAbiCodes idempotently', () => {
    const sample = 'android {\n    compileSdkVersion 35\n}\n';
    const once = buildOpt.applyAbiSplitsToGradle(sample);
    const twice = buildOpt.applyAbiSplitsToGradle(once);
    assert.ok(once.includes('stackedSemaphoreAbiCodes'));
    assert.ok(!once.includes('stackedMemosAbiCodes'));
    assert.strictEqual(once, twice);
  });

  check('withAndroidReleaseSigning injects conditional release signing idempotently', () => {
    const sample = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.debug
        }
    }
}`;
    const once = releaseSign.applyReleaseSigningToGradle(sample);
    const twice = releaseSign.applyReleaseSigningToGradle(once);
    assert.ok(once.includes('System.getenv("RELEASE_STORE_FILE")'));
    assert.strictEqual(once, twice);
  });

  console.log(`\nALL ${passed} SEMAPHORE TESTS PASSED!`);
})().catch((err) => {
  console.error('SEMAPHORE TEST FAILED:', err);
  process.exit(1);
});
