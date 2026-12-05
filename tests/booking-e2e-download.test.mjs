import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {runBookingScenarios,SCENARIOS} from '../website/testing/booking-scenarios.mjs';
test('a finished console run automatically downloads one sanitized report without exposing its session token',async()=>{
 const html=(await readFile(new URL('../website/testing/index.html',import.meta.url),'utf8')).replace('__SOURCE__','a'.repeat(40));
 const dom=new JSDOM(html,{url:'https://aroha-retreat-preprod.web.app/admin/testing/',runScripts:'outside-only'}),w=dom.window;
 let blob,names=[];w.testAuth={auth:{authStateReady:async()=>{},currentUser:{getIdToken:async()=>'synthetic-bearer-private'}},login:async()=>{}};w.testScenarios={runBookingScenarios,SCENARIOS};
 w.Blob=Blob;w.URL.createObjectURL=b=>{blob=b;return'blob:synthetic';};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=function(){names.push(this.download);};
 let clock=Date.now();w.Date.now=()=>clock+=10000;
 w.fetch=async path=>Response.json(path.includes('/public')?{environment:'pre-prod',delivery:'email_enabled',settings:{products:{siteAdults:35,nightAdults:10}},units:[]}:path.includes('/calendar')?{days:Array.from({length:14},()=>({available:true}))}:{error:{code:'FORBIDDEN'}},{status:path.includes('/state')?403:200});
 const source=(await readFile(new URL('../website/testing/booking-e2e.mjs',import.meta.url),'utf8')).replace("import {auth, login} from '../firebase-auth.mjs';","const {auth,login}=window.testAuth;").replace("import {runBookingScenarios, SCENARIOS} from './booking-scenarios.mjs';","const {runBookingScenarios,SCENARIOS}=window.testScenarios;").replaceAll('__AROHA_ENVIRONMENT__',"'pre-prod'");
 try{await w.eval('(async()=>{'+source+'})()');await w.document.querySelector('#run').onclick();assert.equal(names.length,1);assert.match(names[0],/^aroha-e2e-[a-f0-9-]{36}\.json$/);const content=await blob.text(),r=JSON.parse(content);assert.equal(r.environment,'pre-prod');assert.equal(r.cleanup.status,'not-needed');assert.ok(r.cases.some(c=>c.status==='blocked'));assert.doesNotMatch(content,/synthetic-bearer-private/);}finally{w.close();}
});

test('one-booking acceptance uses one fixture, checks guest PDF access and cleans up', async () => {
 const runId = 'b'.repeat(36);
 const actor = { id: 'test-owner', bookingAccess: 'manager' };
 const profile = { name: 'Unchanged' };
 const invoice = { contentType: 'application/pdf', contentBase64: 'JVBERi0x' };
 const calls = [];
 let booking;
 const report = await runBookingScenarios({
  runId, source: 'local-validation', suite: 'smoke',
  call: async (op, body, options) => {
   calls.push({ op, options });
   switch (op) {
    case 'public':
     return { status: 200, body: { environment: 'pre-prod', delivery: 'email_enabled',
      settings: { products: { siteAdults: 35, nightAdults: 10 } }, units: [] } };
    case 'calendar':
     return { status: 200, body: { days: Array.from({length:14}, () => ({available:true})) } };
    case 'state':
     return { status: 200, body: { actor, profile, bookings: [], calendarDays: [], blocks: [] } };
    case 'quote':
     assert.equal(body.kind, 'day');
     return { status: 200, body: { id: 'quote' } };
    case 'create':
     assert.equal(booking, undefined);
     booking = { id: 'booking', owner: actor.id, note: body.note, version: 1, status: 'pending_approval', total: 240000 };
     return { status: 200, body: booking };
    case 'reservation-detail':
     return { status: 200, body: booking };
    case 'booking-action':
     assert.equal(options.admin, true);
     assert.equal(body.expectedVersion, booking.version);
     assert.equal(body.action, booking.version === 1 ? 'approve' : 'cancel');
     booking = { ...booking, version: booking.version + 1, status: body.action === 'approve' ? 'confirmed' : 'cancelled' };
     return { status: 200, body: booking };
    case 'communications': {
     const channels = ['guest_acknowledgement', 'host_notification'];
     if (booking.status === 'confirmed') channels.push('guest_confirmation');
     return { status: 200, body: { invoice: {total: booking.total},
      notifications: channels.map(channel => ({channel, status: 'delivered'})) } };
    }
    case 'invoice-download':
     return options.anonymous ? { status: 401 } : { status: 200, body: invoice };
    default:
     assert.fail('Unexpected operation: ' + op);
   }
  },
 });
 assert.equal(report.suite, 'smoke');
 assert.deepEqual(report.cases.map(c => [c.id, c.status]), [
  ['public-config', 'passed'], ['public-calendar', 'passed'], ['day-lifecycle', 'passed'], ['cleanup', 'passed'],
 ]);
 assert.deepEqual(report.createdIds, ['booking']);
 assert.equal(booking.status, 'cancelled');
 assert.deepEqual(calls.filter(c => c.op === 'invoice-download').map(c => c.options), [
  { admin: true }, {}, { anonymous: true },
 ]);
});
