import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../src/utils/stockResearch.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports});
const {parseWatchlist,watchlistKey,searchStock,selectMarketMovers}=exports;
test('watchlist rejects malformed storage, duplicates, arbitrary objects and oversize lists',()=>{
 for(const raw of [null,'broken','{}','null'])assert.equal(parseWatchlist(raw).length,0);
 assert.equal(JSON.stringify(parseWatchlist('["FPT","FPT",{"ticker":"HPG"},"<script>","hpg","VCB"]')),JSON.stringify(['FPT','VCB']));
 assert.equal(parseWatchlist(JSON.stringify(Array.from({length:75},(_,i)=>`A${i}`))).length,50);
});
test('guest and account preferences are isolated and Vietnamese search works without accents',()=>{
 assert.notEqual(watchlistKey(),watchlistKey(1));assert.notEqual(watchlistKey(1),watchlistKey(2));
 assert.ok(searchStock('Ngân hàng Đầu tư').includes(searchStock('dau tu')));
 assert.equal(searchStock(' FPT '),'fpt');
});

const quote = (ticker, changeRatio, tradeDate='2026-11-13') => ({ticker, changeRatio, tradeDate, price:20000});
const member = (ticker, latest_date='2026-11-12') => ({ticker, latest_date});
const symbols = rows => Array.from(rows, row => row.ticker);

test('notable movers exclude whole-exchange penny spikes and members without chart history',()=>{
 const quotes=[quote('CAD',33.33),quote('LO5',33.33),quote('PXM',33.33),quote('FPT',-3),quote('HPG',2),quote('VCB',1),quote('NEW',7)];
 const members=[member('FPT'),member('HPG'),member('VCB'),member('NEW',null)];
 assert.deepEqual(symbols(selectMarketMovers(quotes,members,new Set(quotes.map(q=>q.ticker)))),['FPT','HPG','VCB']);
});

test('notable movers respect the visible basket, search and watchlist, without a whole-market fallback',()=>{
 const quotes=[quote('FPT',3),quote('HPG',2),quote('PXM',33.33)];
 const members=[member('FPT'),member('HPG')];
 assert.deepEqual(symbols(selectMarketMovers(quotes,members,new Set(['HPG']))),['HPG']);
 assert.deepEqual(symbols(selectMarketMovers(quotes,[member('HPG')],new Set(['FPT','HPG']))),['HPG']);
 assert.deepEqual(symbols(selectMarketMovers(quotes,[],new Set(['PXM']))),[]);
 assert.deepEqual(symbols(selectMarketMovers(quotes,members,new Set())),[]);
});

test('notable movers reject stale sessions, invalid quotes and flat prices',()=>{
 const quotes=[quote('OLD',12,'2026-11-12'),quote('BAD',NaN),quote('INF',Infinity),quote('FLAT',0),{...quote('ZERO',9),price:0},quote('FPT',-1)];
 const members=quotes.map(q=>member(q.ticker));
 assert.deepEqual(symbols(selectMarketMovers(quotes,members,new Set(quotes.map(q=>q.ticker)))),['FPT']);
});

test('notable mover ordering is deterministic, limited to three, and leaves source quotes unchanged',()=>{
 const quotes=[quote('HPG',-2),quote('FPT',2),quote('VCB',1),quote('ACB',.5)];
 const order=symbols(quotes);
 assert.deepEqual(symbols(selectMarketMovers(quotes,quotes.map(q=>member(q.ticker)),new Set(order))),['FPT','HPG','VCB']);
 assert.deepEqual(symbols(quotes),order);
});
