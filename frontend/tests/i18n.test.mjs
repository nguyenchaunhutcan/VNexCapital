import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const base = new URL('../src/i18n/', import.meta.url);
const catalog = language => JSON.parse(fs.readFileSync(new URL(`locales/${language}.json`, base), 'utf8'));

function load(saved = null, blocked = false) {
  const storage = new Map(saved === null ? [] : [['vnxcapital_language', saved]]);
  const document = { documentElement: { lang: '' } };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('index.ts', base), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, {
    exports, document,
    localStorage: {
      getItem(key) { if (blocked) throw new Error('blocked'); return storage.get(key) ?? null; },
      setItem(key, value) { if (blocked) throw new Error('blocked'); storage.set(key, value); },
    },
    require(name) {
      if (name.startsWith('./locales/')) return catalog(name.includes('/en.') ? 'en' : 'vi');
      if (name === 'i18next') return require(name).createInstance();
      return require(name);
    },
  });
  return { ...exports, storage, document };
}

test('catalogs have identical keys, matching interpolation tokens and non-empty translations', () => {
  const vi = catalog('vi'), en = catalog('en');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(vi).sort());
  const tokens = text => [...text.matchAll(/{{([^}]+)}}/g)].map(m => m[1]).sort();
  for (const key of Object.keys(vi)) {
    assert.ok(en[key].trim(), key);
    assert.deepEqual(tokens(en[key]), tokens(vi[key]), key);
  }
});

test('defaults to Vietnamese, switches immediately, persists and updates document language', () => {
  const app = load();
  assert.equal(app.getLanguage(), 'vi');
  assert.equal(app.translate('Lưu'), 'Lưu');
  app.setLanguage('en');
  assert.equal(app.translate('Lưu'), 'Save');
  assert.equal(app.translate('Tổng quan tài sản'), 'Asset overview');
  assert.equal(app.getLocale(), 'en-US');
  assert.equal(app.document.documentElement.lang, 'en');
  assert.equal(app.storage.get(app.LANGUAGE_STORAGE_KEY), 'en');
  app.setLanguage('vi');
  assert.equal(app.translate('Lưu'), 'Lưu');
  assert.equal(app.getLocale(), 'vi-VN');
});

test('restores English and tolerates malformed or unavailable storage', () => {
  assert.equal(load('en').getLanguage(), 'en');
  assert.equal(load('fr').getLanguage(), 'vi');
  const app = load(null, true);
  assert.doesNotThrow(() => app.setLanguage('en'));
  assert.equal(app.translate('Đăng nhập'), 'Sign in');
});

test('interpolation preserves supplied content and unknown text, including markup and punctuation', () => {
  const app = load('en');
  const name = '<script>Tiết kiệm</script>';
  assert.equal(app.translate('Tài khoản {{value0}}', { value0: name }), `Account ${name}`);
  assert.equal(app.translate('Custom user text: giữ nguyên.'), 'Custom user text: giữ nguyên.');
  assert.equal(app.translate(' Cổ phiếu '), ' Equities ');
  assert.equal(app.translate(1000), 1000);
  assert.equal(app.translate(null), null);
  assert.equal(app.translate('{{count}} năm', { count: 1 }), '1 year');
  assert.equal(app.translate('{{count}} năm', { count: 2 }), '2 years');
});

test('selected locale changes separators while retaining VND and the original amount', () => {
  const app = load('vi');
  const format = () => new Intl.NumberFormat(app.getLocale(), { style: 'currency', currency: 'VND' }).format(1234567);
  assert.match(format(), /1\.234\.567/);
  app.setLanguage('en');
  assert.match(format(), /1,234,567/);
  assert.match(format(), /₫|VND/);
});

test('number inputs round-trip both locales, including decimals, negatives and partial edits', () => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../src/utils/numberInput.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, { exports });
  const { formatNumberInput: format, parseNumberInput: parse, numberInputError: error } = exports;
  for (const raw of ['1234567', '1234.50', '1.', '0.5', '-5000', '']) {
    for (const locale of ['vi-VN', 'en-US']) assert.equal(parse(format(raw, locale), 4, locale), raw);
  }
  assert.equal(format('1234.50', 'en-US'), '1,234.50');
  assert.equal(parse('1,234.50', 4, 'en-US'), '1234.50');
  assert.equal(parse('5000000.00', 0, 'en-US'), null);
  assert.equal(parse('1e6', 0, 'en-US'), null);
  assert.equal(parse('-5,000', 0, 'en-US'), '-5000');
  assert.match(error('-5', 0, undefined, undefined, 'en-US'), /minimum/);
  assert.equal(error('0.3', 0.1, undefined, 0.1, 'en-US'), '');
});
