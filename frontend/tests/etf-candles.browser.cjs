// Real public market reads only. Private account reads are replaced; every write is blocked.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || '/tmp/vnx-ui-tools/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.UI_TEST_URL || 'https://caotuonghung.id.vn';
const output=process.env.UI_TEST_OUTPUT || '/tmp/vnx-ui-tools/etf-candle-evidence';
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || '/home/caotuonghungfb/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',args:['--no-sandbox']});
 try {
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const errors=[],checks=[],observations={};let writes=0;
  await context.route('**/api/v1/**',route=>{
   const request=route.request(),path=new URL(request.url()).pathname;
   if(!['GET','HEAD','OPTIONS'].includes(request.method())){writes++;return route.abort();}
   if(path.startsWith('/api/v1/market/'))return route.continue();
   let data=[];
   if(path.endsWith('/auth/me'))data={id:900991,username:'ui_validation',email:'ui_validation@example.test',role:'USER',riskProfile:'BALANCED'};
   if(path.endsWith('/ledger/portfolio-valuation'))data={totalNetWorth:0,cashBalance:0,currentAllocations:{},holdings:[]};
   if(path.endsWith('/optimizer/rebalance-plan'))data={targetAllocations:{},actions:[],mlPredictions:[],horizonSessions:20};
   if(path.endsWith('/subscription'))data={plan:'FREE',role:'USER',canForecast:false,demoEnabled:false};
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data})});
  });
  for(const ticker of ['E1VFVN30','FUEVFVND','FUEVN100']){
   const response=await context.request.get(`${base}/api/v1/market/stock-history?ticker=${ticker}`);
   assert.equal(response.status(),200);
   const rows=(await response.json()).data;
   assert.ok(rows.length<=800);
   const candles=rows.filter(row=>row.open!=null);
   assert.ok(candles.length>400);
   assert.ok(candles.every(row=>row.source==='DNSE'&&row.open>1000&&row.close>1000&&row.high>=Math.max(row.open,row.close)&&row.low<=Math.min(row.open,row.close)&&row.volume>=0));
   for(let i=1;i<rows.length;i++)assert.ok(rows[i].date>rows[i-1].date);
   observations[ticker]={rows:rows.length,candles:candles.length,latest:rows.at(-1)};
  }
  checks.push('three supported ETFs expose chronological real OHLCV in VND, never synthesized from closing prices');
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/app/thi-truong');
  await page.getByRole('button',{name:'Xem E1VFVN30',exact:true}).click();
  const chart=page.getByLabel('Biểu đồ giá E1VFVN30',{exact:true});await chart.waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('[data-candle]').length>20);
  const details=page.getByLabel('Chi tiết cổ phiếu',{exact:true});
  assert.equal(await details.getByRole('button',{name:'Nến Nhật',exact:true}).isDisabled(),false);
  assert.equal(await chart.getAttribute('data-chart-mode'),'candles');
  assert.equal(await details.getByRole('button',{name:'Nến Nhật',exact:true}).getAttribute('aria-pressed'),'true');
  assert.ok(await chart.locator('[data-direction="up"]').count()>0);
  assert.ok(await chart.locator('[data-direction="down"]').count()>0);
  checks.push('E1VFVN30 opens directly in Japanese candlestick mode with rising and falling candles');
  await chart.locator('[data-candle]').nth(20).hover({force:true});
  await page.getByText('Mở cửa',{exact:true}).waitFor();
  await page.getByText('Cao nhất',{exact:true}).waitFor();
  await page.mouse.move(10,10);
  await details.getByRole('button',{name:'Đường giá',exact:true}).click();
  assert.equal(await chart.getAttribute('data-chart-mode'),'line');
  assert.equal(await chart.locator('[data-candle]').count(),0);
  await details.getByRole('button',{name:'Nến Nhật',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-candle]').length>20);
  checks.push('real OHLC tooltip and switching between candles and closing-price line work');
  await page.screenshot({path:output+'/desktop.png'});
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('main').getBoundingClientRect().left<25);
  await chart.scrollIntoViewIfNeeded();
  await page.screenshot({path:output+'/mobile.png'});
  assert.equal(await chart.getAttribute('data-chart-mode'),'candles');
  checks.push('candlesticks remain available on mobile without horizontal page overflow');
  assert.equal(writes,0);assert.deepEqual(errors,[]);
  const result={success:true,checks,observations,errors,writes};
  fs.writeFileSync(output+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
