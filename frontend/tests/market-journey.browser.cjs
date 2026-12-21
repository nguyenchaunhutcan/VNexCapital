// All account writes are intercepted. Market fixtures are read-only API snapshots.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/tmp/vnx-ui-tools/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.UI_TEST_URL || 'http://127.0.0.1:18108';
const out = process.env.UI_TEST_OUTPUT || '/tmp/vnx-ui-tools/evidence';
fs.mkdirSync(out, {recursive:true});
const user = {id:900991,username:'ui_validation',email:'ui_validation@example.test',role:'USER',riskScore:60,riskProfile:'BALANCED'};
const weights = {STOCK:.35,GOLD:.35,SAVINGS:.2,CASH:.1};
const valuation = capital => ({totalNetWorth:capital,cashBalance:capital,stockValue:0,goldValue:0,savingsValue:0,currentAllocations:weights,holdings:[]});
const plan = {planToken:'test-only',driftDetected:false,maxDriftPercent:0,currentAllocations:weights,targetAllocations:weights,saaTargets:weights,taaEnabled:false,horizonSessions:20,mlPredictions:[],executiveSummary:'Kế hoạch kiểm thử giao diện',actions:[]};
(async () => {
 const fixtures = {};
 for (const [name,path] of Object.entries({quotes:'stock-prices',vnindex:'vnindex',vn30:'universe?group=VN30',vn100:'universe?group=VN100',etf:'stock-history?ticker=E1VFVN30'})) {
  const response = await fetch(base+'/api/v1/market/'+path); assert.equal(response.status,200);fixtures[name]=(await response.json()).data;
 }
 const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || '/home/caotuonghungfb/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',args:['--no-sandbox']});
 const checks = [], errors = [];
 const recordCheck = checks.push.bind(checks); checks.push = (...items) => { console.log(items.join('\n')); return recordCheck(...items); };
 const context = async (capital = 0, steps = 0) => {
  const c = await browser.newContext({viewport:{width:1440,height:900}});
  await c.addInitScript(() => localStorage.setItem('equifolio_onboarding_dismissed','true'));
  const state = {capital, steps, writes:[], failSurvey:false, failIndex:false, failOnboarding:false,actions:[]};
  await c.route('**/api/v1/**', async route => {
   const req = route.request(), url = new URL(req.url()), path = url.pathname, method = req.method();
   let data = [];
   const reply = (data,status=200) => route.fulfill({status,contentType:'application/json',body:JSON.stringify(status===200?{data}:{message:data})});
   if (!['GET','HEAD','OPTIONS'].includes(method)) state.writes.push(path);
   if (path.endsWith('/auth/me') || path.endsWith('/profile/me')) data=user;
   else if (path.endsWith('/auth/csrf')) data={token:'test-token',headerName:'X-XSRF-TOKEN'};
   else if (path.endsWith('/ledger/portfolio-valuation')) data=valuation(state.capital);
   else if (path.endsWith('/optimizer/rebalance-plan')) data={...plan,actions:state.actions};
   else if (path.endsWith('/ledger/history')) data={points:[],totalReturnPercent:0,alphaPercent:null,status:'READY',updating:false};
   else if (path.endsWith('/account/onboarding')) {
    if(state.failOnboarding) return reply('Chưa tải được tiến độ hướng dẫn.',503);
    data={steps:state.steps,completed:state.steps===15};
   }
   else if (path.match(/\/account\/onboarding\/[234]$/)) {
    const step=Number(path.split('/').pop()), required=(1<<(step-1))-1;
    if(state.steps<required) return reply('Vui lòng hoàn tất các bước trước',409);
    state.steps|=(1<<step)-1; data={steps:state.steps,completed:state.steps===15};
   }
   else if (path.endsWith('/ledger/equity-injection')) {state.capital=Number(req.postDataJSON().amount);data={};}
   else if (path.endsWith('/profile/risk-survey')) {
    if(state.failSurvey) return reply('Lỗi lưu khảo sát kiểm thử',503);
    state.steps|=1;data=user;
   }
   else if (path.endsWith('/profile/equity-preference')) data={mode:'ETF',etfWeight:1};
   else if (path.endsWith('/profile/allocation-preference')) data={mode:'SAA',horizonSessions:20};
   else if (path.endsWith('/market/vnindex')) data=fixtures.vnindex;
   else if (path.endsWith('/market/stock-prices') || path.endsWith('/market/prices')) data=fixtures.quotes;
   else if (path.endsWith('/market/universe')) data=url.searchParams.get('group')==='VN30'?fixtures.vn30:fixtures.vn100;
   else if (path.endsWith('/market/stock-history')) data=fixtures.etf;
   else if (path.endsWith('/market/index-history')) {
    if(state.failIndex) return reply('Chưa tải được dữ liệu chỉ số. Vui lòng thử lại.',503);
    data={ticker:url.searchParams.get('ticker'),source:'TEST_FIXTURE',latestDate:fixtures.vnindex.latestDate,currentPoints:1500,changePercent:1,history:fixtures.etf.map(b=>({...b,close:b.close/20,open:b.open/20,high:b.high/20,low:b.low/20})),stale:false};
   }
   else if (path.endsWith('/subscription')) data={plan:'FREE',role:'USER',canForecast:false,demoEnabled:false};
   else if (!['GET','HEAD','OPTIONS'].includes(method)) return reply('Unexpected test mutation '+path,400);
   return reply(data);
  });
  const page=await c.newPage();page.on('pageerror',error=>errors.push(error.message));
  return {c,page,state};
 };
 try {
  const {c,page:p,state}=await context();
  await p.goto(base+'/app/tong-quan');
  const guide=p.getByRole('region',{name:'Hướng dẫn bắt đầu',exact:true});
  await guide.getByRole('button',{name:'Khai báo tài sản',exact:true}).waitFor();
  await guide.getByRole('button',{name:'3 Chọn phân bổ',exact:true}).click();
  await p.waitForURL('**/app/so-giao-dich');
  await guide.getByText('Hoàn thành bước 1 trước để tiếp tục.',{exact:true}).waitFor();
  assert.equal(state.writes.length,0);checks.push('empty account cannot skip assets to allocation; guide navigates to ledger');
  await guide.getByRole('button',{name:'Khai báo tài sản',exact:true}).click();
  const dialog=p.getByRole('dialog');await dialog.waitFor();
  await dialog.getByLabel('Số tiền nạp vào ví',{exact:true}).fill('50000000');
  await dialog.getByRole('button',{name:'Ghi nhận tiền mặt',exact:true}).click();
  await guide.getByRole('button',{name:'Làm khảo sát',exact:true}).waitFor();
  assert.equal(state.capital,50000000);checks.push('declare-assets action opens actual form; saving capital advances to survey');
  await guide.getByRole('button',{name:'Làm khảo sát',exact:true}).click();
  await p.waitForURL('**/app/khao-sat');state.failSurvey=true;
  await p.getByRole('button',{name:'Lưu khảo sát và chọn phân bổ',exact:true}).click();
  await p.getByText('Lỗi lưu khảo sát kiểm thử',{exact:true}).waitFor();
  assert.equal(state.steps,0);assert.ok(p.url().includes('khao-sat'));
  state.failSurvey=false;await p.getByRole('button',{name:'Lưu khảo sát và chọn phân bổ',exact:true}).click();
  await p.waitForURL('**/app/phan-bo-danh-muc');
  await guide.getByRole('button',{name:'Tiếp tục với phân bổ đã lưu',exact:true}).click();
  await guide.getByRole('button',{name:'Hoàn tất hướng dẫn',exact:true}).waitFor();
  assert.equal(state.steps,3);
  await guide.getByRole('button',{name:'Hoàn tất hướng dẫn',exact:true}).click();
  await guide.waitFor({state:'hidden'});assert.equal(state.steps,15);
  assert.equal(state.writes.filter(path=>path.includes('/rebalance/')).length,0);
  checks.push('failed survey stays on the same step; successful survey, allocation and review finish without executing trades');
  await p.reload();await guide.waitFor({state:'hidden'});
  await p.goto(base+'/app/thi-truong');
  await p.getByLabel('Biểu đồ giá VN-Index',{exact:true}).waitFor();
  const forecast=p.getByRole('heading',{name:/^Dự báo VNINDEX/});await forecast.waitFor();
  const plot=await p.getByLabel('Biểu đồ giá VN-Index',{exact:true}).boundingBox();
  const forecastBox=await forecast.boundingBox();
  assert.ok(plot.y<400,JSON.stringify(plot));assert.ok(forecastBox.y<820,JSON.stringify(forecastBox));
  assert.ok((await p.getByLabel('Biến động đáng chú ý',{exact:true}).boundingBox()).height<=55);
  await p.screenshot({path:out+'/market-desktop.png'});
  for(const symbol of ['VN30','VN100']) {
   await p.getByRole('button',{name:'Theo dõi '+symbol,exact:true}).click();
   await p.getByRole('button',{name:'Xem chỉ số '+symbol,exact:true}).click();
   await p.getByLabel('Biểu đồ giá '+symbol,{exact:true}).waitFor();
   assert.equal(await p.getByRole('button',{name:'Mua '+symbol,exact:true}).count(),0);
  }
  await p.getByRole('button',{name:'Theo dõi E1VFVN30',exact:true}).click();
  await p.getByRole('button',{name:'Xem E1VFVN30',exact:true}).click();
  await p.getByLabel('Biểu đồ giá E1VFVN30',{exact:true}).waitFor();
  await p.getByRole('heading',{name:'Dự báo từng mã',exact:true}).waitFor();
  const etfForecast=await p.getByRole('heading',{name:'Dự báo từng mã',exact:true}).boundingBox();
  assert.ok(etfForecast.y<900,JSON.stringify(etfForecast));
  await p.getByRole('button',{name:'Đã theo dõi (3)',exact:true}).click();
  for(const symbol of ['VN30','VN100','E1VFVN30']) assert.ok(await p.getByRole('button',{name:symbol==='E1VFVN30'?'Xem '+symbol:'Xem chỉ số '+symbol,exact:true}).count());
  await p.reload();await p.getByRole('button',{name:'Đã theo dõi (3)',exact:true}).waitFor();
  checks.push('compact desktop chart and forecast are in the first viewport; indices and ETF are selectable, pinnable, persistent and present despite VN100 filtering');
  state.failIndex=true;await p.reload();await p.getByRole('button',{name:'Xem chỉ số VN30',exact:true}).click();
  await p.getByRole('alert').filter({hasText:'Chưa tải được dữ liệu chỉ số.'}).waitFor();
  state.failIndex=false;await p.getByRole('button',{name:'Thử lại',exact:true}).click();await p.getByLabel('Biểu đồ giá VN30',{exact:true}).waitFor();
  checks.push('index provider failure shows a working retry');
  await p.getByRole('button',{name:'Xem chỉ số VNINDEX',exact:true}).click();
  await p.setViewportSize({width:390,height:844});
  await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
  await p.screenshot({path:out+'/market-mobile.png'});
  await p.getByText('Chọn mã theo dõi',{exact:false}).click();
  await p.getByRole('button',{name:'Xem E1VFVN30',exact:true}).click();
  await p.getByLabel('Biểu đồ giá E1VFVN30',{exact:true}).waitFor();
  await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
  await p.screenshot({path:out+'/etf-mobile.png'});
  checks.push('390px layout keeps instrument picker collapsible and selection opens chart without horizontal overflow');
  await c.close();
  const legacy=await context(0,15);await legacy.page.goto(base+'/app/phan-bo-danh-muc');
  await legacy.page.getByText('Khai báo tài sản trước khi phân bổ',{exact:true}).waitFor();
  await legacy.page.getByRole('region',{name:'Hướng dẫn bắt đầu',exact:true}).getByRole('button',{name:'Khai báo tài sản',exact:true}).click();
  await legacy.page.getByRole('dialog').waitFor();
  assert.equal(legacy.state.writes.length,0);await legacy.page.getByRole('dialog').getByRole('button',{name:'Đóng',exact:true}).click();
  await legacy.page.setViewportSize({width:390,height:844});await legacy.page.waitForFunction(()=>document.querySelector('main').getBoundingClientRect().left<25&&document.documentElement.scrollWidth<=innerWidth);await legacy.page.screenshot({path:out+'/journey-mobile.png'});
  checks.push('old completed guide on an empty account still offers the funded-portfolio recovery path');
  await legacy.c.close();
  const pending=await context(50000000,0);pending.state.failOnboarding=true;
  await pending.page.goto(base+'/app/tong-quan');
  await pending.page.getByRole('alert').filter({hasText:'Chưa tải được tiến độ hướng dẫn.'}).waitFor();
  pending.state.failOnboarding=false;await pending.page.getByRole('region',{name:'Hướng dẫn bắt đầu',exact:true}).getByRole('button',{name:'Thử lại',exact:true}).click();
  await pending.page.getByRole('region',{name:'Hướng dẫn bắt đầu',exact:true}).getByRole('button',{name:'2 Khảo sát rủi ro',exact:true}).waitFor({state:'visible'});
  await pending.c.close();
  const funded=await context(50000000,15);
  funded.state.actions=[{actionType:'BUY',ticker:'E1VFVN30',assetName:'ETF VN30',assetClass:'STOCK',exactQuantity:100,roundedQuantity:100,estimatedPrice:33000,estimatedTotalMoney:3300000,note:'Test fixture'}];
  await funded.page.goto(base+'/app/phan-bo-danh-muc');
  await funded.page.getByRole('button',{name:'Xem kế hoạch',exact:true}).click();
  await funded.page.getByRole('dialog').waitFor();
  assert.equal(funded.state.writes.filter(path=>path.includes('/rebalance/')).length,0);
  checks.push('funded accounts can still open the trade confirmation; guide does not execute trades');
  await funded.c.close();
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/result.json',JSON.stringify({success:true,checks,errors,mutations:'all intercepted; no real account changes'},null,2));
  console.log(JSON.stringify({success:true,checks},null,2));
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
