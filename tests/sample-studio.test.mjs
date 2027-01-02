import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { sampleData } from "../website/testing/sample-data.mjs";
import { startSamples } from "../website/testing/sample-studio.mjs";
import { initialState, mutate } from "../functions/booking/domain.mjs";

const now = Date.parse("2026-12-31T21:15:00Z");
test("sample visits follow the India date and isolate sessions, reads and filters", async () => {
  const { call } = sampleData(true, now);
  const report = await call("getStudioDashboard");
  assert.equal(report.today, "2027-01-01");
  assert.deepEqual(
    [report.arrivals, report.inHouse, report.departures, report.requests],
    [1, 2, 1, 2],
  );
  assert.equal(report.paymentTrend.length, 7);
  assert.ok(report.paymentTrend.some((d) => d.netPaise < 0));
  const { items } = await call("lookupCustomers", {
    mode: "name",
    search: "Mira",
  });
  assert.equal(items.length, 2);
  const { id } = items[0];
  const history = await call("listCustomerReservations", { id });
  assert.equal(history.items.length, 2);
  assert.ok(history.items.every((b) => b.customerId === id));
  const profile = await call("getStudioGuest", { id });
  assert.equal(profile.creditsAvailable, 2);
  assert.equal(profile.recordedNights, 2);
  history.items[0].status = "completed";
  assert.equal((await call("getStudioDashboard")).arrivals, 1);
});
test("sample attendance matches the domain for the two scheduled cases and never clears a balance", async () => {
  const { api, call, asOf } = sampleData(true, now);
  const state = initialState();
  const { actor, units } = await api("state");
  state.units = units;
  state.bookings = (await call("searchHostReservations")).items;
  for (const [view, action] of [
    ["arrivals", "checkin"],
    ["departures", "complete"],
  ]) {
    const row = (await call("searchHostReservations", { view })).items[0];
    const cmd = {
      id: row.id,
      action,
      expectedVersion: row.version,
      ...(action === "complete" ? { earlyCheckout: true } : {}),
    };
    const expected = mutate(state, actor, "booking-action", cmd, asOf);
    const actual = await api("booking-action", cmd);
    assert.equal(actual.status, expected.status);
    assert.equal(actual.version, expected.version);
    await assert.rejects(api("booking-action", cmd), {
      code: "VERSION_CONFLICT",
    });
    assert.equal(
      (await call("getFinancialSummary", { id: row.id })).balanceDuePaise,
      row.balance,
    );
    assert.deepEqual(
      (await api("state")).units.map((u) => u.ready),
      state.units.map((u) => u.ready),
    );
  }
  assert.equal((await call("getStudioDashboard")).departures, 0);
  assert.equal(
    (await sampleData(true, now).call("getStudioDashboard")).departures,
    1,
  );
});
test("viewer samples withhold private tools and sample sessions deny unsupported effects", async () => {
  const { call } = sampleData(false, now);
  const dashboard = await call("getStudioDashboard");
  assert.equal(dashboard.paymentTrend, undefined);
  for (const op of [
    "booking-action",
    "getStudioGuest",
    "lookupCustomers",
    "getFinancialSummary",
  ])
    await assert.rejects(call(op, {}), { status: 403 });
  for (const op of [
    "guest-identity/upload",
    "create",
    "sendEmail",
    "booking-action",
  ])
    await assert.rejects(
      sampleData(true, now).api(op, { id: "outside-sample" }),
      { status: 403 },
    );
});
test("sample navigation stays separate from live controls and can reset and exit", async (t) => {
  const dom = new JSDOM("<main></main>");
  globalThis.document = dom.window.document;
  t.after(() => {
    dom.window.close();
    delete globalThis.document;
  });
  const find = (s) => document.querySelector(s);
  let live = 0,
    exit = 0;
  document.body.onclick = () => live++;
  startSamples(find("main"), false, () => exit++);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(find('[data-queue="review"]'));
  assert.equal(find("[data-new-booking]"), null);
  const picker = find("[data-sample-page]");
  assert.ok(picker);
  for (const key of ["payments", "guests", "feedback"])
    assert.equal(picker.querySelector('[value="' + key + '"]'), null);
  picker.value = "reservations";
  picker.onchange();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(document.querySelectorAll(".name-button").length, 12);
  assert.equal(find("[data-desk-checkout]"), null);
  find("[data-restart]").click();
  await new Promise((resolve) => setImmediate(resolve));
  find('[data-queue="departures"]').click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(find(".agent-choice"));
  assert.equal(find('[data-ask="New booking"]'), null);
  find("[data-restart]").click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(find("[data-studio-dashboard]"));
  find("[data-exit]").click();
  assert.equal(exit, 1);
  assert.equal(live, 0);
});

test("sample browsing pages, sorts and filters the same visits as Agent", async () => {
  const { call, asOf } = sampleData(true, now);
  const search = (input) => call("searchHostReservations", input);
  const first = await search({ limit: 8 });
  const last = await search({ limit: 8, cursor: first.nextCursor });
  assert.equal(first.asOf, asOf);
  assert.equal(first.items.length, 8);
  assert.equal(last.items.length, 4);
  assert.equal(last.nextCursor, undefined);
  const visits = [...first.items, ...last.items];
  assert.equal(new Set(visits.map((b) => b.id)).size, 12);
  assert.ok(visits.every((b, i) => !i || b.arrival >= visits[i - 1].arrival));
  const dayVisit = (await search({ kind: "day" })).items;
  assert.equal(dayVisit.length, 1);
  assert.deepEqual(dayVisit[0].units, []);
  assert.equal((await search({ status: "expired" })).items.length, 1);
  assert.equal(
    (await search({ view: "review", attention: "new" })).items.length,
    2,
  );
  assert.equal(
    (await search({ arrivalFrom: "2027-01-01", arrivalThrough: "2027-01-01" }))
      .items.length,
    1,
  );
});

test("sample ledger reconciles with financial summaries and daily chart across the year boundary", async () => {
  const { call, guests, rooms } = sampleData(true, now);
  assert.equal(guests().length, 8);
  assert.equal(rooms().length, 5);
  const { items: entries } = await call("listPaymentLedger");
  assert.equal(entries.length, 9);
  const { items: visits } = await call("searchHostReservations");
  for (const b of visits) {
    const rows = await call("listPaymentLedger", { reference: b.reference });
    const net = rows.items.reduce((sum, row) => sum + row.amountPaise, 0);
    const summary = await call("getFinancialSummary", { id: b.id });
    assert.equal(summary.paidPaise, net);
    if (!["cancelled", "expired"].includes(b.status))
      assert.equal(net + summary.balanceDuePaise, b.totalPaise);
  }
  const { paymentTrend } = await call("getStudioDashboard");
  assert.deepEqual(
    paymentTrend.map((d) => d.netPaise),
    [520000, 520000, -50000, 0, 2020000, 240000, 920000],
  );
  const { items: feedback } = await call("reviewPrivateFeedback");
  assert.equal(feedback.length, 3);
  assert.ok(
    feedback.every((row) =>
      visits.some((b) => b.id === row.bookingId && b.status === "completed"),
    ),
  );
  const viewer = sampleData(false, now);
  assert.equal(viewer.guests, undefined);
  for (const op of ["listPaymentLedger", "reviewPrivateFeedback"])
    await assert.rejects(viewer.call(op), { status: 403 });
});
