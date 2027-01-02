import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { hostShell, hostTabAllowed, hostDestinations } from "../website/frontdesk.mjs";

const tabs = [
  ...hostDestinations(true).map(([id]) => id).filter(id => id !== "dashboard"),
  "offers", "calendar-month", "reservations", "feedback", "accounts", "facilities",
  "blocks", "settings", "documents", "loyalty",
];
const shell = (tab, manager = true) =>
  JSDOM.fragment(hostShell({tab, manager, content: '<section id="work"></section>'}));

test("every operational destination keeps one title before its controls", () => {
  for (const tab of tabs) {
    const page = shell(tab).querySelector("[data-studio-page]");
    assert.equal(page.dataset.studioPage, tab);
    assert.equal(page.querySelectorAll("h1").length, 1);
    assert.ok(page.querySelector("main > .studio-scene + #work"));
    assert.ok(page.querySelector('.horizon[aria-hidden="true"]'));
    const queue = ["today", "reservations", "overview"].includes(tab);
    assert.equal(Boolean(page.querySelector("[data-frontdesk]")), queue);
    const owner = shell(tab);
    assert.equal(owner.querySelectorAll("[data-new-booking]").length, 1);
    assert.ok(owner.querySelector(".topbar [data-new-booking]"));
    assert.equal(shell(tab, false).querySelector("[data-new-booking]"), null);
  }
});

test("desk and Agent keep their own stages, and restricted modules stay out of viewer navigation", () => {
  for (const tab of ["agent","dashboard"]) {
    const view = shell(tab, false);
    assert.equal(view.querySelector(".studio-scene"), null);
    assert.equal(view.querySelector("[data-studio-module]"), null);
    for (const id of ["guests","mail","documents","loyalty","accounts","feedback"]) {
      assert.equal(hostTabAllowed(id, false, true), false);
      assert.equal(view.querySelector('[data-host-tab="'+id+'"]'), null);
    }
  }
  assert.equal(hostTabAllowed("accounts", true, false), false);
  assert.equal(hostTabAllowed("accounts", true, true), true);
});

test("data saver keeps titles and actions without selecting a scene asset", t => {
  t.mock.getter(globalThis, "navigator", () => ({connection:{saveData:true}}));
  const host = shell("today");
  const page = host.querySelector(".studio-scene");
  assert.equal(page.dataset.scene, "plain");
  assert.ok(page.querySelector("h1").textContent);
  assert.ok(host.querySelector(".topbar [data-new-booking]"));
});

test("all Studio entry points load the shared page sheet and use existing illustrations", async () => {
  for (const name of ["studio.html", "admin.html", "booking.css"]) {
    assert.match(await readFile("website/"+name, "utf8"), /studio-pages\.css/);
  }
  const css = await readFile("website/studio-pages.css", "utf8");
  const art = [...css.matchAll(/url\("(\/assets\/retreat\/[^"]+\.webp)"\)/g)];
  assert.ok(art.length);
  for (const [,path] of art) await access("website"+path);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*no-preference\)/);
});

test("the header action stays available when the rail collapses and never appears for viewers", () => {
  for (const tab of ["agent", "dashboard", ...tabs]) {
    const manager = shell(tab);
    assert.ok(manager.querySelector('.topbar [data-new-booking][aria-label="New booking"]'));
    assert.equal(manager.querySelector(".rail [data-new-booking]"), null);
    assert.equal(shell(tab, false).querySelector("[data-new-booking]"), null);
  }
});
