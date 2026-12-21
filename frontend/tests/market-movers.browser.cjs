// Read-only production/preview verification. Supply a short-lived test session in memory.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/tmp/vnx-ui-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const base = process.env.UI_TEST_URL || 'http://127.0.0.1:18113';

(async () => {
  assert.ok(process.env.MARKET_TEST_ACCESS_TOKEN, 'A test session is required');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'vi-VN' });
    await context.addCookies([{ name: 'access_token', value: process.env.MARKET_TEST_ACCESS_TOKEN,
      url: base, httpOnly: true, sameSite: 'Lax' }]);
    await context.addInitScript(() => localStorage.setItem('vnxcapital_language', 'vi'));
    const get = async path => {
      const response = await context.request.get(base + '/api/v1/market/' + path);
      assert.equal(response.status(), 200);
      return (await response.json()).data;
    };
    const [vn100, vn30] = await Promise.all([get('universe?group=VN100'), get('universe?group=VN30')]);
    const page = await context.newPage();
    const errors = [], writes = [];
    page.on('pageerror', error => errors.push(error.message));
    // This check never writes account or financial data.
    await page.route('**/api/v1/**', route => {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) {
        writes.push(new URL(route.request().url()).pathname);
        return route.fulfill({ status: 405, contentType: 'application/json', body: '{"message":"Read-only browser verification"}' });
      }
      return route.continue();
    });
    await page.goto(base + '/app/thi-truong', { waitUntil: 'networkidle', timeout: 60000 });
    const basket = page.getByRole('combobox', { name: 'Rổ chỉ số', exact: true });
    await assert.doesNotReject(() => basket.waitFor());
    await page.waitForFunction(() => !document.querySelector('select[aria-label="Rổ chỉ số"]').disabled);
    const movers = page.getByRole('region', { name: 'Biến động đáng chú ý', exact: true });
    const tickers = () => movers.locator('button > span:first-child').allTextContents();
    await movers.locator('button').first().waitFor();
    const initial = await tickers();
    assert.ok(initial.length > 0 && initial.length <= 3);
    assert.ok(initial.every(ticker => vn100.some(member => member.ticker === ticker && member.latest_date)));
    assert.ok(initial.every(ticker => !['CAD', 'LO5', 'PXM'].includes(ticker)));
    await movers.getByRole('heading', { name: 'Đáng chú ý · VN100', exact: true }).waitFor();
    const history = await get('stock-history?ticker=' + initial[0]);
    assert.ok(history.length > 0, 'A highlighted ticker must have usable chart history');
    await page.screenshot({ path: '/tmp/ct250h-market-movers-desktop.png', fullPage: true });
    await movers.locator('button').first().click();
    await page.getByLabel('Biểu đồ giá ' + initial[0], { exact: true }).waitFor();
    console.log('VN100 highlights exclude CAD/LO5/PXM; highlighted ticker has a working chart PASS');

    await basket.selectOption('VN30');
    await movers.getByRole('heading', { name: 'Đáng chú ý · VN30', exact: true }).waitFor();
    assert.ok((await tickers()).every(ticker => vn30.some(member => member.ticker === ticker)));
    console.log('VN30 selection also scopes highlights PASS');

    await basket.selectOption('ALL');
    const search = page.getByRole('textbox', { name: 'Tìm mã hoặc doanh nghiệp', exact: true });
    await search.fill('PXM');
    await page.getByRole('button', { name: 'Xem PXM', exact: true }).waitFor();
    await movers.getByText('Chưa có mã đủ dữ liệu trong bộ lọc hiện tại.', { exact: true }).waitFor();
    assert.deepEqual(await tickers(), []);
    await page.getByRole('button', { name: 'Xem PXM', exact: true }).click();
    await basket.selectOption('VN100');
    await page.getByLabel('Biểu đồ giá VN-Index', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Xem PXM', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Xóa tìm kiếm', exact: true }).click();
    await movers.locator('button').first().waitFor();
    console.log('Outside symbols remain available by explicit search; VN100 removes the outside selection PASS');

    await page.getByRole('button', { name: 'Đã theo dõi (0)', exact: true }).click();
    assert.deepEqual(await tickers(), []);
    await movers.getByText('Chưa có mã đủ dữ liệu trong bộ lọc hiện tại.', { exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth + 1, {}, { timeout: 5000 }).catch(async error => {
      console.log('Overflowing elements:', await page.evaluate(() => [...document.querySelectorAll('main *')]
        .filter(element => element.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 15).map(element => ({ tag: element.tagName, class: element.className, width: element.getBoundingClientRect().width }))));
      await page.screenshot({ path: '/tmp/ct250h-market-movers-mobile-failure.png', fullPage: true });
      throw error;
    });
    await page.screenshot({ path: '/tmp/ct250h-market-movers-mobile.png', fullPage: true });
    console.log('Empty watchlist has no unrelated fallback; mobile has no page overflow PASS');

    // addInitScript sets VI before each navigation; switch language in the active UI instead.
    await page.getByRole('combobox', { name: 'Ngôn ngữ / Language', exact: true }).selectOption('en');
    const englishMovers = page.locator('.market-movers');
    await englishMovers.getByRole('heading', { name: 'Notable moves · VN100', exact: true }).waitFor();
    await englishMovers.getByText('No tickers have sufficient data within the current filters.', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    console.log('English labels; no browser errors or account writes PASS');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
