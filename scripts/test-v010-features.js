/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const moduleApi = require('node:module');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');

const asyncStoreMap = new Map();

if (typeof moduleApi.registerHooks === 'function') {
  const asyncStorageStub = `
    const store = globalThis.__testAsyncStoreMap;
    export default {
      getItem: async (k) => (store.has(k) ? store.get(k) : null),
      setItem: async (k, v) => { store.set(k, String(v)); },
      removeItem: async (k) => { store.delete(k); },
      multiRemove: async (keys) => { for (const k of keys) store.delete(k); },
    };
  `;
  const rnStub = `
    export const Platform = { OS: 'android', Version: 34 };
    export const PermissionsAndroid = { request: async () => 'granted' };
  `;
  const notifierStub = `
    export default null;
  `;
  globalThis.__testAsyncStoreMap = asyncStoreMap;
  moduleApi.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@react-native-async-storage/async-storage') {
        return {
          url: `data:text/javascript,${encodeURIComponent(asyncStorageStub)}`,
          shortCircuit: true,
        };
      }
      if (specifier === 'react-native') {
        return {
          url: `data:text/javascript,${encodeURIComponent(rnStub)}`,
          shortCircuit: true,
        };
      }
      if (specifier === '../../modules/task-notifier') {
        return {
          url: `data:text/javascript,${encodeURIComponent(notifierStub)}`,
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

function createMockSecureStore() {
  const map = new Map();
  return {
    _map: map,
    isAvailableAsync: async () => true,
    setItemAsync: async (k, v) => { map.set(k, String(v)); },
    getItemAsync: async (k) => (map.has(k) ? map.get(k) : null),
    deleteItemAsync: async (k) => { map.delete(k); },
  };
}

(async () => {
  const survey = await import(toFileUrl('src/utils/surveyHelpers.js'));
  const api = await import(toFileUrl('src/services/semaphoreApi.js'));
  const helpers = await import(toFileUrl('src/utils/taskHelpers.js'));
  const storage = await import(toFileUrl('src/services/storage.js'));
  const appLock = await import(toFileUrl('src/services/appLock.js'));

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

  // Survey helpers
  check('surveyHelpers normalize, validate, and serialize survey_vars', () => {
    const vars = survey.normalizeSurveyVars([
      { name: 'target_env', title: 'Target', type: 'enum', required: true, values: [{ name: 'Prod', value: 'prod' }] },
      { name: 'replicas', title: 'Replicas', type: 'integer', required: false },
      { name: 'api_secret', title: 'Secret', type: 'secret', required: true },
    ]);
    assert.strictEqual(vars.length, 3);

    const invalidMissing = survey.validateSurveyValues(vars, { target_env: 'prod', replicas: '3' });
    assert.strictEqual(invalidMissing.valid, false);
    assert.deepStrictEqual(invalidMissing.missingNames, ['Secret']);

    const invalidInt = survey.validateSurveyValues(vars, { target_env: 'prod', replicas: 'abc', api_secret: 's3cr3t' });
    assert.strictEqual(invalidInt.valid, false);
    assert.deepStrictEqual(invalidInt.invalidIntNames, ['Replicas']);

    const valid = survey.validateSurveyValues(vars, { target_env: 'prod', replicas: '4', api_secret: 's3cr3t' });
    assert.strictEqual(valid.valid, true);

    const serialized = survey.serializeSurveyEnvironment(vars, { target_env: 'prod', replicas: '4', api_secret: 's3cr3t' });
    assert.strictEqual(serialized.hasValues, true);
    assert.deepStrictEqual(serialized.environmentObject, {
      target_env: 'prod',
      replicas: 4,
      api_secret: 's3cr3t',
    });
    assert.strictEqual(serialized.environmentJson, JSON.stringify({ target_env: 'prod', replicas: 4, api_secret: 's3cr3t' }));
  });

  // Extended Semaphore API
  await checkAsync('runTask sends dry_run, diff, debug, tags, skip_tags, and environment', async () => {
    let sentBody = null;
    const mockFetch = async (_url, init) => {
      sentBody = JSON.parse(init.body);
      return createMockResponse({ status: 201, body: { id: 101, status: 'waiting' } });
    };
    await api.runTask({
      serverUrl: 'http://10.0.0.1:3000',
      apiToken: 'tok',
      projectId: 1,
      templateId: 5,
      limit: 'db01',
      message: 'check mode',
      dryRun: true,
      diff: true,
      debug: true,
      tags: 'deploy, nginx',
      skipTags: 'restart',
      environmentJson: '{"env":"staging"}',
      fetchImpl: mockFetch,
    });
    assert.deepStrictEqual(sentBody, {
      template_id: 5,
      limit: 'db01',
      message: 'check mode',
      dry_run: true,
      diff: true,
      debug: true,
      environment: '{"env":"staging"}',
      params: {
        tags: ['deploy', 'nginx'],
        skip_tags: ['restart'],
      },
    });
  });

  await checkAsync('fetchViews sorts by position and fetchTemplateTasks returns null on 404', async () => {
    const mockFetch = async (url) => {
      if (url.endsWith('/views')) {
        return createMockResponse({
          body: [
            { id: 2, title: 'Docker', position: 2 },
            { id: 1, title: 'Updates', position: 0 },
          ],
        });
      }
      if (url.endsWith('/templates/99/tasks')) {
        return createMockResponse({ status: 404, body: {} });
      }
      if (url.endsWith('/templates/5')) {
        return createMockResponse({ body: { id: 5, name: 'Deploy', survey_vars: [] } });
      }
      return createMockResponse({ body: [] });
    };
    const opts = { serverUrl: 'http://10.0.0.1:3000', apiToken: 'tok', projectId: 1, fetchImpl: mockFetch };
    const views = await api.fetchViews(opts);
    assert.deepStrictEqual(views.map((v) => v.title), ['Updates', 'Docker']);
    const missing = await api.fetchTemplateTasks({ ...opts, templateId: 99 });
    assert.strictEqual(missing, null);
    const detail = await api.fetchTemplate({ ...opts, templateId: 5 });
    assert.strictEqual(detail.id, 5);
  });

  await checkAsync('setScheduleActive falls back to full PUT on 404', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, method: init.method, body: JSON.parse(init.body) });
      if (url.endsWith('/schedules/7/active')) {
        return createMockResponse({ status: 404, body: {} });
      }
      return createMockResponse({ status: 204, body: '' });
    };
    const schedule = { id: 7, name: 'Nightly Patch', cron_format: '0 3 * * *', template_id: 2, active: true };
    await api.setScheduleActive({
      serverUrl: 'http://10.0.0.1:3000',
      apiToken: 'tok',
      projectId: 1,
      schedule,
      active: false,
      fetchImpl: mockFetch,
    });
    assert.strictEqual(calls.length, 2);
    assert.strictEqual(calls[0].method, 'PUT');
    assert.strictEqual(calls[1].url.endsWith('/schedules/7'), true);
    assert.strictEqual(calls[1].body.active, false);
    assert.strictEqual(calls[1].body.name, 'Nightly Patch');
  });

  await checkAsync('fetchInventories, fetchInventory, fetchRepositories, fetchEnvironments work', async () => {
    const mockFetch = async (url) => {
      if (url.endsWith('/inventory/1')) return createMockResponse({ body: { id: 1, name: 'Homelab', type: 'static', inventory: '[all]\nnode1' } });
      if (url.endsWith('/inventory')) return createMockResponse({ body: [{ id: 1, name: 'Homelab', type: 'static' }] });
      if (url.endsWith('/repositories')) return createMockResponse({ body: [{ id: 3, name: 'ansible-repo', git_branch: 'main' }] });
      if (url.endsWith('/environment')) return createMockResponse({ body: [{ id: 2, name: 'Prod Env', json: '{}' }] });
      return createMockResponse({ body: [] });
    };
    const opts = { serverUrl: 'http://10.0.0.1:3000', apiToken: 'tok', projectId: 1, fetchImpl: mockFetch };
    assert.strictEqual((await api.fetchInventories(opts))[0].name, 'Homelab');
    assert.strictEqual((await api.fetchInventory({ ...opts, inventoryId: 1 })).inventory, '[all]\nnode1');
    assert.strictEqual((await api.fetchRepositories(opts))[0].git_branch, 'main');
    assert.strictEqual((await api.fetchEnvironments(opts))[0].name, 'Prod Env');
  });

  check('extractHostsFromTaskOutput parses ANSI PLAY RECAP and falls back to task lines', () => {
    const recapLines = [
      { output: 'TASK [Ping] ***' },
      { output: '\x1b[0;32mok: [web01]\x1b[0m' },
      { output: 'PLAY RECAP ***' },
      { output: '\x1b[0;32mweb01\x1b[0m : ok=5 changed=0 unreachable=0 failed=0 skipped=0' },
      { output: '\x1b[0;33mdb01\x1b[0m : ok=4 changed=2 unreachable=0 failed=0 skipped=0' },
      { output: '\x1b[0;31mpve02\x1b[0m : ok=1 changed=0 unreachable=0 failed=1 skipped=0' },
    ];
    const recapHosts = helpers.extractHostsFromTaskOutput(recapLines);
    assert.deepStrictEqual(
      recapHosts.map((h) => [h.host, h.status, h.source]),
      [
        ['db01', 'changed', 'recap'],
        ['pve02', 'error', 'recap'],
        ['web01', 'ok', 'recap'],
      ]
    );

    const noRecapLines = [
      { output: 'ok: [node-a]' },
      { output: 'changed: [node-b]' },
      { output: 'fatal: [node-c]: FAILED!' },
    ];
    const fallbackHosts = helpers.extractHostsFromTaskOutput(noRecapLines);
    assert.deepStrictEqual(
      fallbackHosts.map((h) => [h.host, h.status, h.source]),
      [
        ['node-a', 'ok', 'line'],
        ['node-b', 'changed', 'line'],
        ['node-c', 'error', 'line'],
      ]
    );
  });

  check('findLatestTaskForInventory picks newest task matching inventory templates', () => {
    const tpls = [
      { id: 10, inventory_id: 2 },
      { id: 11, inventory_id: 3 },
      { id: 12, inventory_id: 2 },
    ];
    const taskList = [
      { id: 50, template_id: 10, status: 'success' },
      { id: 80, template_id: 11, status: 'success' },
      { id: 75, template_id: 12, status: 'error' },
    ];
    const found = helpers.findLatestTaskForInventory(2, taskList, tpls);
    assert.strictEqual(found.id, 75);
    assert.strictEqual(helpers.findLatestTaskForInventory(99, taskList, tpls), null);
  });

  // Task helpers
  check('taskHelpers detectFinishedTasks, getLatestTaskByTemplate, formatCronSummary', () => {
    const prev = [
      { id: 10, template_id: 1, status: 'running' },
      { id: 11, template_id: 2, status: 'success' },
    ];
    const next = [
      { id: 12, template_id: 1, status: 'running' },
      { id: 10, template_id: 1, status: 'success' },
      { id: 11, template_id: 2, status: 'success' },
    ];
    const finished = helpers.detectFinishedTasks(prev, next);
    assert.strictEqual(finished.length, 1);
    assert.strictEqual(finished[0].id, 10);

    const latest = helpers.getLatestTaskByTemplate(next);
    assert.strictEqual(latest['1'].id, 12);
    assert.strictEqual(latest['2'].id, 11);

    assert.strictEqual(helpers.formatCronSummary('@daily', 'en'), 'Daily');
    assert.strictEqual(helpers.formatCronSummary('@daily', 'de'), 'Täglich');
    assert.strictEqual(helpers.formatCronSummary('*/15 * * * *', 'en'), 'Every 15 min');
    assert.strictEqual(helpers.formatCronSummary('30 3 * * *', 'de'), 'Täglich um 03:30');
    assert.strictEqual(helpers.formatCronSummary('0 4 * * 1', 'de'), 'Mo um 04:00');
  });

  // Secure storage & Multi-server profiles
  await checkAsync('multi-server profiles store tokens in SecureStore and not plaintext AsyncStorage', async () => {
    asyncStoreMap.clear();
    const secureStore = createMockSecureStore();

    // Seed legacy v0.0.1 plaintext credentials
    asyncStoreMap.set('@semaphore_server_url', 'http://10.0.0.5:3000');
    asyncStoreMap.set('@semaphore_api_token', 'legacy_tok_1');

    const migrated = await storage.loadServerProfiles({ secureStore });
    assert.strictEqual(migrated.profiles.length, 1);
    assert.strictEqual(migrated.profiles[0].apiToken, 'legacy_tok_1');
    assert.strictEqual(asyncStoreMap.has('@semaphore_api_token'), false);

    // Add second server
    const added = await storage.upsertServerProfile(
      {
        id: 'profile-vps',
        label: 'Prod VPS',
        serverUrl: 'https://vps.example.org',
        apiToken: 'vps_tok_2',
        wireGuardTunnelName: 'vps-wg',
      },
      { secureStore }
    );
    assert.strictEqual(added.profiles.length, 2);

    const rawMetadata = asyncStoreMap.get('@semaphore_server_profiles');
    assert.ok(rawMetadata && !rawMetadata.includes('vps_tok_2') && !rawMetadata.includes('legacy_tok_1'));
    assert.strictEqual(secureStore._map.get('semaphore_token_profile-vps'), 'vps_tok_2');

    // Switch & delete
    const switched = await storage.setActiveServerProfile('profile-vps', { secureStore });
    assert.strictEqual(switched.label, 'Prod VPS');
    const afterDelete = await storage.deleteServerProfile('profile-vps', { secureStore });
    assert.strictEqual(afterDelete.profiles.length, 1);
    assert.strictEqual(secureStore._map.has('semaphore_token_profile-vps'), false);
  });

  await checkAsync('AppLock & TaskAlert settings persist and shouldLockOnResume enforces timeout', async () => {
    const lockSaved = await storage.saveAppLockSettings({ enabled: true, timeoutSeconds: 60 });
    assert.deepStrictEqual(lockSaved, { enabled: true, timeoutSeconds: 60 });
    assert.deepStrictEqual(await storage.loadAppLockSettings(), { enabled: true, timeoutSeconds: 60 });

    const alertSaved = await storage.saveTaskAlertSettings({ enabled: false, vibrate: false });
    assert.deepStrictEqual(alertSaved, { enabled: false, vibrate: false, systemNotification: false });

    assert.strictEqual(appLock.shouldLockOnResume({ enabled: false, timeoutSeconds: 0, backgroundedAt: 1000, now: 9999 }), false);
    assert.strictEqual(appLock.shouldLockOnResume({ enabled: true, timeoutSeconds: 60, backgroundedAt: 1000, now: 30000 }), false);
    assert.strictEqual(appLock.shouldLockOnResume({ enabled: true, timeoutSeconds: 60, backgroundedAt: 1000, now: 62000 }), true);
    assert.strictEqual(appLock.shouldLockOnResume({ enabled: true, timeoutSeconds: 0, backgroundedAt: 1000, now: 1001 }), true);
  });

  await checkAsync('pinned templates and configurable polling settings persist cleanly', async () => {
    const pinned1 = await storage.togglePinnedTemplate('prof1:1', 42);
    assert.deepStrictEqual(pinned1, ['42']);
    const pinned2 = await storage.togglePinnedTemplate('prof1:1', 7);
    assert.deepStrictEqual(pinned2, ['42', '7']);
    assert.deepStrictEqual(await storage.loadPinnedTemplates('prof1:1'), ['42', '7']);
    const pinned3 = await storage.togglePinnedTemplate('prof1:1', 42);
    assert.deepStrictEqual(pinned3, ['7']);

    assert.deepStrictEqual(storage.normalizePollingSettings({ dashboardSeconds: 99, logSeconds: 0.1 }), {
      dashboardSeconds: 3,
      logSeconds: 1.5,
    });
    const savedPoll = await storage.savePollingSettings({ dashboardSeconds: 5, logSeconds: 2 });
    assert.deepStrictEqual(savedPoll, { dashboardSeconds: 5, logSeconds: 2 });
    assert.deepStrictEqual(await storage.loadPollingSettings(), { dashboardSeconds: 5, logSeconds: 2 });
  });

  await checkAsync('fetchProjectEvents and runTask buildTaskId work properly', async () => {
    let sentBody = null;
    const mockFetch = async (url, init) => {
      if (url.endsWith('/events')) {
        return createMockResponse({ body: [{ id: 1, description: 'Task started', object_type: 'task', username: 'admin' }] });
      }
      sentBody = JSON.parse(init.body);
      return createMockResponse({ status: 201, body: { id: 202, status: 'waiting' } });
    };
    const opts = { serverUrl: 'http://10.0.0.1:3000', apiToken: 'tok', projectId: 1, fetchImpl: mockFetch };
    const evs = await api.fetchProjectEvents(opts);
    assert.strictEqual(evs.length, 1);
    assert.strictEqual(evs[0].object_type, 'task');

    await api.runTask({ ...opts, templateId: 9, buildTaskId: 88 });
    assert.strictEqual(sentBody.build_task_id, 88);
  });

  const logExport = await import(toFileUrl('src/utils/logExportHelper.js'));
  const taskNotifier = await import(toFileUrl('src/services/taskNotifier.js'));
  const withTaskNotifier = require('../plugins/withTaskNotifier.js');

  check('release infrastructure files exist with StackedSemaphore branding', () => {
    const root = path.resolve(__dirname, '..');
    const requiredFiles = [
      'LICENSE',
      'README.md',
      '.github/workflows/ci.yml',
      '.github/workflows/release.yml',
      'fastlane/metadata/android/en-US/title.txt',
      'fastlane/metadata/android/en-US/short_description.txt',
      'fastlane/metadata/android/en-US/full_description.txt',
      'fastlane/metadata/android/en-US/changelogs/2.txt',
      'fastlane/metadata/android/en-US/changelogs/3.txt',
      'fastlane/metadata/android/de-DE/title.txt',
      'fastlane/metadata/android/de-DE/short_description.txt',
      'fastlane/metadata/android/de-DE/full_description.txt',
      'fastlane/metadata/android/de-DE/changelogs/2.txt',
      'fastlane/metadata/android/de-DE/changelogs/3.txt',
    ];
    for (const rel of requiredFiles) {
      assert.ok(fs.existsSync(path.join(root, rel)), `Missing release file: ${rel}`);
    }
    const releaseYml = fs.readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
    assert.ok(releaseYml.includes('StackedSemaphore-'));
    assert.ok(!releaseYml.includes('StackedMemos'));

    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const appCfg = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
    assert.strictEqual(pkg.version, '1.1.0');
    assert.strictEqual(appCfg.expo.version, '1.1.0');
    assert.strictEqual(appCfg.expo.android.versionCode, 3);
  });

  check('logExportHelper builds safe filenames and ANSI-stripped content', () => {
    assert.strictEqual(
      logExport.buildLogExportFilename(42, 'Deploy Homelab / Prod!'),
      'semaphore-task-42-deploy-homelab-prod.log'
    );
    const content = logExport.buildLogExportContent({
      task: { id: 42, status: 'success', limit: 'web01' },
      templateName: 'Patch',
      outputLines: [{ output: '\x1b[0;32mok: [web01]\x1b[0m' }],
    });
    assert.ok(content.includes('Task ID: #42'));
    assert.ok(content.includes('Template: Patch'));
    assert.ok(content.includes('Limit: web01'));
    assert.ok(content.includes('ok: [web01]'));
    assert.ok(!content.includes('\x1b['));
  });

  check('extractHostsFromStaticInventory parses INI & YAML and toggleLimitHost toggles cleanly', () => {
    const ini = `
# comment
[webservers]
web01 ansible_host=10.0.0.1
web02
[webservers:vars]
ansible_user=root
[db]
db01
`;
    assert.deepStrictEqual(
      helpers.extractHostsFromStaticInventory(ini),
      ['db', 'db01', 'web01', 'web02', 'webservers']
    );

    const yaml = `
all:
  hosts:
    pve01:
      ansible_host: 10.0.0.10
    pve02:
`;
    assert.deepStrictEqual(
      helpers.extractHostsFromStaticInventory(yaml),
      ['pve01', 'pve02']
    );

    assert.strictEqual(helpers.toggleLimitHost('', 'web01'), 'web01');
    assert.strictEqual(helpers.toggleLimitHost('web01', 'db01'), 'web01,db01');
    assert.strictEqual(helpers.toggleLimitHost('web01,db01', 'web01'), 'db01');
  });

  await checkAsync('taskNotifier wrapper and storage systemNotification persistence work', async () => {
    let notified = null;
    const mockMod = {
      hasNotificationPermission: async () => true,
      notifyTaskStatus: async (taskId, title, body, isError) => {
        notified = { taskId, title, body, isError };
        return { ok: true };
      },
    };
    assert.strictEqual(
      taskNotifier.isNativeTaskNotifierAvailable({ nativeModule: mockMod, platformOs: 'android' }),
      true
    );
    assert.strictEqual(
      await taskNotifier.requestNotificationPermission({ nativeModule: mockMod, platformOs: 'android' }),
      true
    );
    const res = await taskNotifier.sendTaskCompletionNotification({
      taskId: 77,
      title: 'Done',
      body: 'Patch (#77)',
      isError: false,
      nativeModule: mockMod,
      platformOs: 'android',
    });
    assert.strictEqual(res.ok, true);
    assert.deepStrictEqual(notified, { taskId: 77, title: 'Done', body: 'Patch (#77)', isError: false });

    const savedAlerts = await storage.saveTaskAlertSettings({
      enabled: true,
      vibrate: false,
      systemNotification: true,
    });
    assert.deepStrictEqual(savedAlerts, { enabled: true, vibrate: false, systemNotification: true });
    assert.strictEqual(typeof withTaskNotifier, 'function');
  });

  console.log(`\nALL ${passed} V0.1.0 FEATURE TESTS PASSED!`);
})().catch((err) => {
  console.error('V0.1.0 TEST FAILED:', err);
  process.exit(1);
});
