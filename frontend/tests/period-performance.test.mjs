import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../src/utils/periodPerformance.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports });
const { periodPerformance } = exports;
const point = (date, navReturn) => ({ date, navReturn });
test('selected period is rebased; annual return compounds over its actual dates', () => {
  const result = periodPerformance([point('2026-01-01', 20), point('2027-07-01', 32)]);
  assert.ok(Math.abs(result.totalReturn - .1) < 1e-12);
  assert.ok(Math.abs(result.annualReturn - (1.1 ** (365.25 / 546) - 1)) < 1e-12);
  assert.ok(result.annualReturn < result.totalReturn);
  assert.equal(result.maxDrawdown, 0);
});
test('drawdown measures the flow-adjusted curve, including intermediate peaks', () => {
  const result = periodPerformance([point('2026-01-01', 0), point('2026-02-01', 20), point('2026-03-01', 8), point('2026-04-01', 15)]);
  assert.ok(Math.abs(result.maxDrawdown - .1) < 1e-12);
  assert.ok(Math.abs(result.totalReturn - .15) < 1e-12);
});
test('insufficient or invalid series are unavailable; total loss remains valid', () => {
  for (const series of [[], [point('2026-01-01', 0)], [point('bad', 0), point('2026-02-01', 1)], [point('2026-02-01', 0), point('2026-01-01', 1)], [point('2026-01-01', 0), point('2026-02-01', NaN)]]) assert.equal(periodPerformance(series), null);
  const loss = periodPerformance([point('2026-01-01', 0), point('2026-02-01', -100)]);
  assert.equal(loss.totalReturn, -1);
  assert.equal(loss.annualReturn, null);
  assert.equal(loss.maxDrawdown, 1);
});

test('new portfolio loss is not extrapolated into a misleading annual loss', () => {
  const recent = periodPerformance([point('2026-10-25', 0), point('2026-10-28', -.1)]);
  assert.ok(Math.abs(recent.totalReturn + .001) < 1e-12);
  assert.equal(recent.annualReturn, null);
  assert.equal(periodPerformance([point('2026-01-01', 0), point('2026-12-31', 10)]).annualReturn, null);
  assert.ok(periodPerformance([point('2026-01-01', 0), point('2027-01-01', 10)]).annualReturn > 0);
});

const yearRange = (start, end) => [Date.parse(start), Date.parse(end)];
test('1Y accepts trading-calendar boundary gaps but short windows stay unavailable', () => {
  const range = yearRange('2025-11-02', '2026-11-02');
  const series = [point('2025-11-03', 0), point('2026-11-02', 22.56)];
  assert.equal(periodPerformance(series).annualReturn, null);
  assert.ok(Math.abs(periodPerformance(series, range).annualReturn - (1.2256 ** (365.25 / 364) - 1)) < 1e-12);
  for (const start of ['2026-01-01', '2026-10-25', '2025-11-10']) {
    assert.equal(periodPerformance([point(start, 0), point('2026-11-02', 2)], range).annualReturn, null);
  }
  assert.equal(periodPerformance(series, yearRange('2026-01-01', '2026-11-02')).annualReturn, null);
});
test('calendar-year boundary handling includes leap years and checks the last observation', () => {
  const range = yearRange('2023-03-01', '2024-03-01');
  assert.ok(periodPerformance([point('2023-03-03', 0), point('2024-02-29', 10)], range).annualReturn > 0);
  assert.equal(periodPerformance([point('2023-03-03', 0), point('2024-02-20', 10)], range).annualReturn, null);
});
