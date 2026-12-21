import { chromium } from 'playwright-core';
const B = 'http://localhost:8080', UI = 'http://localhost:4200';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
async function api(method, path, token, body) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {} return d;
}
const t = Date.now() % 100000;
const admin = (await api('POST', '/api/auth/login', null, { email: 'admin@school.test', password: 'admin123' })).token;
const drv = await api('POST', '/api/admin/users', admin, { name: 'Ravi Driver', email: `ravi${t}@demo.test`, password: 'secret1', role: 'DRIVER' });
const par = await api('POST', '/api/admin/users', admin, { name: 'Asha Parent', email: `asha${t}@demo.test`, password: 'secret1', role: 'PARENT' });
const bus = await api('POST', '/api/admin/buses', admin, { busNumber: `UI${t}`, driverId: drv.id, source: 'Central Depot', destination: 'Greenwood School' });
const route = await api('PUT', `/api/admin/buses/${bus.id}/route`, admin, { stops: [
  { name: 'Lake Road', lat: 12.9700, lng: 77.5900, arrivalTime: '07:30' }, { name: 'Market Square', lat: 12.9790, lng: 77.5900, arrivalTime: '07:40' }, { name: 'Greenwood School', lat: 12.9880, lng: 77.5900, arrivalTime: '07:50' }], routePolyline: null });
await api('POST', '/api/admin/assign-bus', admin, { parentId: par.id, busId: bus.id });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
const errors = [];
async function session(email, password, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 }, ...extra });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/google|maps|Failed to load resource|unload is not allowed/i.test(m.text())) errors.push(email + ': ' + m.text()); });
  page.on('pageerror', e => errors.push(email + ' pageerror: ' + e.message));
  await page.goto(UI + '/login');
  await page.fill('input[name=email]', email); await page.fill('input[name=password]', password);
  await page.click('button[type=submit]');
  return page;
}
const ap = await session('admin@school.test', 'admin123');
await ap.waitForURL('**/admin'); ok(true, 'admin redirected to /admin');
await ap.waitForSelector('text=Admin Command Center');
const pp = await session(`asha${t}@demo.test`, 'secret1');
await pp.waitForURL('**/parent'); ok(true, 'parent redirected to /parent');
await pp.waitForSelector(`text=Central Depot → Greenwood School`);
ok(await pp.locator(`span:text-is("UI${t}")`).count() > 0, 'parent header shows bus number + Source → Destination');
// parent picks target stop Market Square
const sel = pp.locator('li select').first();
await sel.selectOption({ label: '2. Market Square' });
await pp.waitForSelector('text=Alert at: Lake Road'); ok(true, 'parent set target stop via UI (alert at Lake Road)');
// guard: parent visiting /admin is bounced
const gp = await pp.context().newPage(); await gp.goto(UI + '/admin'); await gp.waitForURL('**/parent'); ok(true, 'role guard bounces parent from /admin'); await gp.close();
// admin posts bulletin via UI
await ap.click('button:text("Live updates")');
await ap.fill('textarea', `Bus UI${t} running 10 minutes late`);
await ap.locator('select').first().selectOption('DELAY');
await ap.click('button:text("Post now")');
await pp.waitForSelector(`text=Bus UI${t} running 10 minutes late`, { timeout: 5000 }); ok(true, 'bulletin appears live on parent dashboard');
// driver with geolocation near Lake Road
const dp = await session(`ravi${t}@demo.test`, 'secret1', { geolocation: { latitude: 12.9650, longitude: 77.5900 }, permissions: ['geolocation'] });
await dp.waitForURL('**/driver'); await dp.waitForSelector(`text=Running 10 minutes late`.toLowerCase(), { timeout: 3000 }).catch(() => {});
ok(await dp.locator(`text=Bus UI${t} running 10 minutes late`).count() > 0, 'driver sees bulletin');
await ap.click('button:text("Live map")');
await dp.click('button:text("Start Shift")');
await dp.waitForSelector('button:text("End Shift")'); ok(true, 'driver started shift');
await dp.context().setGeolocation({ latitude: 12.9698, longitude: 77.5900 });
await pp.waitForSelector(`text=Bus UI${t} reached Lake Road`, { timeout: 10000 }).then(() => ok(true, 'parent gets proximity alert toast from driver GPS'), () => ok(false, 'parent proximity alert'));
await ap.waitForSelector('text=1 of', { timeout: 5000 }).catch(() => {});
ok((await ap.locator('p:has-text("buses on the road")').innerText()).match(/^[1-9]/) !== null, 'admin God View counts bus live: ' + await ap.locator('p:has-text("buses on the road")').innerText());
ok(await pp.locator('text=● Live').count() > 0, 'parent header shows Live');
await ap.click('button:text("Users & assignments")'); await ap.waitForSelector('text=Asha Parent'); ok(true, 'admin users tab');
await ap.click('button:text("Buses")'); await ap.waitForSelector(`td:text-is("UI${t}")`); ok(true, 'admin buses tab');
await ap.click('button:text("Routes & stops")'); await ap.waitForSelector('option:text("Choose a bus")', { state: 'attached' });
await ap.locator('select').first().selectOption({ label: `Bus UI${t} (3 stops)` });
ok(await ap.locator('input[placeholder="Stop name"]').count() === 3, 'route editor loads stops');
for (const [n, p] of [['admin', ap], ['parent', pp], ['driver', dp]]) await p.screenshot({ path: `/tmp/shot-${n}.png` });
await dp.click('button:text("End Shift")'); await dp.waitForSelector('button:text("Start Shift")');
ok(errors.length === 0, 'no console errors: ' + JSON.stringify(errors.slice(0, 5)));
await browser.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
