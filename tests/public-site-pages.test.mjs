import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import seed from "../website/content.json" with { type: "json" };
import { publicSiteContent } from "../website/public-content.mjs";
import { publicPageHead, livingMapSeo, lodgingMarkup, renderDayVisitPage, renderNotFoundPage } from "../website/public-site-pages.mjs";
import { renderSite } from "../website/render.mjs";

test("updated homepage copy also replaces the previously published defaults", () => {
  const published = structuredClone(seed);
  published.seo.title = "Aroha Retreat — Nature, Meditation & Farm Life near Bengaluru";
  published.hero.eyebrow = "HRUDHI FARMS · KANAKAPURA";
  const day = published.packages.find(({ id }) => id === "day");
  day.description = "A full day on the farm: arrive after breakfast and leave after evening chai. Includes lunch, high tea, snacks and farm experiences; no overnight room.";
  day.inclusions.splice(0, 1, "Vegetarian lunch from farm-grown produce", "High tea and snacks");
  const updated = publicSiteContent(published);
  assert.equal(updated.hero.title, published.hero.title);
  assert.equal(updated.hero.eyebrow, seed.hero.eyebrow);
  assert.equal(updated.seo.title, seed.seo.title);
  const page = new JSDOM(renderSite(updated)).window.document;
  const card = page.querySelector('[data-enquire="day"]').closest("article");
  assert.match(card.textContent, /vegetarian breakfast and lunch/i);
  assert.doesNotMatch(card.textContent, /high tea and snacks|arrive after breakfast/);
  assert.ok(card.querySelector('a[href="/day-visit/"]'));
  assert.ok(card.querySelector('a[href="/book/"]'));
  assert.ok(page.querySelector('#nature-menu a[href="/day-visit/"]'));
  assert.deepEqual(day.inclusions.slice(0, 2), ["Vegetarian lunch from farm-grown produce", "High tea and snacks"]);
});

test("host-written metadata, hero, and Day Visit details survive old-default normalization", () => {
  const published = structuredClone(seed);
  published.seo.title = "Aroha this season";
  published.hero.eyebrow = "Visit the farm this season";
  const day = published.packages.find(({ id }) => id === "day");
  day.description = "Ask us about weekday walks";
  day.inclusions = ["Ask about seasonal meals", "Farm walk with hosts"];
  assert.deepEqual(publicSiteContent(published), published);
});

test("public metadata shares canonical and social values and escapes JSON script text", () => {
  const head = new JSDOM(publicPageHead("/map/", livingMapSeo, "/assets/retreat/living-tree-v1.webp")).window.document;
  assert.equal(head.title, livingMapSeo.title);
  assert.equal(head.querySelector('link[rel="canonical"]').href, "https://aroharetreat.com/map/");
  assert.equal(head.querySelector('meta[property="og:description"]').content, livingMapSeo.description);
  assert.equal(head.querySelector('meta[name="twitter:card"]').content, "summary_large_image");
  const branded = { ...seed, brand: { name: "Aroha </script>" } };
  const markup = lodgingMarkup(branded);
  assert.equal(markup.match(/<\/script>/g).length, 1);
  const data = JSON.parse(new JSDOM(markup).window.document.querySelector('script[type="application/ld+json"]').textContent);
  assert.equal(data["@type"], "LodgingBusiness");
  assert.equal(data.name, branded.brand.name);
  assert.equal(data.telephone, "+919380571810");
  assert.equal(data.address.postalCode, "562117");
  assert.match(data.image, /^https:\/\/aroharetreat\.com\/assets\/retreat\//);
  assert.equal(Object.hasOwn(data, "priceRange"), false);
  assert.equal(Object.hasOwn(data, "aggregateRating"), false);
});

test("Day Visit and 404 expose native links and publish no provisional policies", () => {
  const visit = new JSDOM(renderDayVisitPage(seed)).window.document;
  assert.equal(visit.querySelector("h1").textContent, "Day outing on a working farm near Bangalore");
  assert.equal(visit.querySelector('link[rel="canonical"]').href, "https://aroharetreat.com/day-visit/");
  assert.ok(visit.querySelector('main a[href="/book/"]'));
  assert.ok(visit.querySelector('main a[href^="https://wa.me/919380571810?"]'));
  assert.match(visit.querySelector("main").textContent, /vegetarian breakfast and lunch/i);
  assert.doesNotMatch(visit.querySelector("main").textContent, /\[CONFIRM|₹|under 5 free/iu);
  const missing = new JSDOM(renderNotFoundPage(seed)).window.document;
  assert.match(missing.querySelector('meta[name="robots"]').content, /noindex/);
  for (const route of ["/", "/map/", "/book/"]) assert.ok(missing.querySelector(`main a[href="${route}"]`));
});
