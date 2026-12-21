import { Client } from '@stomp/stompjs';
import WebSocket from 'ws';
Object.assign(globalThis, { WebSocket });
const B = 'http://localhost:8080';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
async function api(method, path, token, body) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch {}
  return { status: r.status, data };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
function stomp(token) {
  return new Promise((res, rej) => {
    const c = new Client({ brokerURL: 'ws://localhost:8080/ws/websocket', connectHeaders: token ? { Authorization: 'Bearer ' + token } : {}, reconnectDelay: 0 });
    c.onConnect = () => res(c); c.onStompError = f => rej(new Error(f.headers.message)); c.onWebSocketClose = () => rej(new Error('closed'));
    c.activate();
  });
}
const t = Date.now();
const admin = (await api('POST', '/api/auth/login', null, { email: 'admin@school.test', password: 'admin123' })).data.token;
ok(!!admin, 'admin login');
ok((await api('POST', '/api/auth/register', null, { name: 'x', email: `x${t}@t.t`, password: 'secret1', role: 'ADMIN' })).status === 403, 'cannot self-register as ADMIN');
const drv = await api('POST', '/api/auth/register', null, { name: 'Driver D', email: `d${t}@t.t`, password: 'secret1', role: 'DRIVER' });
ok(drv.status === 201, 'register driver');
const par = await api('POST', '/api/auth/register', null, { name: 'Parent P', email: `p${t}@t.t`, password: 'secret1', role: 'PARENT' });
const par2 = await api('POST', '/api/auth/register', null, { name: 'Parent Q', email: `q${t}@t.t`, password: 'secret1', role: 'PARENT' });
ok((await api('POST', '/api/auth/register', null, { name: 'dup', email: `P${t}@t.t`, password: 'secret1', role: 'PARENT' })).status === 409, 'duplicate email (case-insensitive) rejected');
ok((await api('POST', '/api/auth/register', null, { name: '', email: 'bad', password: '1', role: 'PARENT' })).status === 400, 'validation 400');
ok((await api('GET', '/api/admin/users', par.data.token)).status === 403, 'parent blocked from admin API');
ok((await api('GET', '/api/admin/users')).status === 401, 'anonymous gets 401');
const users = await api('GET', '/api/admin/users', admin);
ok(users.status === 200 && Array.isArray(users.data.DRIVER) && users.data.PARENT.length >= 2, 'users grouped by role');
const bus = await api('POST', '/api/admin/buses', admin, { busNumber: `B${t % 100000}`, driverId: drv.data.user.id, source: 'Depot', destination: 'School' });
ok(bus.status === 201, 'create bus');
const busId = bus.data.id;
ok(bus.data.isActive === false, 'bus JSON has isActive');
// route: 3 stops ~1km apart
const stops = [{ name: 'Stop A', lat: 12.9700, lng: 77.5900, arrivalTime: '07:30' }, { name: 'Stop B', lat: 12.9790, lng: 77.5900, arrivalTime: '07:40' }, { name: 'Stop C', lat: 12.9880, lng: 77.5900 }];
const route = await api('PUT', `/api/admin/buses/${busId}/route`, admin, { stops, routePolyline: 'abc~def' });
ok(route.status === 200 && route.data.stops.length === 3 && route.data.stops.every(s => s.id), 'save route with stop ids');
const [sA, sB, sC] = route.data.stops;
const re = await api('PUT', `/api/admin/buses/${busId}/route`, admin, { stops: route.data.stops, routePolyline: 'abc~def' });
ok(re.data.stops[1].id === sB.id, 'stop ids stable on re-save');
ok((await api('POST', '/api/admin/assign-bus', admin, { parentId: par.data.user.id, busId })).status === 200, 'assign parent to bus');
const pTok = par.data.token, qTok = par2.data.token, dTok = drv.data.token;
ok((await api('GET', `/api/buses/${busId}`, qTok)).status === 404, 'unrelated parent cannot read bus');
const sub = await api('POST', '/api/parent/subscriptions', pTok, { busId, targetStopId: sB.id });
ok(sub.status === 200 && sub.data.alertStopName === 'Stop A', 'parent subscribes with target Stop B (alert at Stop A)');
const sub2 = await api('POST', '/api/parent/subscriptions', qTok, { busId, targetStopId: sC.id });
ok(sub2.status === 200, 'parent Q subscribes (target Stop C)');
ok((await api('GET', '/api/parent/buses', qTok)).data.some(b => b.id === busId), 'subscribed bus visible to Q');

// STOMP
try { await stomp(null); ok(false, 'anonymous STOMP rejected'); } catch { ok(true, 'anonymous STOMP rejected'); }
const ps = await stomp(pTok), qs = await stomp(qTok), as = await stomp(admin), ds = await stomp(dTok);
const got = { p: [], q: [], admin: [], pAlerts: [], qAlerts: [], updates: [], errors: [], denied: [] };
ps.subscribe(`/topic/bus/${busId}`, m => got.p.push(JSON.parse(m.body)));
ps.subscribe(`/topic/user/${par.data.user.id}/alerts`, m => got.pAlerts.push(JSON.parse(m.body)));
ps.subscribe(`/topic/updates`, m => got.updates.push(JSON.parse(m.body)));
qs.subscribe(`/topic/user/${par2.data.user.id}/alerts`, m => got.qAlerts.push(JSON.parse(m.body)));
as.subscribe('/topic/admin/all-buses', m => got.admin.push(JSON.parse(m.body)));
ds.subscribe('/user/queue/errors', m => got.errors.push(JSON.parse(m.body)));
// Q tries to spy on P's alerts and admin topic: should get ERROR frame / disconnect
const spy = await stomp(qTok); let spyErr = false; spy.onStompError = () => { spyErr = true; };
spy.subscribe(`/topic/user/${par.data.user.id}/alerts`, () => got.denied.push(1));
await sleep(500); ok(spyErr, "parent can't subscribe to another parent's alerts");
const spy2 = await stomp(pTok); let spy2Err = false; spy2.onStompError = () => { spy2Err = true; };
spy2.subscribe('/topic/admin/all-buses', () => {}); await sleep(500); ok(spy2Err, "parent can't subscribe to admin topic");
const spy3 = await stomp(pTok); let spy3Err = false; spy3.onStompError = () => { spy3Err = true; };
spy3.publish({ destination: `/topic/bus/${busId}`, body: '{"lat":0,"lng":0}' }); await sleep(500); ok(spy3Err, "client can't publish straight to a topic");
await sleep(300);
// GPS before shift → error
ds.publish({ destination: '/app/bus.updateLocation', body: JSON.stringify({ lat: 12.96, lng: 77.59 }) });
await sleep(500); ok(got.errors.length === 1, 'GPS before shift start returns error to driver: ' + JSON.stringify(got.errors[0]));
ok((await api('POST', '/api/driver/shift/start', dTok, { lat: 12.96, lng: 77.59 })).data.isActive === true, 'start shift');
const send = async (lat, lng) => { ds.publish({ destination: '/app/bus.updateLocation', body: JSON.stringify({ busId, lat, lng }) }); await sleep(300); };
await send(12.9650, 77.5900); // far from everything
await send(12.9695, 77.5900); // ~55m from Stop A -> alert P
await send(12.9701, 77.5900); // still near A -> dedup
await send(12.9789, 77.5900); // near Stop B -> alert Q
await sleep(500);
ok(got.p.length >= 4, `parent received live locations (${got.p.length})`);
ok(got.admin.length >= 4, `admin god view received locations (${got.admin.length})`);
ok(got.pAlerts.length === 1 && got.pAlerts[0].message === `Bus B${t % 100000} reached Stop A`, 'P alerted once: ' + JSON.stringify(got.pAlerts.map(a => a.message)));
ok(got.qAlerts.length === 1 && got.qAlerts[0].message.endsWith('reached Stop B'), 'Q alerted once at Stop B: ' + JSON.stringify(got.qAlerts.map(a => a.message)));
// new trip resets dedup
await api('POST', '/api/driver/shift/end', dTok); await api('POST', '/api/driver/shift/start', dTok);
await send(12.9700, 77.5900); await sleep(300);
ok(got.pAlerts.length === 2, 'new trip fires alert again');
// bulletin
const up = await api('POST', '/api/admin/updates', admin, { title: 'Delay', message: 'Bus running 10 min late', type: 'DELAY', busId });
ok(up.status === 201, 'post bulletin');
await api('PUT', `/api/admin/updates/${up.data.id}`, admin, { title: 'Delay', message: 'Now 15 min late', type: 'DELAY', busId });
await api('DELETE', `/api/admin/updates/${up.data.id}`, admin);
await sleep(500);
ok(got.updates.map(u => u.action).join() === 'CREATED,UPDATED,DELETED', 'bulletin events broadcast: ' + got.updates.map(u => u.action).join());
ok((await api('GET', '/api/updates', dTok)).status === 200, 'driver can read bulletin');
ok((await api('POST', '/api/admin/updates', dTok, { message: 'x' })).status === 403, 'driver cannot post bulletin');
// remove stop B -> P's target cleared
await api('PUT', `/api/admin/buses/${busId}/route`, admin, { stops: [sA, sC], routePolyline: 'x' });
const pSubs = await api('GET', '/api/parent/subscriptions', pTok);
ok(pSubs.data[0].targetStopId === null, 'removing a stop clears target on subscriptions');
for (const c of [ps, qs, as, ds]) await c.deactivate();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
