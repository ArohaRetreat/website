import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { mountAgent } from "../website/host-agent/agent.mjs";
import { parse, plan } from "../website/host-agent/planner.mjs";
import { markdown, response } from "../website/host-agent/render.mjs";
import { mountStudioDashboard } from "../website/studio-views.mjs";

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
const sample = {
  id: "b",
  reference: "AR-EXAMPLE",
  guestName: "<img src=x onerror=alert(1)>",
  status: "checked_in",
  kind: "day",
  arrival: "2026-12-29",
  departure: "2026-12-30",
};
const metrics = {
  today: "2026-12-29",
  requests: 3,
  arrivals: 0,
  inHouse: 2,
  departures: 1,
  agenda: [{ ...sample, action: "departure" }],
  paymentTrend: [
    { date: "2026-12-28", netPaise: -20300 },
    { date: "2026-12-29", netPaise: 120000 },
  ],
  balanceDuePaise: null,
};
function setup(overrides = {}) {
  const dom = new JSDOM("<main></main>", { url: "https://test.invalid/" });
  globalThis.document = dom.window.document;
  const root = document.querySelector("main");
  const logs = [],
    panels = [];
  async function request(op, input) {
    logs.push([op, input]);
    switch (op) {
      case "getStudioDashboard":
        return metrics;
      case "searchHostReservations":
      case "listCustomerReservations":
        return { items: [sample] };
      case "reservation-detail":
        return sample;
      case "lookupCustomers":
        return {
          items: [
            { id: "c", name: "Test One", email: "test1@example.invalid" },
            { id: "d", name: "Test Two", email: "test2@example.invalid" },
          ],
        };
      case "getStudioGuest":
        return {
          name: "Test Two",
          creditsAvailable: 4,
          completedVisits: 1,
          nightsComplete: false,
        };
      case "state":
        return {
          actor: { role: "host", id: "h" },
          units: [
            { name: "One", active: true, ready: false },
            { name: "Two", active: false },
          ],
        };
      default:
        throw Error(op);
    }
  }
  mountAgent(root, {
    manager: true,
    identity: "h",
    identityEnabled: true,
    api: request,
    call: request,
    openBooking: (...args) => panels.push(args),
    ...overrides,
  });
  const ask = async (text) => {
    root.querySelector("textarea").value = text;
    root.querySelector("form").requestSubmit();
    await pause();
  };
  const click = async (text) => {
    const btn = [...root.querySelectorAll("[role=log] button:enabled")].find(
      (b) => b.textContent.startsWith(text),
    );
    assert.ok(btn, text + " missing. " + root.textContent.slice(-300));
    btn.click();
    await pause();
  };
  return { ask, click, logs, panels, root };
}
afterEach(() => {
  globalThis.document?.defaultView.close();
  delete globalThis.document;
});
test("English planning handles explicit targets and refuses conflicting or oversized plans", () => {
  setup();
  assert.equal(parse("Check Sam out").query, "Sam");
  assert.equal(parse("what are Mira’s loyalty points?").query, "Mira");
  assert.equal(parse("Don't check out AR-EXAMPLE").kind, "clarify");
  assert.equal(parse("Check in AR-A and AR-B").kind, "clarify");
  assert.equal(parse("check in and check out").kind, "clarify");
  assert.equal(parse("arrivals tomorrow").kind, "period");
  assert.equal(plan("a then b then c then d then e")[0].kind, "clarify");
});
test("desk counts open the right queues and a departure opens checkout without a payment detour", async () => {
  const { root, panels } = setup();
  await mountStudioDashboard(root, {
    call: async () => metrics,
    manager: true,
    openBooking: (...args) => panels.push(args),
  });
  assert.match(root.querySelector('[data-queue="in_house"]').textContent, /2/);
  root.querySelector("[data-agenda-id]").click();
  assert.equal(panels[0][2], "checkout");
  assert.equal(root.querySelector("img"), null);
});
test("review a numbered match and continue a plan through the existing booking confirmation", async () => {
  const { ask, click, logs, panels, root } = setup();
  await ask("Show departures then check out");
  assert.deepEqual(logs[0], [
    "searchHostReservations",
    { view: "departures", limit: 8 },
  ]);
  await ask("1");
  assert.equal(root.querySelector("img"), null);
  assert.match(root.textContent, /Review needed/);
  assert.equal(panels.length, 0);
  await click("Review checkout");
  assert.equal(panels[0][0], "b");
  assert.equal(panels[0][2], "checkout");
  assert.equal(
    logs.some(([op]) => op === "booking-action"),
    false,
  );
  panels[0][3]();
  await click("Refresh AR-EXAMPLE");
  assert.equal(logs.at(-1)[0], "reservation-detail");
});
test("disambiguation, loyalty and visit history are bound to the chosen customer", async () => {
  const { ask, click, logs, root } = setup();
  await ask("Loyalty points");
  await ask("Test");
  assert.deepEqual(logs, [
    ["lookupCustomers", { mode: "name", search: "Test", limit: 6 }],
  ]);
  await ask("8");
  assert.equal(logs.length, 1);
  await ask("2");
  assert.deepEqual(logs[1], ["getStudioGuest", { id: "d" }]);
  assert.match(root.textContent, /Loyalty credits4/);
  await click("Show bookings");
  assert.deepEqual(logs.at(-1), [
    "listCustomerReservations",
    { id: "d", limit: 8 },
  ]);
});
test("read-only hosts cannot open manager tools or see payment totals", async () => {
  const { ask, logs, root } = setup({ manager: false });
  for (const q of [
    "check in AR-EXAMPLE",
    "check out",
    "upload ID",
    "find guest",
    "credits",
    "new booking",
    "approve AR-EXAMPLE",
    "payments",
  ])
    await ask(q);
  assert.equal(logs.length, 0);
  await ask("AR-EXAMPLE");
  assert.equal(root.querySelectorAll(".agent-chip:enabled").length, 1);
  await ask("daily report");
  assert.equal(root.querySelector(".agent-line"), null);
  assert.doesNotMatch(root.textContent, /On-site balance/);
});
test("ID selection uses a protected panel only in the enabled environment", async () => {
  const { ask, click, logs, panels } = setup();
  await ask("Upload ID");
  await ask("AR-example");
  await click("Upload or review ID");
  assert.equal(panels[0][2], "identity");
  assert.deepEqual(
    logs.map(([op]) => op),
    ["searchHostReservations", "reservation-detail"],
  );
});
test("disabled identity never attempts an upload or a search", async () => {
  const { ask, logs, root } = setup({ identityEnabled: false });
  await ask("Upload ID for AR-example");
  assert.match(root.textContent, /unavailable in this environment/);
  assert.equal(logs.length, 0);
});
test("render templates and untrusted terms without interpreting HTML, links or commands", async () => {
  const { ask, root, logs } = setup();
  const rendered = markdown(
    "## Test\n- **Hello**\n- *note* `sample` <img src=x> [link](javascript:bad())",
  );
  assert.equal(rendered.querySelectorAll("li").length, 2);
  assert.equal(rendered.querySelector("code").textContent, "sample");
  assert.equal(rendered.querySelector("a,img"), null);
  await ask("<svg onload=alert(1)>");
  assert.equal(root.querySelector("[onload]"), null);
  assert.equal(logs.length, 0);
});
test("reports include accessible values, signed payment history and room readiness", async () => {
  const { ask, root, logs } = setup();
  await ask("daily report");
  assert.equal(root.querySelectorAll(".agent-bar").length, 4);
  assert.equal(root.querySelectorAll("polyline").length, 2);
  assert.match(root.textContent, /997\.00/);
  await ask("room status");
  assert.match(root.textContent, /Needs cleaning/);
  assert.match(root.textContent, /Closed/);
  assert.equal(logs.length, 2);
});
test("clearing the chat discards late responses and pending context", async () => {
  let release;
  const { ask, root } = setup({
    call: () => new Promise((r) => (release = r)),
  });
  await ask("departures");
  root.querySelector("[data-reset]").click();
  release({ items: [sample] });
  await pause();
  assert.equal(root.querySelector("[role=log]").textContent, "");
  assert.equal(root.querySelector("textarea").value, "");
});
test("access revocation erases old records and stops the plan", async () => {
  const { ask, root } = setup({
    api: async () => {
      throw Object.assign(Error("private details"), { status: 403 });
    },
  });
  await ask("departures");
  await ask("1");
  assert.doesNotMatch(root.textContent, /AR-EXAMPLE|private details/);
  assert.match(root.textContent, /Access changed/);
});

test("page turns keep the filter, pass the cursor and require a new choice", async () => {
  const seen = [];
  const { ask, click, root } = setup({
    call: async (op, input) => {
      seen.push(input);
      return {
        items: [sample],
        nextCursor: input.cursor ? null : "server-cursor",
      };
    },
  });
  await ask("confirmed bookings");
  await click("Next page");
  assert.deepEqual(seen, [
    { view: "all", status: "confirmed", limit: 8 },
    { view: "all", status: "confirmed", limit: 8, cursor: "server-cursor" },
  ]);
  assert.equal(root.querySelectorAll(".agent-choice:enabled").length, 1);
});
test("an all-time report uses aggregate counts, never the current page", async () => {
  const { ask, root } = setup({
    call: async (op) => {
      assert.equal(op, "getHostBookingSummary");
      return {
        pendingReview: 2,
        confirmed: 1,
        checkedIn: 1,
        completed: 780,
        cancelled: 5,
        declined: 3,
        expired: 0,
        noShow: 0,
      };
    },
  });
  await ask("booking summary by status");
  assert.equal(root.querySelectorAll(".agent-bar").length, 8);
  assert.match(root.textContent, /Completed780/);
  assert.match(root.textContent, /Download CSV/);
});
test("a rate limit stops the chain and suppresses error details", async () => {
  const { ask, root } = setup({
    call: async () => {
      throw Object.assign(Error("private"), { status: 429 });
    },
  });
  await ask("show arrivals then check in");
  assert.match(root.textContent, /Too many requests/);
  assert.doesNotMatch(root.textContent, /private|Continue ·/);
});
test("update requests open an exact booking for review without sending a mutation", async () => {
  const { ask, click, logs, panels } = setup();
  await ask("update booking AR-example");
  await click("Review changes");
  assert.equal(panels[0][2], "overview");
  assert.deepEqual(logs, [
    [
      "searchHostReservations",
      { view: "all", reference: "AR-EXAMPLE", limit: 8 },
    ],
    ["reservation-detail", { id: "b" }],
  ]);
  panels[0][4]();
  assert.equal(document.querySelector("[role=log]").textContent, "");
});

test("the chat home exposes tasks on demand and clears the thread on New chat", async () => {
  const { root, logs } = setup({ firstName: "<b>Demo</b>" });
  assert.equal(root.querySelector("h1").textContent, "Hello, <b>Demo</b>");
  assert.equal(root.querySelector("h1 b"), null);
  const menu = root.querySelector(".agent-tool-list");
  assert.ok(menu.hidden);
  root.querySelector("[data-tasks]").click();
  assert.equal(menu.hidden, false);
  assert.equal(
    root.querySelector("[data-tasks]").getAttribute("aria-pressed"),
    "true",
  );
  menu.querySelector('[data-ask="Arrivals today"]').click();
  await pause();
  assert.deepEqual(logs[0], [
    "searchHostReservations",
    { view: "arrivals", limit: 8 },
  ]);
  assert.ok(root.classList.contains("has-chat"));
  assert.ok(menu.hidden);
  root.querySelector("[data-reset]").click();
  assert.equal(root.classList.contains("has-chat"), false);
  assert.equal(root.querySelector("[role=log]").childNodes.length, 0);
});

test("independent reads run in order with named skills, safe outcomes and no Continue click", async () => {
  const { ask, logs, root } = setup();
  await ask("Room status and daily report");
  assert.deepEqual(
    logs.map(([op]) => op),
    ["state", "getStudioDashboard"],
  );
  const activity = root.querySelector(".agent-activity");
  assert.ok(activity.open);
  assert.equal(activity.querySelectorAll('[data-state="done"]').length, 2);
  assert.match(activity.textContent, /Reservations · 0 of 2 ready/);
  assert.match(activity.textContent, /Reports · Today in India/);
  assert.doesNotMatch(
    activity.textContent,
    /AR-EXAMPLE|Test Two|state|getStudioDashboard/,
  );
  assert.equal(root.querySelectorAll(".agent-result").length, 2);
  assert.equal(root.querySelectorAll(".agent-line details tr").length, 2);
  assert.equal(root.querySelectorAll(".negative").length, 1);
});
test("selection resumes the right guest's history, then prepares only the chosen booking", async () => {
  const { ask, logs, root, panels, click } = setup();
  await ask("Loyalty points for Test then show their bookings then check out");
  assert.equal(logs.length, 1);
  assert.match(
    root.querySelector(".agent-activity").textContent,
    /Next · Find this guest’s bookings → Review checkout/,
  );
  await click("2.");
  assert.deepEqual(logs.slice(1), [
    ["getStudioGuest", { id: "d" }],
    ["listCustomerReservations", { id: "d", limit: 8 }],
  ]);
  assert.equal(root.querySelectorAll(".agent-choice:enabled").length, 1);
  assert.equal(root.querySelectorAll(".agent-chip:enabled").length, 0);
  await ask("1");
  assert.deepEqual(logs.at(-1), ["reservation-detail", { id: "b" }]);
  assert.equal(logs.length, 4);
  assert.equal(panels.length, 0);
  await click("Review checkout");
  assert.equal(panels[0][2], "checkout");
});
test("review pauses the remaining plan and opening the panel does not imply success", async () => {
  const { ask, click, logs, panels, root } = setup();
  await ask("Check out AR-example then room status");
  await click("Review checkout");
  assert.equal(logs.length, 2);
  assert.doesNotMatch(root.textContent, /Booking updated/);
  panels[0][3]("payments");
  assert.doesNotMatch(root.textContent, /Continue ·/);
  panels[0][3]("checkout");
  assert.match(root.textContent, /Guest checked out/);
  assert.equal(logs.length, 2);
  await click("Continue · Check room readiness");
  assert.equal(logs.at(-1)[0], "state");
});
test("activity shows real pending reads, and a reset prevents the next step", async () => {
  const request = Promise.withResolvers();
  const { ask, root, logs } = setup({ api: () => request.promise });
  await ask("room status then daily report");
  assert.equal(root.querySelector('[aria-busy=true] .hrudhi-byline strong').textContent, "Hrudhi");
  assert.match(
    root.querySelector(".agent-activity [data-state=working]").textContent,
    /Check room readiness/,
  );
  assert.equal(logs.length, 0);
  root.querySelector("[data-reset]").click();
  request.resolve({ actor: { role: "host", id: "h" }, units: [] });
  await pause();
  assert.equal(logs.length, 0);
  assert.equal(root.querySelector("[role=log]").childNodes.length, 0);
});
test("an interrupted second step stops later reads and exposes no error payload", async () => {
  const { ask, root, logs } = setup({
    call: async () => {
      throw Error("sensitive");
    },
  });
  await ask("Room status then daily report then room status");
  assert.equal(logs.length, 1);
  assert.equal(
    root.querySelectorAll(".agent-activity [data-state=failed]").length,
    1,
  );
  assert.match(root.textContent, /Stopped/);
  assert.doesNotMatch(root.textContent, /sensitive/);
});
test("a new request discards an unfinished guest selection and role or feature gates halt a chain", async () => {
  const { ask, root, logs } = setup({ identityEnabled: false });
  await ask("Find guest Test then daily report");
  await ask("Room status then upload ID then daily report");
  assert.deepEqual(
    logs.map(([op]) => op),
    ["lookupCustomers", "state"],
  );
  assert.match(root.textContent, /unavailable in this environment/);
  assert.equal(root.querySelectorAll(".agent-choice:enabled").length, 0);
});
test("authored Markdown separates lists, quotes and code without executing markup", () => {
  setup();
  const rendered = markdown(
    "## Example\n1. **One**\n2. Two\n\n- Next\n> `safe` <script>bad()</script>",
  );
  assert.equal(rendered.querySelectorAll("ol > li").length, 2);
  assert.equal(rendered.querySelectorAll("ul > li").length, 1);
  assert.equal(rendered.querySelector("blockquote code").textContent, "safe");
  assert.equal(rendered.querySelector("script"), null);
});

test("an operational queue can stay selectable across an independent read before checkout", async () => {
  const { ask, logs, root, panels } = setup();
  await ask("Departures then room status then check out");
  assert.deepEqual(
    logs.map(([name]) => name),
    ["searchHostReservations", "state"],
  );
  await ask("1");
  assert.equal(logs.at(-1)[0], "reservation-detail");
  assert.match(root.textContent, /Review checkout in Studio/);
  assert.equal(panels.length, 0);
});

test("Studio Forest follows the public site palette across the desk and Agent", async () => {
  const [site, booking, controls, desk] = await Promise.all(
    ["site", "booking", "studio-controls", "frontdesk"].map((name) =>
      readFile(new URL("../website/" + name + ".css", import.meta.url), "utf8"),
    ),
  );
  const color = (name) => {
    const token = site.match(new RegExp("--" + name + ":\\s*(#[0-9a-f]+)", "i"));
    assert.ok(token, "Missing site colour " + name);
    return token[1];
  };
  const forest = controls.match(/\[data-studio-palette=forest\]\s*{([^}]*)}/)?.[1];
  assert.ok(forest);
  assert.ok(booking.includes("--forest: " + color("forest")));
  assert.match(forest, /--md-primary:\s*light-dark\(var\(--forest\),/);
  for (const [studio, publicName] of [
    ["md-surface", "ivory"],
    ["studio-leaf", "leaf"],
    ["studio-bronze", "bronze"],
  ]) {
    assert.ok(forest.includes("--" + studio + ": light-dark(" + color(publicName) + ","), studio);
  }
  assert.match(desk, /--canvas:\s*var\(--md-surface\)/);
});

test("the desk refreshes once at midnight IST and drops clocks from replaced views", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { root } = setup();
  let now = Date.parse("2026-12-29T23:59:30+05:30");
  let calls = 0;
  const options = {
    clock: () => now,
    call: async () => ({ ...metrics, today: ++calls < 3 ? "2026-12-29" : "2026-12-30" }),
    manager: false,
  };
  await mountStudioDashboard(root, options);
  await mountStudioDashboard(root, options);
  now += 60_000;
  t.mock.timers.tick(60_000);
  await pause();
  assert.equal(calls, 3);
  assert.match(root.querySelector(".day-date").textContent, /30 December.*00:00/);
  now += 60_000;
  t.mock.timers.tick(60_000);
  assert.equal(root.querySelector("[data-day-clock]").textContent, "00:01");
  assert.equal(calls, 3);
  root.remove();
  now += 86_400_000;
  t.mock.timers.tick(60_000);
  assert.equal(calls, 3);
});

test("the lead visit respects role and action, and sample time stays fixed", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { root, panels } = setup();
  const at = Date.parse("2026-12-29T11:00:00+05:30");
  for (const [manager, action, expected] of [
    [false, "departure", "overview"],
    [true, "departure", "checkout"],
    [true, "arrival", "checkin"],
  ]) {
    await mountStudioDashboard(root, {
      manager, sample: true, asOf: at,
      call: async () => ({ ...metrics, agenda: [{ ...sample, action, at }] }),
      openBooking: (...args) => panels.push(args),
    });
    t.mock.timers.tick(60_000);
    assert.equal(root.querySelector("[data-day-clock]").textContent, "11:00");
    assert.equal(root.querySelector("img"), null);
    root.querySelector(".day-action").click();
    const [id, , section] = panels.at(-1);
    assert.deepEqual([id, section], [sample.id, expected]);
  }
});

test("root highlights are local, respect access and clear with the prompt", () => {
  const { root, logs } = setup({ manager: false });
  assert.equal(root.querySelector('[data-root="Guests"]'), null);
  const textarea = root.querySelector("textarea");
  const type = (text) => {
    textarea.value = text;
    textarea.dispatchEvent(new document.defaultView.Event("input"));
  };
  type("Show arrivals then room status");
  assert.deepEqual([...root.querySelectorAll("[data-root][data-lit]")].map(el => el.dataset.root), ["Visits", "The farm"]);
  type("");
  assert.equal(root.querySelector("[data-root][data-lit]"), null);
  assert.equal(logs.length, 0);
});

test("Hrudhi identifies instant replies and slow results without stale busy states", async () => {
  const request = Promise.withResolvers();
  const { root, ask } = setup({ call: () => request.promise });
  await ask("help");
  assert.equal(root.querySelector(".hrudhi-byline strong").textContent, "Hrudhi");
  assert.equal(root.querySelector("[aria-busy=true]"), null);
  await ask("daily report");
  const pending = root.querySelector(".agent-answer[aria-busy=true]");
  assert.ok(pending.querySelector(".hrudhi-pulse"));
  request.resolve(metrics);
  await pause();
  assert.equal(pending.querySelectorAll(".hrudhi-byline").length, 1);
  assert.equal(pending.hasAttribute("aria-busy"), false);
  assert.ok(pending.querySelector(".agent-result"));
});

test("Hrudhi follows outstanding parallel reads and marks an unfinished step on failure", () => {
  const { root } = setup();
  const { activity } = response(root.querySelector("[role=log]"));
  activity.start("Guests", "Read history");
  const done = activity.start("Reservations", "Find visits");
  done("Complete");
  assert.match(root.querySelector("summary").textContent, /Read history/);
  activity.finish("Stopped", []);
  assert.equal(root.querySelectorAll("li[data-state=done]").length, 1);
  assert.equal(root.querySelectorAll("li[data-state=failed]").length, 1);
  assert.equal(root.querySelector("[aria-busy=true],li[data-state=working]"), null);
});

test("dashboard reserves space on initial load and clears feedback on failure", async () => {
  const { root } = setup();
  const request = Promise.withResolvers();
  const load = mountStudioDashboard(root, { call: () => request.promise, manager: true });
  assert.ok(root.querySelector('[role=status][data-studio-progress] [aria-hidden=true][data-layout=desk]'));
  request.reject(Error("private"));
  await load;
  assert.equal(root.querySelector(".studio-skeleton,[data-studio-progress]"), null);
  assert.match(root.textContent, /could not load/);
  assert.doesNotMatch(root.textContent, /private/);
});
