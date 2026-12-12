import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { initialState, mutate } from "../functions/booking/domain.mjs";
import { maxPromoPercent } from "../functions/booking/promotion-limits.mjs";

const source = (await readFile(new URL("../website/booking.mjs", import.meta.url), "utf8"))
  .replace(/^import .*?;\n/gm, "");

test("the Host Studio promo form accepts the API's percentage and fixed-amount limits", async () => {
  const dom = new JSDOM('<div id="app"></div><div id="toast"></div><dialog id="detail"></dialog>', {
    url: "https://example.test/admin/modules/bookings/",
    runScripts: "outside-only",
  });
  const { window } = dom;
  const { document, Event, HTMLDialogElement } = window;
  const actor = { id: "host", role: "host", name: "Test host", bookingAccess: "manager" };
  const state = initialState();
  const writes = [];
  window.scrollTo = () => {};
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  window.testApi = async (operation, input) => {
    if (operation === "state") return { ...structuredClone(state), actor, users: [] };
    assert.equal(operation, "promo");
    writes.push(input);
    return mutate(state, actor, operation, input);
  };
  const bindings = `
    const bookingApi = window.testApi, auth = {currentUser:{uid:"host"}}, maxPromoPercent = ${maxPromoPercent};
    const installMaterialControls = () => {}, applyStudioAppearance = () => {}, journeyStep = () => {};
    const studioInitials = () => "", hostTabAllowed = () => true, mountStudioDashboard = () => {};
    const hostShell = ({content}) => '<button data-host-tab="offers">Promotions</button><main id="main">'+content+'</main>';
  `;
  async function submitAndWait(form) {
    form.requestSubmit();
    for (let attempt = 0; document.getElementById("app").hasAttribute("aria-busy") && attempt < 30; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  }
  try {
    await window.eval("(async()=>{" + bindings + source + "})()");
    const offers = document.querySelector('[data-host-tab="offers"]');
    assert.ok(offers, document.getElementById("app").textContent);
    offers.click();
    document.getElementById("new-promo").click();
    let form = document.getElementById("promo-form");
    let discount = form.elements.value;
    assert.match(form.querySelector("#promo-value-limit").textContent, /100%/);
    discount.value = "101";
    assert.equal(discount.validity.rangeOverflow, true);
    await submitAndWait(form);
    assert.equal(writes.length, 0);
    discount.value = "100";
    await submitAndWait(form);
    assert.equal(state.promos[0].value, 100);
    assert.equal(state.promos[0].kind, "percent");

    document.getElementById("new-promo").click();
    form = document.getElementById("promo-form");
    discount = form.elements.value;
    const offerType = form.elements.kind;
    offerType.value = "fixed";
    offerType.dispatchEvent(new Event("change"));
    assert.match(form.querySelector("#promo-value-limit").textContent, /1,00,000/);
    discount.value = "100000";
    assert.equal(discount.validity.valid, true);
    offerType.value = "percent";
    offerType.dispatchEvent(new Event("change"));
    assert.equal(discount.validity.rangeOverflow, true);
    offerType.value = "fixed";
    offerType.dispatchEvent(new Event("change"));
    await submitAndWait(form);
    assert.equal(writes.length, 2);
    assert.equal(state.promos[1].value, 10000000);
    assert.equal(state.promos[1].kind, "fixed");
  } finally {
    window.close();
  }
});
