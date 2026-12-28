import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {deskFields} from '../functions/booking/desk.mjs';
const feedback = (await readFile(new URL('../website/studio-feedback.mjs',import.meta.url),'utf8')).replaceAll('export ', '');
const kit=(await readFile(new URL('../website/studio-kit.mjs',import.meta.url),'utf8')).replaceAll('export ', '');
const code=kit+'\n'+feedback+'\nconst mountStayPanel=async()=>{};const mountGuestIdentity=async()=>{};\n'+(await readFile(new URL('../website/frontdesk.mjs',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace('export { studioIcon };', '').replaceAll('export ','')+'\nwindow.desk={hostShell,mountFrontDesk,openStudioBooking};';
const pause=()=>new Promise(r=>setTimeout(r,0));
async function mount({manager=true,failAction=false,failRefresh=false,rejectAction,rooms=[],waitForAction,financialSummary=async()=>({paidPaise:35025,balanceDuePaise:664975}),tab='overview'}={}){
 const dom=new JSDOM('<div id="app"></div>',{url:'https://example.test',runScripts:'outside-only'}),w=dom.window;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};w.eval(code);
 const now = Date.now();
 const b={id:'synthetic',reference:'AR-TEST',guestName:'Synthetic guest',kind:'individual',status:'pending_approval',version:1,arrival:new Date(now+19_800_000).toISOString().slice(0,10),departure:new Date(now+19_800_000+86_400_000).toISOString().slice(0,10),startsAt:now-1000,endsAt:now+3_600_000,adults:1,children:0,history:[],unitNames:[],total:700000,expiresAt:Date.now()+3600000};const calls=[],actions=[];
 w.document.querySelector('#app').innerHTML=w.desk.hostShell({tab,manager,content:''});
 const call=async(op,input)=>{calls.push({op,input});if(op==="getFinancialSummary")return financialSummary();return{items:[{...b,...deskFields(b),attention:deskFields(b).deskAttention,totalPaise:b.total,childrenCount:0}],asOf:Date.now(),nextCursor:input.cursor?null:'12345678-1234-1234-1234-123456789012'};};
 let detailReads=0;const api=async(op,input,key)=>{if(op==='reservation-detail'){detailReads++;if(failRefresh&&detailReads===2)throw Error('read response lost');return structuredClone(b);}if(op==='booking-action'){actions.push({input,key});if(waitForAction)await waitForAction;if(failAction&&actions.length===1)throw Error('network');if(rejectAction&&actions.length===1)throw rejectAction;b.status=({approve:'confirmed',checkin:'checked_in',complete:'completed'})[input.action]||'declined';b.version++;return b;}if(op==='communications')return{notifications:[]};if(op==='state'){calls.push({op});return{units:structuredClone(rooms)};}if(op==='readiness'){calls.push({op,input,key});const room=rooms.find(unit=>unit.id===input.id);if(room.version!==input.expectedVersion)throw {status:409,code:"VERSION_CONFLICT"};room.ready=input.ready;room.version++;return structuredClone(room);}throw Error(op);};
 await w.desk.mountFrontDesk(w.document.querySelector('[data-frontdesk]'),{tab,call,manager,identity:'staff',openBooking:(id,trigger,initialSection,onChanged)=>w.desk.openStudioBooking({id,trigger,manager,call,api,openLegacy:()=>{},initialSection,onChanged})});
 return{w,d:w.document,b,calls,actions,close:()=>dom.window.close()};
}
test('desk projection separates review work from booking status without identity duplication',()=>{assert.equal(deskFields({status:'confirmed',changeRequest:{}}).deskAttention,'change');assert.equal(deskFields({status:'cancelled',changeRequest:{}}).deskAttention,'none');assert.equal(deskFields({status:'pending_approval',kind:'event'}).deskAttention,'offer');assert.equal(deskFields({status:'pending_approval',kind:'event',pricingVersion:1}).deskAttention,'new');assert.deepEqual(Object.keys(deskFields({})).sort(),['deskAttention','deskDeadline','deskKind']);});
test('filters reach the server, reset cursors, and retain selected state',async()=>{const m=await mount({tab:'today'});try{m.d.querySelector('[data-next]').click();await pause();assert.ok(m.calls.at(-1).input.cursor);m.d.querySelector('[data-filter=kind]').click();const input=m.d.querySelector('input[value=individual]');input.checked=true;m.d.querySelector('dialog form').dispatchEvent(new m.w.Event('submit',{bubbles:true,cancelable:true}));await pause();assert.equal(m.calls.at(-1).input.kind,'individual');assert.equal(m.calls.at(-1).input.cursor,undefined);assert.match(m.d.querySelector('.chip-line').textContent,/Individual stay/);m.d.querySelector('[data-desk-view=departures]').click();await pause();assert.equal(m.calls.at(-1).input.view,'departures');assert.equal(m.calls.at(-1).input.kind,undefined);}finally{m.close();}});
test('acceptance and check-in are distinct, confirmed operations',async()=>{const m=await mount();try{m.d.querySelector('[data-desk-open]').click();await pause();m.d.querySelector('[data-action=approve]').click();await pause();assert.equal(m.b.status,'confirmed');assert.equal(m.actions.length,1);m.d.querySelector('[data-action=checkin]').click();assert.equal(m.actions.length,1);m.d.querySelector('[data-confirm]').click();await pause();assert.equal(m.b.status,'checked_in');assert.equal(m.actions[1].input.expectedVersion,2);}finally{m.close();}});
test('uncertain action retries the frozen payload and key and blocks alternatives',async()=>{const m=await mount({failAction:true});try{m.d.querySelector('[data-desk-open]').click();await pause();m.d.querySelector('[data-action=approve]').click();await pause();assert.ok(m.d.querySelector('[data-retry]'));assert.equal(m.d.querySelector('[data-action=decline]'),null);assert.equal(m.d.querySelector('[data-close]').disabled,true);m.d.querySelector('[data-retry]').click();await pause();assert.deepEqual(m.actions[0],m.actions[1]);assert.equal(m.b.status,'confirmed');}finally{m.close();}});
test('view-only staff see detail but no mutation or manual booking action',async()=>{const m=await mount({manager:false});try{assert.equal(m.d.querySelector('#manual-reservation'),null);assert.equal(m.d.querySelector('[data-host-tab=guests]'),null);m.d.querySelector('[data-desk-open]').click();await pause();assert.equal(m.d.querySelector('[data-action]'),null);}finally{m.close();}});
test('request tabs clear cursors and apply the selected server filter',async()=>{const m=await mount();try{m.d.querySelector('[data-next]').click();await pause();m.d.querySelector('[data-request-filter=change]').click();await pause();assert.equal(m.calls.at(-1).input.view,'review');assert.equal(m.calls.at(-1).input.attention,'change');assert.equal(m.calls.at(-1).input.cursor,undefined);}finally{m.close();}});
test("a released hold keeps the request reviewable and a past visit can be declined", async () => {
  const m = await mount();
  try {
    m.b.expiresAt = Date.now() - 1000;
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    assert.ok(m.d.querySelector('[data-action="approve"]'));
    assert.match(m.d.querySelector("[data-action-hint]").textContent,/temporary hold has ended/);
    m.d.querySelector('dialog [data-close]').click();
    m.b.endsAt = Date.now() - 1000;
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    assert.equal(m.d.querySelector('[data-action="approve"]'),null);
    assert.ok(m.d.querySelector('[data-action="decline"]'));
  } finally {m.close();}
});
test("expired requests use the read-only archive and return to the active review queue", async () => {
  const m = await mount();
  try {
    m.d.querySelector('[data-request-filter="change"]').click();
    await pause();
    m.d.querySelector('[data-next]').click();
    await pause();
    m.d.querySelector('[data-desk-view="expired"]').click();
    await pause();
    assert.deepEqual({...m.calls.at(-1).input}, {view:"all",status:"expired",limit:25});
    assert.equal(m.d.querySelector(".list-top h2").textContent, "Expired requests");
    assert.equal(m.d.querySelector('[data-desk-view="expired"]').getAttribute("aria-pressed"), "true");
    assert.match(m.d.querySelector(".row-action").textContent, /^Open/);
    m.b.status = "expired";
    m.d.querySelector('[data-desk-open]').click();
    await pause();
    assert.equal(m.d.querySelector('[data-action="approve"]'), null);
    m.d.querySelector("dialog [data-close]").click();
    m.d.querySelector('[data-request-filter=""]').click();
    await pause();
    assert.deepEqual({...m.calls.at(-1).input}, {view:"review",limit:25});
  } finally { m.close(); }
});
test('a decline confirmation replaces competing footer actions until the reviewer returns',async()=>{const m=await mount();try{m.d.querySelector('[data-desk-open]').click();await pause();m.d.querySelector('[data-action=decline]').click();assert.equal(m.d.querySelector('.action-row').hidden,true);assert.match(m.d.querySelector('[data-confirm]').textContent,/decline/);m.d.querySelector('[data-keep]').click();assert.equal(m.d.querySelector('.action-row').hidden,false);}finally{m.close();}});
test('an unpriced exclusive request leads to offer preparation rather than a disabled acceptance',async()=>{const m=await mount();try{m.b.kind='event';m.d.querySelector('[data-desk-open]').click();await pause();assert.equal(m.d.querySelector('[data-action=approve]'),null);assert.equal(m.d.querySelector('[data-legacy]').textContent,'Prepare offer');}finally{m.close();}});
test('a committed action followed by a failed detail refresh retains its retry key',async()=>{const m=await mount({failRefresh:true});try{m.d.querySelector('[data-desk-open]').click();await pause();m.d.querySelector('[data-action=approve]').click();await pause();assert.equal(m.b.status,'confirmed');assert.ok(m.d.querySelector('[data-retry]'));m.d.querySelector('[data-retry]').click();await pause();assert.deepEqual(m.actions[0],m.actions[1]);assert.equal(m.d.querySelector('[data-retry]'),null);}finally{m.close();}});

test("booking activity shows recorded events newest first", async () => {
  const m = await mount();
  try {
    m.b.history = [
      { status: "pending_approval", at: Date.parse("2026-11-08T04:00:00Z") },
      { status: "dates_changed", at: Date.parse("2026-11-09T07:00:00Z") },
      { status: "confirmed", at: Date.parse("2026-11-08T07:00:00Z") },
    ];
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    m.d.querySelector("[data-section=activity]").click();
    const events = [...m.d.querySelectorAll(".booking-timeline li")];
    assert.deepEqual(events.map((item) => item.querySelector("strong").textContent), [
      "Dates changed", "Confirmed", "Request received",
    ]);
    assert.equal(events[0].querySelector("time").dateTime,"2026-11-09T07:00:00.000Z");
    assert.equal(m.d.querySelectorAll(".booking-timeline .current").length,1);
  } finally {
    m.close();
  }
});

for (const [timing, offset] of [["early", -60_000], ["scheduled", 0], ["overdue", 86_400_000]]) {
  test(`a checked-in guest can be checked out ${timing} with one confirmation`, async () => {
    const m = await mount({ tab: "today", failRefresh: true });
    try {
      const scheduled = Date.parse("2026-11-10T11:00:00+05:30");
      m.w.Date.now = () => scheduled + offset;
      Object.assign(m.b, { status: "checked_in", version: 5, departure: "2026-11-10", endsAt: scheduled });
      m.d.querySelector('[data-desk-view="in_house"]').click();
      await pause();
      const row = m.d.querySelector("[data-desk-checkout]");
      assert.match(row.textContent, /Check out/);
      row.click();
      await pause();
      assert.equal(m.d.querySelector('[data-section="overview"]').getAttribute("aria-pressed"), "true");
      assert.match(m.d.querySelector("[data-action-hint]").textContent, /10 Nov 2026 at 11:00 am IST/i);
      assert.match(m.d.querySelector("[data-checkout-balance]").textContent, /350\.25.*6,649\.75/);
      const confirm = m.d.querySelector("[data-confirm]");
      assert.equal(confirm.closest("dialog").dataset.confirming, "complete");
      assert.equal(m.d.activeElement, m.d.querySelector("[data-keep]"));
      assert.ok(m.d.querySelector("[data-action-status] .date-pair"));
      assert.equal(confirm.textContent, "Confirm checkout");
      assert.equal(m.actions.length, 0);
      confirm.click();
      await pause();
      assert.deepEqual(JSON.parse(JSON.stringify(m.actions.map(call => call.input))), [
        { id: "synthetic", action: "complete", expectedVersion: 5, earlyCheckout: true },
      ]);
      assert.equal(m.b.status, "completed");
      assert.equal(m.d.querySelector("dialog[data-confirming]"), null);
      assert.match(m.d.querySelector("[data-action-status]").textContent, /^Guest checked out/);
      assert.equal(m.d.querySelector("[data-retry]"), null);
    } finally {
      m.close();
    }
  });
}

test("a balance preview failure leaves checkout available and an interrupted request keeps its key", async () => {
  const balance = Promise.withResolvers();
  const m = await mount({
    tab: "today", failAction: true, financialSummary: () => balance.promise,
  });
  try {
    m.b.status = "checked_in";
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    m.d.querySelector('[data-action="complete"]').click();
    const confirm = m.d.querySelector("[data-confirm]");
    assert.equal(confirm.disabled, false);
    assert.match(m.d.querySelector("[data-checkout-balance]").textContent, /Loading/);
    balance.reject(Error("payment preview unavailable"));
    await pause();
    assert.match(m.d.querySelector("[data-checkout-balance]").textContent, /unavailable/);
    confirm.click();
    await pause();
    assert.equal(m.d.querySelector("[data-close]").disabled, false);
    assert.equal(m.d.querySelector("[data-retry]").textContent, "Retry same checkout");
    m.d.querySelector("[data-retry]").click();
    await pause();
    assert.deepEqual(m.actions[0], m.actions[1]);
    assert.equal(m.b.status, "completed");
  } finally {
    balance.resolve({});
    m.close();
  }
});

test("a checkout version conflict refreshes the booking and asks for a new confirmation", async () => {
  const m = await mount({ tab: "today", rejectAction: { status: 409, code: "VERSION_CONFLICT" } });
  try {
    m.b.status = "checked_in";
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    m.d.querySelector('[data-action="complete"]').click();
    m.b.version++;
    m.d.querySelector("[data-confirm]").click();
    await pause();
    assert.equal(m.b.status, "checked_in");
    assert.match(m.d.querySelector("[data-action-status]").textContent, /booking changed/);
    assert.equal(m.d.querySelector("[data-retry]"), null);
    m.d.querySelector('[data-action="complete"]').click();
    m.d.querySelector("[data-confirm]").click();
    await pause();
    assert.equal(m.actions[1].input.expectedVersion, 2);
    assert.notEqual(m.actions[0].key, m.actions[1].key);
    assert.equal(m.b.status, "completed");
  } finally {
    m.close();
  }
});

test("the checkout queue leaves view-only staff with read access", async () => {
  const m = await mount({ manager: false, tab: "today" });
  try {
    m.b.status = "checked_in";
    m.d.querySelector('[data-desk-view="departures"]').click();
    await pause();
    assert.equal(m.d.querySelector("[data-desk-checkout]"), null);
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    assert.equal(m.d.querySelector('[data-action="complete"]'), null);
  } finally {
    m.close();
  }
});

test("a pending booking action shows progress until its result is known", async () => {
  const request = Promise.withResolvers();
  const m = await mount({ waitForAction: request.promise, failAction: true });
  try {
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    m.d.querySelector("[data-action=approve]").click();
    const status = m.d.querySelector("[data-action-status]");
    assert.equal(status.hasAttribute("data-studio-progress"), true);
    assert.equal(status.textContent, "Saving booking…");
    assert.equal(m.d.querySelector("[data-close]").disabled, true);
    request.resolve();
    await pause();
    assert.equal(m.d.querySelector("[data-action-status]").hasAttribute("data-studio-progress"), false);
    assert.ok(m.d.querySelector("[data-retry]"));
  } finally {
    request.resolve();
    m.close();
  }
});

test("turnover errors let a manager prepare an assigned room and check in separately", async () => {
  const room = { id: "shared", name: "Tree Room", ready: false, active: true, version: 3 };
  const unrelated = { id: "other", name: "Other Room", ready: false, active: true, version: 7 };
  const m = await mount({ tab: "today", rooms: [room, unrelated], rejectAction: { status: 409, code: "ROOM_TURNOVER_REQUIRED" } });
  try {
    Object.assign(m.b, { status: "confirmed", units: [room.id], unitNames: [room.name] });
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    m.d.querySelector('[data-action="checkin"]').click();
    m.d.querySelector("[data-confirm]").click();
    await pause();
    const status = () => m.d.querySelector("[data-action-status]");
    assert.match(status().textContent, /needs cleaning/);
    assert.equal(m.calls.some(call => call.op === "state"), false);
    status().querySelector("button").click();
    await pause();
    assert.deepEqual([...status().querySelectorAll("button")].map(button => button.textContent), ["Mark Tree Room ready"]);
    status().querySelector("button").click();
    await pause();
    const updates = m.calls.filter(call => call.op === "readiness");
    assert.equal(updates.length, 1);
    assert.deepEqual({ ...updates[0].input }, { id: "shared", expectedVersion: 3, ready: true });
    assert.equal(unrelated.ready, false);
    assert.equal(m.actions.length, 1);
    assert.equal(m.b.status, "confirmed");
    assert.match(status().textContent, /assigned rooms are ready/);
    m.d.querySelector('[data-action="checkin"]').click();
    m.d.querySelector("[data-confirm]").click();
    await pause();
    assert.equal(m.b.status, "checked_in");
    assert.notEqual(m.actions[1].key, m.actions[0].key);
    assert.match(status().textContent, /Guest checked in/);
  } finally { m.close(); }
});

test("check-in rejection names the next step and retains the support reference", async () => {
  const requestId = "a5be777d-55e6-4374-a4b3-3cc60c1e04ad";
  const m = await mount({ tab: "today", rejectAction: { status: 409, code: "VERSION_CONFLICT", requestId } });
  try {
    m.b.status = "confirmed";
    m.d.querySelector("[data-desk-open]").click();
    await pause();
    m.d.querySelector('[data-action="checkin"]').click();
    m.d.querySelector("[data-confirm]").click();
    await pause();
    assert.match(m.d.querySelector("[data-action-status]").textContent, /changed in another session/);
    assert.match(m.d.querySelector("[data-action-status]").textContent, new RegExp(requestId));
    assert.equal(m.b.status, "confirmed");
  } finally { m.close(); }
});
