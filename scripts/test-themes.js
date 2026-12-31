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

(async () => {
  const mod = await import(toFileUrl('src/theme/colors.js'));
  const storage = await import(toFileUrl('src/services/storage.js'));

  const {
    DEFAULT_THEME_ID,
    THEMES,
    THEME_LIST,
    ANSI_COLORS,
    getThemeById,
    COLORS,
    RADII,
  } = mod;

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

  check('DEFAULT_THEME_ID is obsidian', () => {
    assert.strictEqual(DEFAULT_THEME_ID, 'obsidian');
  });

  check('THEME_LIST contains all 14 themes in order', () => {
    assert.deepStrictEqual(
      THEME_LIST.map((t) => t.id),
      [
        'obsidian',
        'graphite',
        'sysadmin',
        'devops',
        'proxmox',
        'netops',
        'nord',
        'ansible',
        'secops',
        'matrix',
        'cyberdeck',
        'amber',
        'bsod',
        'gruvbox',
      ]
    );
  });

  check('all themes share identical color key sets with obsidian', () => {
    const obsKeys = Object.keys(THEMES.obsidian.colors).sort();
    for (const theme of THEME_LIST) {
      assert.deepStrictEqual(
        Object.keys(theme.colors).sort(),
        obsKeys,
        `${theme.id} color keys mismatch`
      );
    }
  });

  check('ANSI_COLORS defines standard and semantic Ansible tokens', () => {
    const required = [
      'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
      'brightBlack', 'brightRed', 'brightGreen', 'brightYellow',
      'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite',
      'ok', 'changed', 'error', 'warning', 'info', 'header',
    ];
    for (const key of required) {
      assert.strictEqual(typeof ANSI_COLORS[key], 'string', `Missing ANSI_COLORS.${key}`);
      assert.ok(ANSI_COLORS[key].startsWith('#'), `ANSI_COLORS.${key} must be hex color`);
    }
  });

  check('all 12 terminal themes define badge, cardRadius, swatches, and terminal metadata', () => {
    const requiredFields = [
      'userPrefix', 'sysTag', 'okStatus', 'promptHost',
      'promptPath', 'placeholder', 'cardPrefix',
    ];
    const terminalThemes = THEME_LIST.filter((t) => t.category !== 'standard');
    assert.strictEqual(terminalThemes.length, 12);
    for (const theme of terminalThemes) {
      assert.strictEqual(theme.isTerminal, true);
      assert.ok(theme.badge && theme.badge.length > 0);
      assert.strictEqual(typeof theme.cardRadius, 'number');
      assert.strictEqual(theme.swatches.length, 4);
      for (const field of requiredFields) {
        assert.strictEqual(typeof theme.terminal[field], 'string');
        assert.ok(theme.terminal[field].length > 0);
      }
    }
  });

  check('getThemeById falls back to obsidian', () => {
    assert.strictEqual(getThemeById('ansible').id, 'ansible');
    assert.strictEqual(getThemeById('nonexistent').id, 'obsidian');
    assert.strictEqual(COLORS.background, THEMES.obsidian.colors.background);
    assert.strictEqual(RADII.card, 20);
  });

  check('no legacy hex codes or arbitrary Tailwind hex classes outside colors.js', () => {
    const twRegex = /(?:bg|text|border|placeholder)-\[#/i;
    const hexRegex = /#[0-9a-fA-F]{3,8}\b/g;
    const root = path.resolve(__dirname, '..');
    const files = [path.join(root, 'App.js')];
    function walk(dir) {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (ent.name.endsWith('.js')) files.push(full);
      }
    }
    walk(path.join(root, 'src'));

    const violations = [];
    for (const full of files) {
      const rel = path.relative(root, full).replace(/\\/g, '/');
      if (rel === 'src/theme/colors.js') continue;
      const content = fs.readFileSync(full, 'utf8');
      if (twRegex.test(content)) {
        violations.push(`${rel}: arbitrary Tailwind hex class`);
      }
      const hexMatches = content.match(hexRegex);
      if (hexMatches && rel !== 'src/i18n/translations.js') {
        violations.push(`${rel}: hardcoded hex ${hexMatches.join(', ')}`);
      }
    }
    assert.deepStrictEqual(violations, []);
  });

  await checkAsync('storage persists every theme ID and falls back on unknown', async () => {
    assert.deepStrictEqual(storage.VALID_THEME_IDS, THEME_LIST.map((t) => t.id));
    for (const theme of THEME_LIST) {
      assert.strictEqual(await storage.saveThemeId(theme.id), theme.id);
      assert.strictEqual(await storage.getThemeId(), theme.id);
    }
    assert.strictEqual(await storage.saveThemeId('unknown'), DEFAULT_THEME_ID);
    assert.strictEqual(await storage.getThemeId(), DEFAULT_THEME_ID);
  });

  console.log(`\nALL ${passed} THEME TESTS PASSED!`);
})().catch((err) => {
  console.error('THEME TEST FAILED:', err);
  process.exit(1);
});
