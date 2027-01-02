// The Studio's living farm: a day arc for the front desk and a rooted tree for Agent mode.
// Decorative scenes carry no guest data of their own. Every booking on the arc is also a
// row in Today's schedule, which stays the accessible and keyboard path.
const MINUTE = 60_000, DAY = 1440, IST = 330;
const DAWN = 360, DUSK = 1080, LAST = 1320;
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const ramp = (n, from, to) => clamp((n - from) / (to - from));

export const istMinutes = (at) =>
  (((Math.floor(at / MINUTE) + IST) % DAY) + DAY) % DAY;
// 06:00 to 22:00 across the arc. The sun hands over to the moon at 18:00,
// the same editorial schedule as the public site's atmosphere clock.
export const arcPosition = (minutes) => ramp(minutes, DAWN, LAST);
export function daylight(at) {
  const m = istMinutes(at);
  // Night falls in one step (the stylesheet softens it). A half-lit sky would sit
  // at a mid tone where neither dark nor light text is readable.
  const night = m < 345 || m >= 1100 ? 1 : 0;
  return {
    position: arcPosition(m),
    body: m < DAWN || m > LAST ? "none" : m < DUSK ? "sun" : "moon",
    gold: clamp(1 - Math.abs(m - (m < 720 ? 385 : 1065)) / 75),
    dusk: m < 720 ? 1 - ramp(m, 330, 400) : ramp(m, 1040, 1115),
    night,
    tone: night ? "night" : "day",
  };
}

const clockTime = (at) =>
  new Date(at).toLocaleTimeString("en-IN", {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata",
  });
const timed = (agenda) =>
  agenda.filter((item) => Number.isFinite(item.at)).sort((a, b) => a.at - b.at);

// The agenda holds only open visits, so a time already behind us is overdue.
export function nextVisit(agenda, now) {
  const [first, second] = timed(agenda);
  const sentence = (item) => {
    const late = item.at < now, time = clockTime(item.at);
    return item.guestName + (item.action === "departure"
      ? late ? " was due out at " : " checks out at "
      : late ? " was due at " : " arrives at ") + time;
  };
  if (!first)
    return {
      title: agenda.length ? "Today’s visits have no set times" : "No arrivals or departures left today",
      then: agenda.length ? "Open each one from the schedule." : "",
    };
  return { item: first, late: first.at < now, title: sentence(first), then: second ? (second.at < now ? "" : "Then ") + sentence(second) + "." : "" };
}

const TOUCH = 44;
/** Visits closer than a fingertip share one marker, so every marker stays tappable. */
export function arcMoments(agenda, now, width = 640) {
  const groups = [];
  for (const item of timed(agenda)) {
    const position = arcPosition(istMinutes(item.at)), last = groups.at(-1);
    if (last && (position - last.position) * width < TOUCH) last.items.push(item);
    else groups.push({ position, items: [item] });
  }
  return groups.map(({ position, items }) => {
    const from = clockTime(items[0].at), to = clockTime(items.at(-1).at);
    return {
      position, count: items.length, late: items[0].at < now, ids: items.map(({ id }) => id),
      label: items.length === 1 ? items[0].guestName.split(/\s+/)[0] : items.length + " visits",
      time: from === to ? from : from + "–" + to,
    };
  });
}
/** A busy day or a short screen gives its height to the schedule. */
export const compactStage = (visits, height) => visits >= 4 || height <= 820;

// Keep in step with .day-body and .day-moment in studio-living.css.
const height = (x) => 270 - 222 * Math.max(0, Math.sin(Math.PI * x)) ** 0.55;
// Sampled more finely near the horizon, where the curve is steepest.
const arc = Array.from({ length: 81 }, (_, i) => {
  const x = (1 - Math.cos((Math.PI * i) / 80)) / 2;
  return (i ? "L" : "M") + (x * 1000).toFixed(1) + " " + height(x).toFixed(1);
}).join("");
const arcLine = (cls) =>
  `<svg class="${cls}" viewBox="0 0 1000 300" preserveAspectRatio="none"><path d="${arc}"/></svg>`;

export function stageMarkup({ data, date, now, manager, escape: e, refresh }) {
  const next = nextVisit(data.agenda, now);
  const action = next.item && (manager
    ? next.item.action === "departure" ? "Check out" : "Check in"
    : "View booking");
  // Read once per render: browser toolbars must not resize the stage mid-scroll.
  const compact = compactStage(data.agenda.length, globalThis.innerHeight ?? 900);
  return `<section class="day-stage" data-day-stage${compact ? " data-compact" : ""}>
    <div class="day-sky" aria-hidden="true"><i class="sky-gold"></i><i class="sky-night"></i></div>
    <div class="day-copy">
      <p class="day-date">${e(date)}, <span data-day-clock>${e(clockTime(now))}</span> IST</p>
      <h1>${e(next.title)}</h1>
      ${next.then ? `<p data-day-then>${e(next.then)}</p>` : ""}
      ${action ? `<button type="button" class="day-action" data-agenda-id="${e(next.item.id)}" data-agenda-action="${e(next.item.action)}">${action}</button>` : ""}
    </div>
    <div class="day-scene" aria-hidden="true">
      <div class="day-arc">${arcLine("arc-path")}${arcLine("arc-path arc-spent")}<span class="day-body"></span></div>
      <div class="day-farm"><i class="farm-day" data-art></i><i class="farm-dusk" data-art></i>${'<b class="firefly"></b>'.repeat(7)}</div>
      <div class="day-arc" data-moments></div>
    </div>
    ${refresh}
  </section>`;
}

const reduced = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;

/** Light the stage for the clock. `arrive` runs the sun up from dawn; `agenda` refreshes the wording as visits fall due. */
export function lightStage(root, now, { arrive = false, agenda } = {}) {
  const stage = root.querySelector("[data-day-stage]");
  if (!stage) return;
  const light = daylight(now), minutes = istMinutes(now);
  stage.dataset.tone = light.tone;
  // Fetch the evening farm only when evening is near. The sky never waits for it.
  stage.toggleAttribute("data-evening", minutes >= 1000 || minutes < 420);
  loadArt(stage);
  const apply = () => {
    for (const key of ["position", "gold", "dusk", "night"])
      stage.style.setProperty("--" + key, light[key].toFixed(4));
    stage.dataset.body = light.body;
  };
  stage.querySelector("[data-day-clock]").textContent = clockTime(now);
  if (agenda) {
    const next = nextVisit(agenda, now), then = stage.querySelector("[data-day-then]");
    stage.querySelector("h1").textContent = next.title;
    if (then) then.textContent = next.then;
    placeVisits(root, agenda, now);
  }
  if (arrive && !reduced() && light.body !== "none") {
    // Paint dawn first; the registered property then carries the sun along the arc.
    stage.dataset.arriving = "";
    stage.style.setProperty("--position", "0");
    stage.dataset.body = light.body;
    requestAnimationFrame(() => requestAnimationFrame(apply));
    setTimeout(() => delete stage.dataset.arriving, 2200);
  } else apply();
}

/**
 * Decorative art fades in once decoded. Its space is reserved, so a slow, failed or
 * skipped image changes nothing else. The URL stays in CSS, where the build rewrites it.
 */
export function loadArt(root) {
  if (globalThis.navigator?.connection?.saveData || !globalThis.Image?.prototype?.decode) return;
  root.querySelectorAll("[data-art]:not([data-ready])").forEach((el) => {
    // Reading a custom property does not fetch the file. Apply it as a
    // background only after decode, and never retry on every clock tick.
    const src = getComputedStyle(el).getPropertyValue("--studio-art").trim().match(/^url\(["']?([^"')]+)["']?\)$/)?.[1];
    if (!src || el.hasAttribute("data-requested")) return;
    el.setAttribute("data-requested", "");
    const image = new Image();
    image.src = src;
    image.decode().then(() => el.setAttribute("data-ready", ""), () => {});
  });
}

/** Draw the markers for the current width, then label as many as fit. */
export function placeVisits(root, agenda, now) {
  const layer = root.querySelector("[data-moments]");
  if (!layer) return;
  const document = layer.ownerDocument;
  const rows = [...root.querySelectorAll(".agenda-row")];
  const next = nextVisit(agenda, now).item?.id;
  const moments = arcMoments(agenda, now, layer.clientWidth || undefined);
  for (const row of rows) row.removeAttribute("data-lit");
  layer.replaceChildren(...moments.map((m) => {
    const marker = document.createElement("button"), dot = document.createElement("b"),
      label = document.createElement("span"), time = document.createElement("time");
    marker.type = "button";
    marker.tabIndex = -1;
    marker.className = "day-moment" + (m.late ? " late" : "");
    marker.style.setProperty("--at", m.position.toFixed(4));
    marker.toggleAttribute("data-next", m.ids.includes(next));
    if (m.count > 1) dot.textContent = m.count;
    time.textContent = m.time;
    label.append(m.label + " ", time);
    marker.append(dot, label);
    const mine = rows.filter((row) => m.ids.includes(row.querySelector("[data-agenda-id]")?.dataset.agendaId));
    const lit = (on) => {
      marker.toggleAttribute("data-lit", on);
      mine.forEach((row) => row.toggleAttribute("data-lit", on));
    };
    marker.onpointerenter = () => lit(true);
    marker.onpointerleave = () => lit(false);
    marker.onclick = () => {
      mine[0]?.scrollIntoView?.({ block: "center", behavior: reduced() ? "auto" : "smooth" });
      lit(true);
      setTimeout(() => lit(false), 1600);
    };
    mine.forEach((row) => {
      row.onpointerenter = () => marker.toggleAttribute("data-lit", true);
      row.onpointerleave = () => marker.toggleAttribute("data-lit", false);
    });
    return marker;
  }));
  labelVisits(layer);
}

// The next visit chooses first. A label that fits nowhere stays quiet until its marker
// is touched; the schedule below always lists it in full.
function labelVisits(layer) {
  const scene = layer.parentElement.getBoundingClientRect();
  if (!scene.width) return;
  const markers = [...layer.children];
  const taken = markers.map((m) => m.firstChild.getBoundingClientRect());
  const clash = (a, b) => a.left < b.right + 4 && a.right > b.left - 4 && a.top < b.bottom + 3 && a.bottom > b.top - 3;
  for (const marker of markers.sort((a, b) => b.hasAttribute("data-next") - a.hasAttribute("data-next"))) {
    const label = marker.lastChild, own = marker.firstChild.getBoundingClientRect();
    const side = ["up", "left", "right"].find((name) => {
      marker.dataset.side = name;
      const box = label.getBoundingClientRect();
      return box.left >= scene.left + 4 && box.right <= scene.right - 4 && box.top >= scene.top + 2 &&
        !taken.some((other) => (other.left !== own.left || other.top !== own.top) && clash(box, other));
    });
    if (side) taken.push(label.getBoundingClientRect());
    else marker.dataset.side = "quiet";
  }
}

/** Reflow markers when the scene's width changes. */
export function watchVisits(root, redraw) {
  const layer = root.querySelector("[data-moments]");
  if (!layer || !globalThis.ResizeObserver) return;
  let width = layer.clientWidth;
  const watch = new ResizeObserver(() => {
    if (!layer.isConnected) return watch.disconnect();
    if (layer.clientWidth !== width) { width = layer.clientWidth; redraw(); }
  });
  watch.observe(layer);
}

/** Roll only the queue totals that changed since the last read. */
export function rollCounts(root, before) {
  const after = {};
  root.querySelectorAll("[data-queue] > strong").forEach((el) => {
    const id = el.parentElement.dataset.queue, value = Number(el.textContent);
    after[id] = value;
    if (!before || before[id] === value || reduced() || !el.animate) return;
    const from = value > before[id] ? "60%" : "-60%";
    el.animate([{ transform: `translateY(${from})`, opacity: 0 }, { transform: "none", opacity: 1 }],
      { duration: 320, easing: "cubic-bezier(.23,1,.32,1)" });
  });
  return after;
}

// Agent mode. Each root is a set of reads the agent can really make.
export const agentRoots = ({ manager, identityEnabled }) => [
  ["Visits", ["Arrivals today", "In house", "Departures today", "Review requests"]],
  ...(manager ? [["Guests", ["Find guest", "Loyalty points", ...(identityEnabled ? ["Upload ID"] : [])]]] : []),
  ["The farm", ["Room status", "Daily report"]],
];
const rootFor = {
  list: "Visits", visits: "Visits", action: "Visits", new: "Visits",
  guest: "Guests", credits: "Guests",
  rooms: "The farm", report: "The farm", summary: "The farm", payments: "The farm",
};
export const rootsMarkup = (roots) => `<div class="agent-roots">
  <i class="tree-roots" data-art aria-hidden="true"></i>
  <svg class="root-lines" aria-hidden="true">${roots.map(([name]) => `<g data-root-line="${name}"><path/><path/><path class="sap"/></g>`).join("")}</svg>
  <div class="root-groups">${roots.map(([name, asks]) => `<div role="group" aria-label="${name}" data-root="${name}"><strong>${name}</strong>${asks.map((ask) => `<button type="button" data-ask="${ask}">${ask}</button>`).join("")}</div>`).join("")}</div>
  <div class="agent-starters"></div>
</div>`;

export function growRoots(target) {
  const panel = target.querySelector(".agent-roots");
  const lines = [...panel.querySelectorAll("[data-root-line]")];
  const groups = [...panel.querySelectorAll("[data-root]")];
  function draw() {
    const box = panel.getBoundingClientRect();
    if (!box.width) return;
    const start = box.width / 2;
    lines.forEach((line, i) => {
      const spot = groups[i].getBoundingClientRect();
      const x = spot.left + spot.width / 2 - box.left, y = spot.top - box.top - 5;
      const lean = (i - (lines.length - 1) / 2) * 16;
      const main = `M${start + lean} 0C${start + lean * 1.4} ${y * 0.62} ${x - (x - start) * 0.12} ${y * 0.28} ${x} ${y}`;
      const side = x < start - 9 ? -1 : 1, mx = start + (x - start) * 0.62;
      const [path, hair, sap] = line.children;
      path.setAttribute("d", main);
      sap.setAttribute("d", main);
      hair.setAttribute("d", `M${mx} ${y * 0.47}q${side * 24} ${y * 0.05} ${side * 38} ${y * 0.36}`);
      for (const p of line.children) p.setAttribute("pathLength", "1");
    });
  }
  draw();
  loadArt(target);
  if (globalThis.ResizeObserver) {
    const watch = new ResizeObserver(() => target.isConnected ? draw() : watch.disconnect());
    watch.observe(panel);
  }
  const light = (names) => {
    for (const el of [...lines, ...groups])
      el.toggleAttribute("data-lit", names.has(el.dataset.rootLine || el.dataset.root));
  };
  let preview = new Set();
  groups.forEach((group) => {
    group.onpointerenter = () => light(new Set([group.dataset.root]));
    group.onpointerleave = () => light(preview);
  });
  return {
    draw,
    /** Show which roots a typed request will draw on, before it is sent. */
    foresee(tasks) {
      preview = new Set(tasks.map((task) => rootFor[task.kind]));
      light(preview);
    },
    /** Send the tree off as the conversation opens. Nothing waits for it. */
    leave(tasks) {
      if (reduced() || !target.animate || !target.ownerDocument.documentElement.hasAttribute("data-studio-pointer")) return;
      this.foresee(tasks);
      const home = target.getBoundingClientRect();
      for (const [selector, end] of [
        [".tree-crown", { transform: "translateY(-46px) scale(.82)", opacity: 0 }],
        [".tree-roots", { transform: "translateY(26px)", opacity: 0 }],
        [".root-lines", { opacity: 0 }],
      ]) {
        const el = target.querySelector(selector), at = el.getBoundingClientRect();
        if (!at.width) continue;
        const ghost = el.cloneNode(true);
        ghost.setAttribute("data-leaving", "");
        ghost.style.cssText = `position:absolute;margin:0;left:${at.left - home.left}px;top:${at.top - home.top}px;width:${at.width}px;height:${at.height}px;pointer-events:none`;
        target.append(ghost);
        ghost.animate([{ transform: "none", opacity: 1 }, end], { duration: 300, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" })
          .finished.then(() => ghost.remove(), () => ghost.remove());
      }
    },
  };
}
