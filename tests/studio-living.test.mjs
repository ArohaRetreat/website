import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { agentRoots, arcMoments, arcPosition, compactStage, daylight, nextVisit, placeVisits, stageMarkup } from "../website/studio-living.mjs";
import { plan } from "../website/host-agent/planner.mjs";

const at = (time) => Date.parse("2026-12-29T" + time + ":00+05:30");
const visit = (id, guestName, action, time) => ({ id, guestName, action, at: time && at(time) });
const agenda = [visit("b", "Mira Rao", "arrival", "14:00"), visit("a", "Arun Das", "departure", "11:00")];

test("the sky follows the India clock and never rests at an unreadable half tone", () => {
  assert.equal(daylight(at("12:00")).body, "sun");
  assert.equal(daylight(at("18:00")).body, "moon");
  assert.equal(daylight(at("23:30")).body, "none");
  assert.equal(daylight(at("04:50")).tone, "night");
  for (let m = 0; m < 1440; m++) {
    const light = daylight(at("00:00") + m * 60000);
    assert.ok(light.night === 0 || light.night === 1);
    assert.equal(light.tone === "night", light.night === 1);
    for (const key of ["position", "gold", "dusk"]) assert.ok(light[key] >= 0 && light[key] <= 1);
  }
  assert.deepEqual([arcPosition(300), arcPosition(840), arcPosition(1400)], [0, 0.5, 1]);
});
test("the headline names the next open visit and says plainly when it is overdue", () => {
  assert.equal(nextVisit(agenda, at("10:20")).title, "Arun Das checks out at 11:00");
  assert.equal(nextVisit(agenda, at("10:20")).then, "Then Mira Rao arrives at 14:00.");
  assert.equal(nextVisit(agenda, at("11:30")).title, "Arun Das was due out at 11:00");
  assert.equal(nextVisit(agenda, at("15:00")).then, "Mira Rao was due at 14:00.");
  assert.equal(nextVisit([], at("15:00")).title, "No arrivals or departures left today");
  assert.equal(nextVisit([visit("c", "Nila", "arrival")], at("15:00")).item, undefined);
});
test("visits closer than a fingertip share one marker on a phone and separate on a wide stage", () => {
  const busy = [...agenda, visit("c", "Nila Bose", "arrival", "14:00"), visit("d", "Riya Sen", "arrival", "15:00")];
  const shape = (width) => arcMoments(busy, at("12:00"), width).map(({ label, time, late, ids }) => [label, time, late, ids.join()]);
  assert.deepEqual(shape(1000), [["Arun", "11:00", true, "a"], ["2 visits", "14:00", false, "b,c"], ["Riya", "15:00", false, "d"]]);
  assert.deepEqual(shape(300), [["Arun", "11:00", true, "a"], ["3 visits", "14:00–15:00", false, "b,c,d"]]);
  for (const width of [240, 300, 600]) {
    const day = Array.from({ length: 12 }, (_, i) => ({ id: "v" + i, guestName: "G", action: "arrival", at: at("08:00") + i * 2400000 }));
    const placed = arcMoments(day, at("07:00"), width);
    placed.slice(1).forEach((m, i) => assert.ok((m.position - placed[i].position) * width >= 44));
    assert.equal(placed.flatMap(({ ids }) => ids).length, 12);
  }
});
test("the stage gives way on busy days and short screens", () => {
  assert.deepEqual([compactStage(2, 844), compactStage(4, 844), compactStage(0, 740)], [false, true, true]);
});
test("guest text stays text and markers stay out of the tab order", () => {
  const name = "<img/src=x>";
  const dom = new JSDOM(stageMarkup({
    data: { agenda: [visit("x", name, "arrival", "14:00")] }, date: "Tuesday", now: at("10:00"), manager: true, refresh: "",
    escape: (v) => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;"),
  }));
  const { document } = dom.window;
  placeVisits(document, [visit("x", name, "arrival", "14:00")], at("10:00"));
  assert.equal(document.querySelector("img"), null);
  assert.match(document.querySelector("h1").textContent, /<img/);
  assert.equal(document.querySelector(".day-moment").tabIndex, -1);
  dom.window.close();
});
test("roots offer only permitted tasks the planner understands", () => {
  const names = (options) => agentRoots(options).map(([name]) => name);
  assert.deepEqual(names({ manager: false }), ["Visits", "The farm"]);
  const roots = agentRoots({ manager: true, identityEnabled: true });
  assert.ok(roots.flatMap(([, asks]) => asks).every((ask) => !["help", "clarify"].includes(plan(ask)[0].kind)));
  assert.doesNotMatch(JSON.stringify(agentRoots({ manager: true, identityEnabled: false })), /Upload ID/);
});
test("ambient and entrance motion exists only when motion is welcome", async () => {
  const css = await readFile(new URL("../website/studio-living.css", import.meta.url), "utf8");
  const [still] = css.split("@media(prefers-reduced-motion:no-preference)");
  assert.doesNotMatch(still, /animation:|@keyframes|transition:opacity/);
});
