// Public, read-only APIs. Synthetic refresh responses stay inside this browser context.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/tmp/vnx-ui-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.UI_TEST_URL || 'http://127.0.0.1';

(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
 try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, locale: 'vi-VN' });
  const get = async path => {
   const response = await context.request.get(base + '/api/v1' + path);
   assert.equal(response.status(), 200);
   return (await response.json()).data;
  };
  const goldens = JSON.parse(fs.readFileSync(process.env.INTRADAY_GOLDEN_FILE, 'utf8'));
  const histories = {};
  for (const golden of goldens) {
   const rows = await get('/market/stock-history?ticker=' + golden.ticker);
   assert.ok(rows.length > 0 && rows.length <= 800);
   for (let i = 1; i < rows.length; i++) assert.ok(rows[i].date > rows[i - 1].date);
   const last = rows.at(-1);
   for (const field of ['date', 'open', 'high', 'low', 'close', 'volume', 'source', 'isFinal']) {
    assert.equal(last[field], golden[field], golden.ticker + ' ' + field);
   }
   assert.ok(last.high >= Math.max(last.open, last.close) && last.low <= Math.min(last.open, last.close));
   histories[golden.ticker] = rows;
  }
  assert.equal((await get('/market/prices')).find(row => row.ticker === 'VND').price, 1);
  console.log('SJS/FPT/VND/ETF current OHLCV matches stored exchange observations; history unique and bounded; cash VND preserved PASS');

  // History endpoints above are public; the application shell requires a signed-in session.
  assert.ok(process.env.MARKET_TEST_ACCESS_TOKEN, 'A test session is required for the application shell');
  await context.addCookies([{ name: 'access_token', value: process.env.MARKET_TEST_ACCESS_TOKEN,
    url: base, httpOnly: true, sameSite: 'Lax' }]);

  const quotes = await get('/market/stock-prices');
  const page = await context.newPage();
  const errors = [], writes = [];
  let revision = 0, historyRequests = 0;
  const original = histories.SJS.at(-1), nextPrice = original.close + 100;
  await page.clock.install();
  await page.route('**/api/v1/**', route => {
   const request = route.request(), url = new URL(request.url());
   if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !url.pathname.endsWith('/auth/refresh')) {
    writes.push(url.pathname);
    return route.fulfill({ status: 405, contentType: 'application/json', body: '{}' });
   }
   if (url.pathname.endsWith('/market/stock-prices')) {
    const data = quotes.map(quote => quote.ticker === 'SJS' && revision ? { ...quote, price: nextPrice, updatedAt: new Date().toISOString() } : quote);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
   }
   if (url.pathname.endsWith('/market/stock-history') && url.searchParams.get('ticker') === 'SJS') {
    historyRequests++;
    const data = histories.SJS.map((bar, index) => index === histories.SJS.length - 1 && revision
     ? { ...bar, close: nextPrice, high: Math.max(bar.high, nextPrice), low: Math.min(bar.low, nextPrice), volume: bar.volume + 100 } : bar);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
   }
   return route.continue();
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 500 && response.url().includes('/api/')) errors.push('HTTP ' + response.status()); });
  await page.goto(base + '/app/thi-truong', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByLabel('Rổ chỉ số', { exact: true }).waitFor();
  await page.waitForFunction(() => !document.querySelector('select[aria-label="Rổ chỉ số"]').disabled);
  await page.getByLabel('Tìm mã hoặc doanh nghiệp', { exact: true }).fill('SJS');
  await page.getByRole('button', { name: 'Xem SJS', exact: true }).click();
  const chart = page.getByLabel('Biểu đồ giá SJS', { exact: true });
  const currentCandle = chart.locator('[data-candle="' + original.date + '"]');
  await currentCandle.waitFor();
  await page.getByText('Nến phiên đang giao dịch · Giá và khối lượng cập nhật theo lần lấy dữ liệu gần nhất.', { exact: true }).waitFor();
  assert.equal(await page.getByText(/phiên trong vùng xem chưa đủ OHLC/).count(), 0);
  await currentCandle.hover();
  await page.getByText('Giá hiện tại', { exact: true }).waitFor();
  await page.getByText('Nến đang cập nhật; phiên chưa chốt.', { exact: true }).waitFor();
  console.log('SJS page renders today\'s candle, unfinished-session label and current-price tooltip PASS');
  await page.mouse.move(0, 0);
  await page.screenshot({ path: '/tmp/ct250h-intraday-candles-desktop.png', fullPage: true });

  await page.getByRole('button', { name: '1M', exact: true }).click();
  const before = historyRequests;
  revision = 1;
  await page.clock.fastForward(61000);
  await page.waitForFunction(() => document.querySelector('[aria-label="Biểu đồ giá SJS"]'));
  for (let attempt = 0; historyRequests === before && attempt < 30; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(historyRequests > before, 'Quote refresh must reload the candle history');
  assert.equal(await page.getByRole('button', { name: '1M', exact: true }).getAttribute('aria-pressed'), 'true');
  await currentCandle.hover();
  const expectedPrice = new Intl.NumberFormat('vi-VN').format(nextPrice);
  await page.waitForFunction(value => [...document.querySelectorAll('.recharts-tooltip-wrapper dd')].some(element => element.textContent.includes(value)), expectedPrice);
  console.log('Automatic quote refresh updates the candle while preserving selected chart range PASS');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.fastForward(1000);
  await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await page.screenshot({ path: '/tmp/ct250h-intraday-candles-mobile.png', fullPage: true });
  await page.getByRole('combobox', { name: 'Ngôn ngữ / Language', exact: true }).selectOption('en');
  await page.getByText('Current session candle · Price and volume reflect the latest data refresh.', { exact: true }).waitFor();
  assert.deepEqual(errors, []);assert.deepEqual(writes, []);
  console.log('Mobile, English, no browser/server errors or account writes PASS');
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
