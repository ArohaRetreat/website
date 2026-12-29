import { openStudioDialog, studioStatus, studioSkeleton } from "./studio-feedback.mjs";
import { mountGuestIdentity } from "./guest-identity.mjs";
import {mountStayPanel} from './stay-panel.mjs';
export const escape = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escape, money=(v,maximumFractionDigits=0)=>v==null?'Quote needed':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits}).format(v/100);
const kinds={individual:'Individual stay',private:'Private room',day:'Day visit',event:'Exclusive retreat'};
const statuses={pending_approval:'Needs review',confirmed:'Confirmed',checked_in:'Checked in',completed:'Completed',cancelled:'Cancelled',declined:'Declined',expired:'Expired',no_show:'No show'};
const attention={new:'New request',change:'Date change',offer:'Offer requested'};
const activityLabels = {
  ...statuses, pending_approval:"Request received", dates_changed:"Dates changed", change_declined:"Date change declined",
  rooms_assigned:"Rooms assigned", request_change:"Date change requested", withdraw_change:"Date change withdrawn",
  quote_sent:"Quote sent", offer_sent:"Offer sent",
};
const activityDate = new Intl.DateTimeFormat("en-IN", { day:"numeric", month:"short", year:"numeric", timeZone:"Asia/Kolkata" });
const activityTime = new Intl.DateTimeFormat("en-IN", { hour:"numeric", minute:"2-digit", timeZone:"Asia/Kolkata" });
const scheduledCheckout = booking => booking.kind && Number.isFinite(booking.endsAt)
  ? booking.endsAt
  : Date.parse(booking.departure + "T00:00:00+05:30");
const checkoutSchedule = at => Number.isFinite(at)
  ? `Scheduled checkout is on ${activityDate.format(at)} at ${activityTime.format(at)} IST.`
  : "Checkout records the actual departure time.";
const accessChanged = error => [401, 403].includes(error.status) || error.code === "SESSION_CHANGED";
const referenceHint = error => typeof error.requestId === "string" && /^[a-f0-9-]{36}$/i.test(error.requestId)
  ? ` Reference: ${error.requestId}.`
  : "";
const bookingActionErrors = {
  ROOM_TURNOVER_REQUIRED: "An assigned room still needs cleaning. Review its readiness before checking in.",
  VERSION_CONFLICT: "The booking changed in another session. Review its updated details and try again.",
  INVALID_TRANSITION: "The booking’s current status no longer allows this action. Review the updated status.",
  VISIT_WINDOW_PASSED: "The visit window has passed. You can decline the request.",
  AVAILABILITY_CHANGED: "The dates or room are no longer available. Review the room assignment and dates.",
  ROOM_UNAVAILABLE: "The assigned room is unavailable. Review the room assignment before trying again.",
  CAPACITY_EXCEEDED: "There is no space for this party in the current allocation. Review the room assignment or dates.",
  RECONCILIATION_REQUIRED: "Existing reservations need review before this action can be saved. Contact the retreat owner.",
  QUOTE_NOT_ACCEPTED: "The guest needs to accept the current quote before you approve the booking.",
  INSUFFICIENT_LOYALTY_CREDITS: "The original credits are no longer available. Contact the guest before arranging a new request.",
  PROMO_NOT_VALID: "The quoted promotion is no longer available. Contact the guest before arranging a new request.",
  PROMO_EXHAUSTED: "The promotion has reached its redemption limit. Contact the guest before arranging a new request.",
};
function bookingTimeline(history) {
  const entries = Array.isArray(history)
    ? history.filter((event) => event?.status && Number.isFinite(event.at)).reverse().sort((a,b) => b.at - a.at)
    : [];
  return `<section class="booking-activity"><h3>Booking activity</h3>
    ${entries.length ? `<p class="activity-caption">Latest first · India Standard Time</p>
      <ol class="booking-timeline">${entries.map((event,index) => `<li>
        <span class="timeline-marker" aria-hidden="true"></span>
        <div><strong>${e(event.earlyCheckout === true ? "Checked out early" : activityLabels[event.status] || event.status.replaceAll("_"," "))}</strong>${index === 0 ? '<span class="table-status current">Latest</span>' : ""}
          <time datetime="${new Date(event.at).toISOString()}">${activityDate.format(event.at)} · ${activityTime.format(event.at)}</time>
        </div></li>`).join("")}</ol>` : '<p class="workspace-empty">No activity has been recorded for this booking.</p>'}
  </section>`;
}
const format=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
const eventLastDay = (day) => new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
const dateField = (label, day) => `<div><small>${label}</small><time datetime="${e(day)}">${format(day)}</time></div>`;
const visitDates = (b) => `<div class="date-pair ${b.kind === "day" ? "single-date" : ""}">${b.kind === "day"
  ? dateField("Visit date", b.arrival)
  : dateField(b.kind === "event" ? "First event day" : "Check-in", b.arrival) +
    '<span class="date-direction" aria-hidden="true">→</span>' +
    dateField(b.kind === "event" ? "Last event day" : "Checkout", b.kind === "event" ? eventLastDay(b.departure) : b.departure)}</div>`;
const icons = {
  chevron: '<path d="m7 10 5 5 5-5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  dark: '<path d="M20.5 14.5a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>',
  system: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>',

  panel: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M9 4v16"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  agent: '<path d="M13 5h-2a7 7 0 1 0 0 14h2a7 7 0 0 0 7-7m-9 1 1-4 7-7 3 3-7 7z"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="11" width="7" height="10" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  overview: '<path d="M4 4h16l2 10v6H2v-6Zm-2 10h6l2 3h4l2-3h6"/>',
  calendar: '<path d="M3 5h18v16H3zM7 3v4m10-4v4M3 10h18"/>',
  guests: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6m0 4a5 5 0 0 1 4 5"/>',
  inventory: '<path d="m3 11 9-8 9 8M5 10v11h14V10m-10 11v-7h6v7"/>',
  payments: '<path d="M3 5h18v14H3zM3 10h18M7 15h4m3 0h2"/>',
  mail: '<path d="M3 5h18v14H3zM3 5l9 8 9-8"/>',
  website: '<path d="M3 4h18v16H3zM3 9h18M7 7h.01M10 7h.01"/>',
  access: '<path d="M12 3 3 7v5c0 6 9 10 9 10s9-4 9-10V7zM8 12l3 3 5-6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  appearance: '<path d="M5 6h14M5 12h14M5 18h14"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/>',
};
export const studioIcon = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id] || ""}</svg>`;
export const hostDestinations = (manager) => [
  ["dashboard","Front desk"],["today","Today’s visits"],["overview","Requests & quotes"],
  ["calendar","Bookings & calendar"], ...(manager ? [["guests","Guests"]] : []),
  ["inventory","Cottages & spaces"],["payments","Payments & credits"], ...(manager ? [["mail","Guest email"]] : []),
  ["appearance","Settings"],
];
const groups = {
  reservations:"calendar", "calendar-month":"calendar", feedback:"calendar",
  settings:"inventory", facilities:"inventory", blocks:"inventory", offers:"overview",
  documents:"payments", loyalty:"payments", accounts:"guests",
};
const activeGroup = (tab) => groups[tab] || tab;
export const hostTabAllowed = (tab, manager, accountDirectory = false) =>
  tab === "agent" || (tab !== "accounts" || accountDirectory) &&
  hostDestinations(manager).some(([id]) => id === activeGroup(tab)) &&
  (manager || !["documents","loyalty","feedback"].includes(tab));
// Every destination owns one heading. Keep operational content and access checks
// in the existing modules, and put the heading before the section navigation.
const studioPages = {
  today: ["Today’s visits", "Arrivals, guests in house and departures.", "grove"],
  overview: ["Requests & quotes", "Review stays, date changes and offers.", "stay"],
  offers: ["Promotions", "Invitation codes and discounts for a stay.", "grove"],
  calendar: ["Bookings & calendar", "Room availability and stays by date.", "farm"],
  "calendar-month": ["Monthly calendar", "Choose a date to see availability.", "farm"],
  reservations: ["All bookings", "Filter past and upcoming stays.", "farm"],
  feedback: ["Private feedback", "Only booking managers can see these notes.", "garden"],
  guests: ["Guests", "Find a guest’s visits, payments and credits.", "tree"],
  accounts: ["Sign-in accounts", "Look up registered guest accounts.", "tree"],
  inventory: ["Cottages & spaces", "Room readiness, beds and rates.", "stay"],
  facilities: ["Facilities", "Amenities available to guests.", "garden"],
  blocks: ["Date blocks", "Maintenance and retreat closures.", "stay"],
  settings: ["Booking rules", "Changes apply to new requests only.", "garden"],
  payments: ["Payment ledger", "Payments and corrections by booking.", "tree"],
  documents: ["Booking documents", "Invoices, receipts and checkout statements.", "tree"],
  loyalty: ["Loyalty credits", "Find a guest to review their credits.", "grove"],
  mail: ["Guest email", "Messages and delivery history.", "grove"],
  appearance: ["Settings", "Appearance on this browser.", "garden"],
};

export function studioPageHeader(tab, allowNew = false) {
  if (!Object.hasOwn(studioPages, tab)) return "";
  const [title, copy, scene] = studioPages[tab];
  const saveData = globalThis.navigator?.connection?.saveData;
  return `<header class="studio-scene" data-scene="${saveData ? "plain" : scene}">
    <div><h1>${e(title)}</h1><p>${e(copy)}</p>
    ${allowNew ? '<button type="button" class="primary mobile-new" data-new-booking>+ New booking</button>' : ""}</div>
    <i class="horizon" aria-hidden="true"></i>
  </header>`;
}
export function hostShell({ tab, manager, content, modules = {}, initials = "AR" }) {
  const chatting = tab === "agent";
  const link = ([id,label], smallLabel = label) => `<button type="button" data-host-tab="${id}" aria-label="${e(label)}" title="${e(label)}" ${activeGroup(tab)===id?'aria-current="page"':''}>${studioIcon(id)}<span>${e(smallLabel)}</span></button>`;
  const moduleLinks = [["website","Site Studio"],["access","Staff & Access"]].filter(([id])=>modules[id]);
  const queue = ["today", "overview", "reservations"].includes(tab);
  const brand = '<a class="studio-wordmark" href="/" aria-label="Aroha Retreat"></a>';
  const toggle = `<button type="button" data-toggle-rail aria-label="Toggle navigation" aria-expanded="true">${studioIcon("panel")}</button>`;
  const search = `<form class="global-search" data-desk-search><label class="sr-only" for="desk-reference">${manager?"Find a booking or guest":"Find a booking reference"}</label><input id="desk-reference" name="reference" maxlength="254" minlength="2" autocomplete="off" placeholder="${manager?"Find a booking or guest":"Find booking reference"}" required><button aria-label="Search Studio" type="submit">${studioIcon("search")}</button></form>`;
  return `<div class="workspace studio-surface ${chatting?"agent-shell":""}">
    <aside class="rail">
      <div class="rail-title">${brand}${toggle}</div>
      <nav aria-label="Studio navigation">
      ${link(["agent","New chat"])}
      ${hostDestinations(manager).filter(([id]) => !["appearance","mail","payments","inventory"].includes(id)).map((item)=>link(item)).join("")}
      <div class="rail-bottom">
        ${hostDestinations(manager).filter(([id]) => ["mail","payments","inventory"].includes(id)).map((item)=>link(item)).join("")}
        ${moduleLinks.map(([id,label])=>`<button type="button" data-studio-module="${id}">${studioIcon(id)}<span>${e(label)}</span></button>`).join("")}
        ${link(["appearance","Settings"])}
        ${manager ? `<button type="button" class="workspace-new" data-new-booking>${studioIcon("plus")}<span>New booking</span></button>` : ""}
      </div></nav>
    </aside>
    <header class="topbar">
      <div class="studio-mobile-title"><button type="button" data-desk-more aria-label="Navigation">${studioIcon("menu")}</button>${toggle}${brand}</div>
      ${chatting?"":search}
      <div class="workspace-top-actions">
        ${chatting?`<button type="button" class="desk-link" data-return data-host-tab="dashboard">${studioIcon("dashboard")}Front desk</button>`:`<button type="button" class="agent-entry" data-host-tab="agent" aria-label="Agent mode">${studioIcon("agent")}Agent</button><button type="button" class="workspace-mobile-search" data-mobile-search aria-label="Search Studio">${studioIcon("search")}</button>`}
        <button type="button" class="workspace-account" data-studio-account aria-label="Studio account">${e(initials)}</button>
      </div>
      <p class="studio-search-feedback" data-desk-search-status role="status"></p>
    </header>
    ${chatting ? '<main id="main" data-host-agent data-dt-mask tabindex="-1"></main>' : `
    <div class="page"${Object.hasOwn(studioPages,tab) ? ` data-studio-page="${e(tab)}"` : ""}><main id="main" tabindex="-1">
      ${studioPageHeader(tab, manager && queue)}${content}${queue ? '<div data-frontdesk></div>' : ""}
    </main>
      <footer class="studio-footer"><span>© ${new Date().getFullYear()} Aroha Retreat</span><nav aria-label="Legal">
        <button type="button" class="text-button" data-studio-privacy>Privacy policy</button>
        <button type="button" class="text-button" data-studio-terms>Terms &amp; conditions</button>
      </nav></footer></div>
    `}
  </div>`;
}
const memories=new Map();
export async function mountFrontDesk(target, { tab, call, identity, openBooking, initialView, manager = false, sample = false }) {
  const key=identity+':'+tab;
  const s=(!sample && memories.get(key))||{view:tab==='overview'?'review':tab==='today'?'arrivals':'all',filter:{},cursor:undefined,stack:[],page:null}; if (!sample) memories.set(key,s);
  if (initialView) {
    s.view = initialView;
    s.filter = {};
    s.cursor = undefined;
    s.stack = [];
    s.page = null;
  }
  let generation=0,busy=false;
  const alive=()=>target.isConnected;
  const notify=(text,pending=false)=>{if(alive())studioStatus(target.querySelector('[data-desk-status]'),text,pending);};
  const labels={review:'Review requests',arrivals:'Check-ins today',in_house:'In house',departures:'Check-outs today',all:'All bookings',expired:'Expired requests'};
  const clearPage=()=>{s.cursor=undefined;s.stack=[];};
  const draw=()=>{
    if(!alive())return;
    const f=s.filter, rows=s.page?.items||[];
    const reviewing = s.view === "review", expired = s.view === "expired";
    const description = reviewing
      ? "Review open requests, date changes and exclusive retreat offers."
      : expired
        ? "These requests were archived under the previous expiry policy."
        : s.view === "departures" ? "For an early or overdue departure, open In house."
        : s.view === "in_house" && manager ? "Check out any guest who has left, including early and overdue departures."
        : "Open a guest’s booking to continue their visit.";
    const emptyTitle = reviewing ? "No requests awaiting review." : expired ? "No expired requests match." : "No bookings in this view.";
    const emptyDescription = reviewing ? "Find archived records in Expired requests." : "Try another view or adjust your filters.";
    const viewTabs = tab === "today" ? `<div class="task-tabs" role="group" aria-label="Today’s visits">${[["arrivals","Check-ins"],["in_house","In house"],["departures","Check-outs"]].map(([view,label])=>`<button type="button" data-desk-view="${view}" aria-pressed="${s.view === view}">${label}</button>`).join("")}</div>` : "";
    const requestTabs = tab === "overview" ? `<div class="task-tabs" role="group" aria-label="Request views">
      <button type="button" data-request-filter="" aria-pressed="${reviewing && !f.attention}">Active</button>
      <button type="button" data-desk-view="expired" aria-pressed="${expired}">Expired requests</button>
      ${[["new","New requests"],["change","Date changes"],["offer","Offers"]].map(([value,label])=>`<button type="button" data-request-filter="${value}" aria-pressed="${reviewing && f.attention === value}">${label}</button>`).join("")}
      <button type="button" data-host-tab="offers">Promotions</button>
    </div>` : "";
    const count = rows.length + (rows.length === 1 ? " booking" : " bookings");
    const title = s.view === "all" && tab === "reservations" ? "Booking list" : labels[s.view];
    const filterControl = (key, label, selected) => `<button type="button" class="filter-trigger ${selected?'filtered':''}" data-filter="${key}" aria-haspopup="dialog">${label}${studioIcon('chevron')}</button>`;
    const filters = filterControl("kind", "Visit type", f.kind) +
      filterControl("date", "Arrival date", f.arrivalFrom || f.arrivalThrough) +
      (reviewing ? filterControl("attention","Request type", f.attention) : s.view === "all" ? filterControl("status","Status", f.status) : "");
    target.innerHTML=`${viewTabs}${requestTabs}<section class="list-surface"><div class="list-top"><div><h2>${title}</h2>${s.page ? ` <span class="result-count">${rows.length}</span>` : ""}<p>${description}</p></div><button class="ghost" data-refresh>${studioIcon("refresh")}Refresh</button></div><div class="toolbar">${filters}</div><div class="chip-line">${Object.entries(f).map(([k,v])=>`<button class="filter-chip" data-remove="${e(k)}">${e(kinds[v]||statuses[v]||attention[v]||(k==='reference'?'Reference: ':k==='arrivalFrom'?'From: ':'Through: ')+v)} ×</button>`).join('')}${Object.keys(f).length?'<button class="clear-filters" data-clear>Clear all</button>':''}</div><div class="list-meta"><p role="status" data-desk-status>${s.page?'':'Loading bookings…'}</p><span class="sort-trigger">${s.view==='review'?'Hold deadline':'Arrival date'} ↑</span></div><div data-desk-results ${busy?'aria-busy="true"':''}>${rows.length?`<table class="booking-table"><thead><tr>${['Guest','Visit','Dates',s.view==='review'?'To review':'Status','Total','Action'].map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${rows.map(b=>`<tr><td><div class="guest-cell"><span class="avatar" aria-hidden="true">${e(b.guestName.trim().split(/\s+/).slice(0,2).map(word=>word.slice(0,1)).join("").toUpperCase())}</span><div><button class="name-button" data-desk-open="${e(b.id)}">${e(b.guestName)}</button><small>${e(b.reference)}</small></div></div></td><td><span class="cell-main">${kinds[b.kind]}</span><span class="cell-sub">${b.adults} ${b.adults === 1 ? "adult" : "adults"}${b.childrenCount?' · '+b.childrenCount+' under 10':''}</span></td><td><span class="cell-main">${format(b.arrival)}</span><span class="cell-sub">${b.kind==='day'?'Day visit':'to '+format(b.kind==='event'?new Date(Date.parse(b.departure+'T00:00:00Z')-86400000).toISOString().slice(0,10):b.departure)}</span></td><td><span data-status-tone="${e(b.attention || b.status)}" class="badge ${b.attention==='change'?'purple':b.status==='confirmed'?'green':''}">${e(attention[b.attention]||statuses[b.status])}</span></td><td class="money">${money(b.totalPaise)}</td><td><button class="row-action" data-desk-open="${e(b.id)}" ${manager && b.status === "checked_in" ? "data-desk-checkout" : ""}>${manager && b.status === "checked_in" ? "Check out" : s.view==='review'?'Review':s.view==='arrivals'?'Check in':'Open'}${studioIcon('arrow')}</button></td></tr>`).join('')}</tbody></table>`:s.page?`<div class="empty-state"><h3>${emptyTitle}</h3><p>${emptyDescription}</p></div>`:busy?studioSkeleton():""}</div><div class="table-footer" ${s.stack.length || s.page?.nextCursor ? "" : "hidden"}><span>Page ${s.stack.length+1} · ${count}</span><div class="pagination"><button data-previous ${!s.stack.length||busy?'disabled':''}>← Previous</button><button data-next ${!s.page?.nextCursor||busy?'disabled':''}>Next →</button></div></div></section>`;
    target.querySelectorAll('[data-desk-view]').forEach(b=>b.onclick=()=>{s.view=b.dataset.deskView;s.filter={};clearPage();s.page=null;void load();});
    target.querySelectorAll("[data-request-filter]").forEach((control) => {
      control.onclick = () => {
        if (s.view !== "review") {
          s.view = "review";
          s.filter = {};
          s.page = null;
        }
        if (control.dataset.requestFilter) s.filter.attention = control.dataset.requestFilter;
        else delete s.filter.attention;
        clearPage();
        void load();
      };
    });
    target.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>filterDialog(b.dataset.filter,b));
    target.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{delete s.filter[b.dataset.remove];clearPage();void load();});
    target.querySelector('[data-clear]')?.addEventListener('click',()=>{s.filter={};clearPage();void load();});
    target.querySelector('[data-refresh]').onclick=()=>void load();
    target.querySelector('[data-next]').onclick=()=>{s.stack.push(s.cursor);s.cursor=s.page.nextCursor;void load(true);};
    target.querySelector('[data-previous]').onclick=()=>{s.cursor=s.stack.pop();void load(true);};
    target.querySelectorAll('[data-desk-open]').forEach(b=>b.onclick=()=>void openBooking(b.dataset.deskOpen,b,b.hasAttribute("data-desk-checkout") ? "checkout" : "overview",()=>load()));
  };
  async function load(paging=false){
    const g=++generation;busy=true;draw();notify('Loading bookings…',true);
    target.querySelectorAll('button').forEach(b=>b.disabled=true);
    const viewFilter = s.view === "expired" ? { view: "all", status: "expired" } : { view: s.view };
    try {const result=await call('searchHostReservations',{...s.filter,...viewFilter,limit:25,...(s.cursor?{cursor:s.cursor}:{})});if(g!==generation||!alive())return;s.page=result;s.lastCursor=s.cursor;s.lastStack=[...s.stack];busy=false;draw();notify('Updated '+new Date(result.asOf).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST');}
    catch (err) {
      if (g !== generation || !alive()) return;
      busy = false;
      const staleCursor = Boolean(s.cursor) && ["CURSOR_EXPIRED", "INVALID_CURSOR"].includes(err.code);
      if (staleCursor) {
        clearPage();
        s.page = null;
      } else if (paging) {
        s.cursor = s.lastCursor;
        s.stack = [...(s.lastStack || [])];
      }
      const denied = accessChanged(err);
      if (denied) s.page = null;
      draw();
      const message = denied ? "Booking access changed. Sign in again or ask the retreat owner to check your access."
        : staleCursor ? "This page expired. Refresh to start again."
        : s.page ? "Could not refresh bookings. The previous results are shown. Try Refresh again."
        : "Could not load bookings. Try Refresh again.";
      notify(message + referenceHint(err));
    }
  }
  function filterDialog(type,trigger){
    const d=document.createElement('dialog');d.className='filter-dialog';d.setAttribute('aria-label',type==='date'?'Arrival dates':'Filter bookings');
    const opts=type==='kind'?kinds:type==='attention'?attention:statuses;
    d.innerHTML=`<form><div class="dialog-head"><h2>${type==='date'?'Arrival dates':type==='kind'?'Visit type':type==='attention'?'Request type':'Status'}</h2><button type="button" class="icon-button ghost" data-close aria-label="Close filters">×</button></div>${type==='date'?`<div class="filter-options"><label>From<input name="arrivalFrom" type="date" value="${e(s.filter.arrivalFrom||'')}"></label><label>Through<input name="arrivalThrough" type="date" value="${e(s.filter.arrivalThrough||'')}"></label><p>Filter by the date the visit begins.</p></div>`:`<div class="filter-options"><label class="filter-option"><input type="radio" name="value" value="" ${!s.filter[type]?'checked':''}>All ${type==='kind'?'visit types':type==='attention'?'requests':'statuses'}</label>${Object.entries(opts).map(([v,l])=>`<label class="filter-option"><input type="radio" name="value" value="${v}" ${s.filter[type]===v?'checked':''}>${l}</label>`).join('')}</div>`}<p role="status"></p><div class="filter-foot"><button type="button" class="ghost" data-reset>Reset</button><button class="primary">Apply filters</button></div></form>`;
    document.body.append(d);openStudioDialog(d);
    const close=()=>d.close();d.querySelector('[data-close]').onclick=close;
    d.addEventListener('close',()=>{d.remove();if(trigger?.isConnected)trigger.focus();},{once:true});
    d.querySelector('[data-reset]').onclick=()=>{if(type==='date'){d.querySelectorAll('input').forEach(i=>i.value='');}else d.querySelector('input[value=""]').checked=true;};
    d.querySelector('form').onsubmit=ev=>{ev.preventDefault();const data=new FormData(ev.currentTarget);if(type==='date'){const a=String(data.get('arrivalFrom')),b=String(data.get('arrivalThrough'));if(a&&b&&a>b){d.querySelector('[role=status]').textContent='Choose an end date on or after the start.';return;}for(const k of ['arrivalFrom','arrivalThrough']){const v=data.get(k);if(v)s.filter[k]=v;else delete s.filter[k];}}else{const value=data.get('value');if(value)s.filter[type]=value;else delete s.filter[type];}clearPage();close();void load();};
  }
  if(s.page)draw();
  await load();
}

export async function openStudioBooking({
  id, trigger, api, call, manager, openLegacy, guestIdentityEnabled = false,
  initialSection = "overview", onChanged = () => {}, composeEmail, onDenied, sample = false,
}) {
    const d=document.createElement('dialog');d.className='booking-panel';d.setAttribute('data-dt-mask','');d.setAttribute('aria-label','Booking details');d.innerHTML='<div class="dialog-head"><h2>Booking details</h2><button data-close aria-label="Close booking details">×</button></div><p role="status" data-studio-progress>Loading booking details…</p>'+studioSkeleton("detail");document.body.append(d);openStudioDialog(d);
    let b, section = ["checkin", "checkout"].includes(initialSection) ? "overview" : initialSection;
    let pending, working = false, uncertain = false;
    const unresolvedCheckout = () => uncertain && pending?.input.action === "complete";
    const unresolvedCheckin = () => uncertain && pending?.input.action === "checkin";
    const canClose = () => !working && (!uncertain || unresolvedCheckout() || unresolvedCheckin());
    const close = () => { if (canClose()) d.close(); };
    d.addEventListener("cancel", ev => { if (!canClose()) ev.preventDefault(); });
    d.addEventListener("close", () => {
      d.remove();
      if (trigger?.isConnected) trigger.focus();
    }, { once: true });
    d.querySelector("[data-close]").onclick = close;
    async function fetchBooking(){const name=b?.guestName;b=await api('reservation-detail',{id});if(!b.guestName&&name)b.guestName=name;}
    function render(){
      if(!d.isConnected)return;
      delete d.dataset.confirming;
      d.setAttribute("aria-label", "Booking details");
      const review=b.status==='pending_approval',change=b.status==='confirmed'&&b.changeRequest;
      const now = sample ? sample.asOf : Date.now();
      const starts=b.startsAt||Date.parse(b.arrival+'T00:00:00+05:30'), checkinOpen=now>=starts;
      const today = new Date(now + 19_800_000).toISOString().slice(0, 10);
      const requestWindowPassed = review && (b.arrival < today || (b.kind && Number.isFinite(b.endsAt) && b.endsAt <= now));
      const prepareOffer = review && b.kind === "event" && !b.pricingVersion && !b.quoteAccepted && !requestWindowPassed;
      const hint = unresolvedCheckout() ? "The response was interrupted. Retry this same checkout, or close and reopen the booking to check its status."
        : unresolvedCheckin() ? "The response was interrupted. Retry this same check-in or reopen the booking to check the guest’s status."
        : uncertain ? "The response is uncertain. Resolve this same action before continuing."
        : requestWindowPassed ? "The visit window has passed. Decline the request to update the guest."
        : review && !prepareOffer && b.expiresAt <= now ? "The temporary hold has ended. Approval checks current availability."
        : manager && b.status === "checked_in" ? checkoutSchedule(scheduledCheckout(b))
        : b.status === "confirmed" && !checkinOpen ? "Check-in opens " + new Date(starts).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}) + " IST."
        : "Booking changes and email delivery are tracked separately.";
      d.innerHTML=`<div class="dialog-head booking-heading"><div class="booking-heading-copy"><div class="eyebrow">${review||change?'Review request':'Booking details'}</div><h2>${e(b.contact?.name||b.guestName||'Guest')}</h2><div class="dialog-reference">${e(b.reference)} <span class="badge">${e(statuses[b.status])}</span>${b.guestNumber ? `<span class="identity-number">Guest #${Number(b.guestNumber)}</span>` : ""}</div></div><button class="icon-button ghost" data-close aria-label="Close booking details" ${canClose()?'':'disabled'}>×</button></div><div class="panel-tabs" role="group" aria-label="Booking sections">${['overview',...(manager&&guestIdentityEnabled?['identity']:[]),'payments','messages','activity'].map(x=>`<button data-section="${x}" aria-pressed="${section===x}">${x[0].toUpperCase()+x.slice(1)}</button>`).join('')}</div><div class="panel-body" data-body></div><footer class="panel-footer"><div role="status" data-action-status></div><div class="action-row">${manager?(uncertain?`<button class="primary" data-retry>${unresolvedCheckout() ? "Retry same checkout" : unresolvedCheckin() ? "Retry same check-in" : "Retry same action"}</button>`:change?'<button class="danger" data-action="decline_change">Keep original dates</button><button class="primary" data-action="approve_change">Approve new dates</button>':review?`<button class="danger" data-action="decline">Decline</button>${requestWindowPassed||prepareOffer?'':'<button class="primary" data-action="approve">Accept request</button>'}`:b.status==='confirmed'?`<button class="primary" data-action="checkin" ${checkinOpen?'':'disabled'}>Check in guest</button>`:b.status==='checked_in'?`<button class="primary" data-action="complete">Check out guest</button>`:''):''}<button class="${prepareOffer?'primary':'ghost'}" data-legacy ${uncertain||working?'disabled':''}>${prepareOffer?'Prepare offer':'More booking options'}</button></div><small data-action-hint aria-live="polite">${e(hint)}</small></footer>`;
      d.querySelector('[data-close]').onclick=close;
      d.querySelectorAll('[data-section]').forEach(x=>{x.disabled=working||uncertain;x.onclick=()=>{section=x.dataset.section;render();d.querySelector('[aria-pressed=true][data-section]')?.focus();};});
      if (sample) {
        d.querySelector(".eyebrow").textContent = "Sample booking";
        d.querySelector("[data-action-hint]").textContent = "Practice only · 3 pm IST. No emails or real changes.";
        d.querySelectorAll('[data-legacy],[data-section="payments"],[data-section="messages"],[data-action="approve"],[data-action="decline"]').forEach(control=>control.remove());
      } else d.querySelector('[data-legacy]').onclick=()=>{d.close();void openLegacy(id);};
      d.querySelectorAll('[data-action]').forEach(x=>x.onclick=()=>confirmAction(x.dataset.action));d.querySelector('[data-retry]')?.addEventListener('click',()=>void submit());
      const body=d.querySelector('[data-body]');
      if(section==='overview')body.innerHTML=`${change?`<div class="review-warning"><strong>Requested date change</strong><p>Original: ${format(b.arrival)} → ${format(b.departure)} · ${money(b.total)}</p><p>Requested: ${format(b.changeRequest.arrival)} → ${format(b.changeRequest.departure)} · ${money(b.changeRequest.total)}</p></div>`:''}<div class="section-label">Their visit</div>${visitDates(b)}<dl class="booking-facts"><div><dt>Visit</dt><dd>${kinds[b.kind]||'Private room'}</dd></div><div><dt>Guests</dt><dd>${b.adults??b.guests} ${(b.adults??b.guests)===1?"adult":"adults"}${b.children?' · '+b.children+' under 10':''}</dd></div><div class="accommodation-fact"><dt>Accommodation</dt><dd>${e((b.unitNames||[]).join(', ')||'Host allocation')}</dd></div></dl>${b.note?`<section class="panel-section"><h3>Guest request</h3><div class="note-card">${e(b.note)}</div></section>`:''}<section class="panel-section"><h3>Booking total</h3><div class="price-line total"><span>Total</span><span>${money(b.total)}</span></div>${review?`<p>Respond by ${new Date(b.expiresAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST.</p>`:''}</section>`;
      if (section === "identity" && guestIdentityEnabled && manager) {
        const target = document.createElement("div");
        body.append(target);
        void mountGuestIdentity(target, { call: api, bookingId: id, onUploaded: () => onChanged("identity") });
      }
      if(section==='payments')void mountStayPanel(body,{booking:b,manager,staff:true,call,onMutation:async()=>{await fetchBooking();await onChanged("payments");}});
      if(section==='activity')body.innerHTML=bookingTimeline(b.history);
      if(section==='messages'){body.innerHTML='<p role="status" data-studio-progress>Loading email updates…</p>';void api('communications',{id}).then(p=>{if(!body.isConnected)return;const rows = (p.notifications || []).map((item) => `<article class="note-card"><strong>${e(item.channel === "host_review_reminder" ? "Host review reminder" : item.channel.replace(/^guest_/,"").replaceAll("_"," "))}</strong><p>${e(item.status.replaceAll("_"," "))}</p></article>`).join("");
        body.innerHTML = '<h3>Email updates</h3>' + (rows || '<p>No email updates yet.</p>') + (manager && composeEmail && b.owner ? '<button type="button" class="outline-button" data-compose-booking>Compose email</button>' : '');
        body.querySelector('[data-compose-booking]')?.addEventListener('click', () => { d.close(); composeEmail(b.owner, b.id); });}).catch(()=>{if(body.isConnected)body.textContent='Email updates could not load. Reopen Messages to retry.';});}
    }
    function denyBookingAccess() {
      delete d.dataset.confirming;
      d.setAttribute("aria-label", "Booking access changed");
      onDenied?.();
      pending = null;
      working = false;
      uncertain = false;
      d.innerHTML = '<div class="dialog-head"><h2>Booking access changed</h2><button data-denied-close>Close</button></div><p>Sign in again or ask the retreat owner to check your booking access.</p>';
      d.querySelector("[data-denied-close]").onclick = close;
    }
    function offerReadiness(message) {
      const status = d.querySelector("[data-action-status]");
      studioStatus(status, message);
      if (!manager || b.status !== "confirmed" || !b.units?.length) return;
      const review = document.createElement("button");
      review.type = "button";
      review.className = "outline-button";
      review.textContent = "Review assigned rooms";
      review.onclick = () => void reviewReadiness(status);
      status.append(review);
    }
    async function reviewReadiness(status) {
      studioStatus(status, "Checking the assigned rooms…", true);
      let rooms;
      try {
        const current = await api("state");
        rooms = current.units.filter(room => b.units.includes(room.id));
      } catch (error) {
        if (!status.isConnected) return;
        if (accessChanged(error)) return denyBookingAccess();
        offerReadiness("Room readiness could not load. Review the assigned rooms again." + referenceHint(error));
        return;
      }
      if (!status.isConnected) return;
      if (rooms.length !== b.units.length || rooms.some(room => !room.active)) {
        studioStatus(status, "An assigned room is missing or closed. Review the allocation in More booking options.");
        return;
      }
      const unready = rooms.filter(room => room.ready === false);
      if (!unready.length) {
        studioStatus(status, "The assigned rooms are ready. Try check-in again.");
        return;
      }
      studioStatus(status, "After cleaning and preparing the space for this guest, mark the assigned room ready. Then confirm check-in.");
      for (const room of unready) {
        const button = document.createElement("button"), result = document.createElement("small");
        button.type = "button";
        button.className = "outline-button";
        button.textContent = `Mark ${room.name} ready`;
        result.setAttribute("role", "status");
        const key = crypto.randomUUID();
        button.onclick = async () => {
          if (working) return;
          working = true;
          const enabled = [...d.querySelectorAll("button:not(:disabled)")];
          enabled.forEach(control => control.disabled = true);
          studioStatus(result, "Saving room readiness…", true);
          try {
            await api("readiness", { id: room.id, expectedVersion: room.version, ready: true }, key);
            button.remove();
            result.toggleAttribute("data-studio-progress", false);
            result.textContent = `${room.name} is ready.`;
            if (!status.querySelector("button")) {
              studioStatus(status, "The assigned rooms are ready. Confirm check-in when the guest has arrived.");
            }
          } catch (error) {
            if (accessChanged(error)) return denyBookingAccess();
            if (["VERSION_CONFLICT", "NOT_FOUND"].includes(error.code)) {
              offerReadiness("Room readiness changed. Review the current assignment before trying again.");
              return;
            }
            const message = error.status >= 400 && error.status < 500
              ? "Room readiness could not be saved. Review the assigned rooms and your access."
              : "The response was interrupted. Retry the same readiness update.";
            studioStatus(result, message + referenceHint(error));
          } finally {
            working = false;
            enabled.forEach(control => { if (control.isConnected) control.disabled = false; });
            if (!status.querySelector("button")) d.querySelector('[data-action="checkin"]')?.focus();
          }
        };
        status.append(button, result);
      }
    }
    function confirmAction(action){
      if (working) return;
      const status = d.querySelector("[data-action-status]");
      const checkout = action === "complete";
      if (action === "approve") {
        pending = { input: { id, action, expectedVersion: b.version }, key: crypto.randomUUID() };
        void submit();
        return;
      }
      d.querySelector(".action-row").hidden = true;
      const update = "The guest will receive the corresponding booking update.";
      const [title, description, label] = {
        decline: ["Decline this request?", update, "Confirm decline"],
        approve_change: ["Approve the requested dates?", update, "Confirm new dates"],
        decline_change: ["Keep the original dates?", update, "Confirm original dates"],
        checkin: ["Has the guest arrived?", "Verify their identity and actual arrival. This does not record a payment.", "Confirm check-in"],
        complete: ["Check out this guest now?", "Confirm the guest has left. Checkout records the actual departure, even before the scheduled time. Any outstanding balance remains due.", "Confirm checkout"],
      }[action];
      d.dataset.confirming = action;
      d.setAttribute("aria-label", sample ? "Sample · " + title : title);
      const dates = action.endsWith("_change") && b.changeRequest
        ? `<div class="review-warning"><p>Original · ${format(b.arrival)} → ${format(b.departure)} · ${money(b.total)}</p><p>Requested · ${format(b.changeRequest.arrival)} → ${format(b.changeRequest.departure)} · ${money(b.changeRequest.total)}</p></div>`
        : visitDates(b);
      status.innerHTML = `<strong>${sample ? "Sample · " : ""}${title}</strong>${dates}<p>${description}</p>
        ${checkout ? '<p data-checkout-balance>Loading recorded balance…</p>' : ""}
        <div class="confirmation-actions"><button class="ghost" data-keep>Keep reviewing</button><button class="${action === "decline" ? "danger" : "primary"}" data-confirm>${label}</button></div>`;
      status.querySelector("[data-keep]").onclick = () => {
        render();
        d.querySelector(`[data-action="${action}"]`)?.focus();
      };
      status.querySelector("[data-keep]").focus({preventScroll:true});
      d.scrollTop = 0;
      if (checkout) {
        const balance = status.querySelector("[data-checkout-balance]");
        balance.toggleAttribute("data-studio-progress", b.total != null);
        if (b.total == null) balance.textContent = "This booking has no agreed total yet.";
        else void call("getFinancialSummary", { id }).then(summary => {
          if (!balance.isConnected || working) return;
          balance.removeAttribute("data-studio-progress");
          balance.replaceChildren();
          for (const [name, amount] of [["Recorded payments", summary.paidPaise], ["Balance due", summary.balanceDuePaise]]) {
            const row = document.createElement("span");
            const value = document.createElement("strong");
            value.textContent = money(amount, 2);
            row.append(name + " ", value);
            balance.append(row);
          }
        }).catch(() => {
          balance.removeAttribute("data-studio-progress");
          if (balance.isConnected && !working)
            balance.textContent = "Balance preview unavailable. You can still confirm checkout.";
        });
      }
      status.querySelector("[data-confirm]").onclick = () => {
        const input = { id, action, expectedVersion: b.version, ...(checkout ? { earlyCheckout: true } : {}) };
        pending = { input, key: crypto.randomUUID() };
        void submit();
      };
    }
    async function submit(){
      if (working || !pending) return;
      const checkout = pending.input.action === "complete";
      const checkin = pending.input.action === "checkin";
      working = true;
      d.querySelectorAll("button").forEach(button => button.disabled = true);
      studioStatus(d.querySelector("[data-action-status]"), checkout ? "Checking out guest…" : checkin ? "Checking in guest…" : "Saving booking…", true);
      try {
        const updated = await api("booking-action", pending.input, pending.key);
        const attendanceStatus = checkout ? "completed" : checkin ? "checked_in" : null;
        if (attendanceStatus && updated?.status === attendanceStatus && updated.id === id) b = { ...b, ...updated };
        else await fetchBooking();
        pending = null;
        uncertain = false;
        working = false;
        render();
        d.querySelector("[data-action-status]").textContent = sample ? "Sample booking updated. No email sent." : checkout
          ? "Guest checked out. Payments and documents are available in Payments."
          : checkin ? "Guest checked in. Check Messages for delivery status."
          : "Booking updated. Check Messages for delivery status.";
        void Promise.resolve().then(() => onChanged(checkout ? "checkout" : checkin ? "checkin" : "overview")).catch(() => {});
      }
      catch (err) {
        working = false;
        if (accessChanged(err)) return denyBookingAccess();
        const definitive = err.status >= 400 && err.status < 500 || [
          "VERSION_CONFLICT", "INVALID_TRANSITION", "CAPACITY_EXCEEDED", "ROOM_UNAVAILABLE",
          "AVAILABILITY_CHANGED", "STAY_NOT_STARTED_OR_FINISHED", "QUOTE_NOT_ACCEPTED", "ROOM_TURNOVER_REQUIRED",
        ].includes(err.code);
        if (definitive) {
          pending = null;
          uncertain = false;
          try { await fetchBooking(); } catch (refreshError) {
            if (accessChanged(refreshError)) return denyBookingAccess();
          }
          render();
          if (checkin && b.status === "checked_in") {
            studioStatus(d.querySelector("[data-action-status]"), "This guest is already checked in.");
            return;
          }
          if (checkin && err.code === "ROOM_TURNOVER_REQUIRED") {
            offerReadiness(bookingActionErrors.ROOM_TURNOVER_REQUIRED);
            return;
          }
          const checkoutMessage = checkout && (b.status === "completed" ? "This guest is already checked out." : ({
            FINANCIAL_RECONCILIATION_REQUIRED: "The payment records need review before checkout can be saved. Open Payments or contact the retreat owner.",
            RECONCILIATION_REQUIRED: "This booking needs reconciliation before checkout can be saved. Contact the retreat owner.",
          })[err.code]);
          const startMessage = checkin && err.code === "STAY_NOT_STARTED_OR_FINISHED"
            && Number.isFinite(b.startsAt) && `Check-in opens on ${activityDate.format(b.startsAt)} at ${activityTime.format(b.startsAt)} IST.`;
          const message = checkoutMessage || startMessage || (Object.hasOwn(bookingActionErrors, err.code) && bookingActionErrors[err.code])
            || (err.status === 429 ? "Too many requests. Wait a moment before trying again."
              : checkin ? "Check-in was rejected. Reopen the booking to review its status. If it still fails, contact the retreat owner."
              : "The booking change was rejected. Reopen the booking to review its status. If it still fails, contact the retreat owner.");
          studioStatus(d.querySelector("[data-action-status]"), message + referenceHint(err));
        } else {
          uncertain = true;
          render();
        }
      }
    }
    try {
      await fetchBooking();
      if (!d.isConnected) return;
      render();
      if (initialSection === "checkout" && manager && b.status === "checked_in") confirmAction("complete");
      if (initialSection === "checkin" && manager && b.status === "confirmed"
          && d.querySelector('[data-action="checkin"]:not(:disabled)')) confirmAction("checkin");
    } catch (error) {
      if (!d.isConnected) return;
      if (accessChanged(error)) return denyBookingAccess();
      const message = error.status === 404
        ? "This booking is unavailable. Close these details and refresh the booking list."
        : "Booking details could not load. Close and reopen the booking to retry.";
      studioStatus(d.querySelector("[role=status]"), message + referenceHint(error));
    }
  }
