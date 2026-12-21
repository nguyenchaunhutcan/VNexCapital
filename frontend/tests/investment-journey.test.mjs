import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../src/utils/investmentJourney.ts', import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText, {exports});
const {hasPortfolioCapital, investmentJourneyState: state} = exports;
test('empty, missing and invalid valuations always lead to declaring capital, even after an old completed guide', () => {
  for (const valuation of [null,undefined,{totalNetWorth:0},{totalNetWorth:-1},{totalNetWorth:NaN}]) {
    assert.equal(hasPortfolioCapital(valuation), false);
    assert.equal(state(valuation,15).nextStep,1);
    assert.equal(state(valuation,15).completed,false);
  }
});
test('a funded account progresses through survey, allocation and review without requiring a trade', () => {
  const valuation = {totalNetWorth:50000000,holdings:[]};
  assert.equal(state(valuation,0).nextStep,2);
  assert.equal(state(valuation,1).nextStep,3);
  assert.equal(state(valuation,3).nextStep,4);
  assert.equal(state(valuation,7).nextStep,4);
  assert.equal(state(valuation,15).completed,true);
  assert.equal(state(valuation,15).completedCount,4);
});
test('later server bits cannot bypass missing prerequisites', () => {
  assert.equal(state({totalNetWorth:10},14).nextStep,2);
  assert.equal(state({totalNetWorth:10},13).nextStep,3);
});
