import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
function load(path, require = () => { throw Error('Unexpected import'); }) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(path), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText, { exports, require, localStorage: { getItem: () => 'true' } });
  return exports;
}
const { activeAllocationTarget } = load('../src/utils/allocationTargets.ts');
const saa = { STOCK: .15, GOLD: .25, SAVINGS: .45, CASH: .15 };
const taa = { STOCK: .05, GOLD: .25, SAVINGS: .525, CASH: .175 };
const plan = (enabled = true) => ({ taaEnabled: enabled, targetAllocations: enabled ? taa : saa, saaTargets: saa, taaTargets: taa, actions: [], driftDetected: false });

test('active target follows selected mode and preserves zero and fractional percentages', () => {
  assert.deepEqual(['STOCK', 'GOLD', 'SAVINGS', 'CASH'].map(asset => activeAllocationTarget(plan(), asset)), [5, 25, 52.5, 17.5]);
  assert.equal(activeAllocationTarget(plan(false), 'STOCK'), 15);
  assert.equal(activeAllocationTarget({ ...plan(), targetAllocations: { STOCK: 0 } }, 'STOCK'), 0);
  assert.equal(activeAllocationTarget({ ...plan(), targetAllocations: {} }, 'STOCK'), 5);
  assert.equal(activeAllocationTarget({ ...plan(false), targetAllocations: {} }, 'STOCK'), 15);
});
test('missing or invalid targets do not invent a weight or use a different mode', () => {
  assert.equal(activeAllocationTarget(null, 'STOCK'), null);
  assert.equal(activeAllocationTarget({ taaEnabled: true, saaTargets: saa }, 'STOCK'), null);
  for (const value of [NaN, Infinity, -1, 2, '0.05']) assert.equal(activeAllocationTarget({ ...plan(), targetAllocations: { STOCK: value } }, 'STOCK'), null);
});

function render(activePlan, language = 'vi') {
  const catalog = JSON.parse(read(`../src/i18n/locales/${language}.json`));
  const translate = (value, args = {}) => typeof value === 'string'
    ? (catalog[value.trim().replace(/\s+/g, ' ')] ?? value).replace(/{{(\w+)}}/g, (_, key) => String(args[key] ?? '')) : value;
  const jsx = (type, props) => ({ type, props });
  const ui = load('../src/components/tabs/OverviewTab.tsx', name => {
    if (name === 'react') return { useState: value => [typeof value === 'function' ? value() : value, () => {}], useEffect() {} };
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '../../i18n') return { translate, useI18n() {}, getLocale: () => language === 'en' ? 'en-US' : 'vi-VN' };
    if (name.endsWith('/allocationTargets')) return { activeAllocationTarget };
    if (name.endsWith('/ThemeContext')) return { useTheme: () => ({ isDark: false }) };
    if (name.endsWith('/formatters')) return { formatVND: amount => `${amount} VND` };
    if (name.endsWith('/portfolioHistoryRange')) return { portfolioHistoryRange: () => [0, Date.now()], historyDateLabel: value => value };
    if (name === 'lucide-react' || name === 'recharts' || /\/(TradingDrawer|CustomTargetsModal|PerformanceDetails|RegimeIndicator|api)$/.test(name)) return new Proxy({}, { get: (_, key) => key });
    throw Error(`Unexpected import ${name}`);
  });
  return ui.OverviewTab({ valuation: { totalNetWorth: 100000000, stockValue: 4500000, goldValue: 19000000, savingsValue: 52000000, cashBalance: 24500000, holdings: [], currentAllocations: { STOCK: .045, GOLD: .19, SAVINGS: .52, CASH: .245 } }, plan: activePlan, profile: null, confirmedExecution: false, onConfirmRebalance() {} });
}
const text = node => Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.props?.children) : node == null || typeof node === 'boolean' ? '' : String(node);
function nodes(root, predicate) { const out = []; function visit(node) { if (Array.isArray(node)) return node.forEach(visit); if (node && typeof node === 'object') { if (predicate(node)) out.push(node); visit(node.props?.children); } } visit(root); return out; }
const field = (root, key) => nodes(root, node => node.props?.['data-ui'] === key)[0];

test('overview uses active stock target and marker, with the baseline only as reference', () => {
  const tree = render(plan());
  const stock = nodes(tree, node => node.props?.['data-asset-class'] === 'STOCK')[0];
  assert.equal(text(field(stock, 'allocation-target')), '5%');
  assert.equal(field(stock, 'allocation-target-marker').props.style.left, '5%');
  assert.equal(text(field(stock, 'allocation-baseline')), 'Phân bổ dài hạn: 15%');
  const savings = nodes(tree, node => node.props?.['data-asset-class'] === 'SAVINGS')[0];
  assert.equal(text(field(savings, 'allocation-target')), '52,5%');
});
test('long-term mode, English and missing plans have consistent target displays', () => {
  const stock = nodes(render(plan(false), 'en'), node => node.props?.['data-asset-class'] === 'STOCK')[0];
  assert.equal(text(field(stock, 'allocation-target')), '15%');
  assert.equal(field(stock, 'allocation-target-marker').props.style.left, '15%');
  assert.equal(field(stock, 'allocation-baseline'), undefined);
  assert.ok(text(render(plan(), 'en')).includes('Current target'));
  const missing = render(null);
  assert.equal(nodes(missing, node => node.props?.['data-ui'] === 'allocation-target-marker').length, 0);
  assert.ok(nodes(missing, node => node.props?.['data-ui'] === 'allocation-target').every(node => text(node) === '—'));
});
