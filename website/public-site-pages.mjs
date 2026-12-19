import { PUBLIC_ORIGIN } from "../functions/origins.mjs";
import { displayPhone, whatsappUrl } from "../functions/retreat-contact.mjs";
import { esc, picture } from "./render.mjs";

export const livingMapSeo = {
  title: "Farm Map: Cottages, Pool & Pond in Kanakapura | Aroha",
  description: "Walk through Aroha Retreat’s farm in Kanakapura, near Bangalore: the pond, cottages, tree houses, meditation hall, swimming pool and farm animals.",
};
const dayVisitSeo = {
  title: "Day Outing near Bangalore with Lunch & Pool | Aroha",
  description: "Spend a day on a working farm in Kanakapura with vegetarian breakfast and lunch, a swimming pool, farm walks and time with the oxen and sheep. Enquire on WhatsApp.",
};
const dayVisitImage = "/assets/retreat/DSC_3823.webp";

export function publicPageHead(path, { title, description }, image) {
  const canonical = new URL(path, PUBLIC_ORIGIN).href;
  return `<title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${canonical}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:image" content="${esc(new URL(image, PUBLIC_ORIGIN).href)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Aroha Retreat">
    <meta name="twitter:card" content="summary_large_image">`;
}

export function lodgingMarkup(content) {
  const location = {
    "@type": "PostalAddress",
    streetAddress: "Hrudhi Farms, Keralalusandra",
    addressLocality: "Kanakapura",
    addressRegion: "Karnataka",
    postalCode: "562117",
    addressCountry: "IN",
  };
  const data = {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    "@id": `${PUBLIC_ORIGIN}/#retreat`,
    name: content.brand.name,
    alternateName: "Aroha Retreat (Hrudhi Farms)",
    description: "A vegetarian, alcohol-free retreat on a working farm in Kanakapura, near Bengaluru, offering day visits and farm stays.",
    url: `${PUBLIC_ORIGIN}/`,
    telephone: `+${content.visit.phone}`,
    email: content.visit.email,
    image: new URL(content.hero.image, PUBLIC_ORIGIN).href,
    address: location,
    geo: { "@type": "GeoCoordinates", latitude: 12.533807, longitude: 77.456298 },
    hasMap: content.visit.mapUrl,
    sameAs: ["https://www.instagram.com/aroharetreat/"],
    amenityFeature: ["Swimming pool", "Vegetarian meals", "Meditation hall", "Library", "Parking"].map((name) => ({
      "@type": "LocationFeatureSpecification", name, value: true,
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;
}

function publicShell(content, head, body) {
  const name = esc(content.brand.name);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#163e2d">
  ${head}
  <link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/visit-pages.css">
</head><body>
  <a class="visit-skip" href="#main">Skip to content</a>
  <header class="visit-header"><div class="visit-width">
    <a class="visit-brand" href="/" aria-label="${name} home"><img src="/assets/brand/logo-white.svg" width="190" height="65" alt="${name}"></a>
    <nav aria-label="Main navigation"><a href="/">Home</a><a href="/map/">Living Map</a><a href="/book/">Booking</a></nav>
  </div></header>
  ${body}
  <footer class="visit-footer"><div class="visit-width"><span>${name} · Hrudhi Farms</span><a href="/#contact">Contact the hosts</a></div></footer>
</body></html>`;
}

export function renderDayVisitPage(content, transitionHead = "") {
  const { phone, address, mapUrl } = content.visit;
  const dayVisit = content.packages.find(({ id }) => id === "day");
  const enquiry = esc(whatsappUrl(phone) + "?text=" + encodeURIComponent("Hello, I’d like to enquire about a Day Visit at Aroha Retreat."));
  return publicShell(content, publicPageHead("/day-visit/", dayVisitSeo, dayVisitImage) + transitionHead, `
  <main id="main" class="visit-width">
    <section class="visit-hero">
      <div>
        <p class="visit-eyebrow">Hrudhi Farms · Kanakapura</p>
        <h1>Day outing on a working farm near Bangalore</h1>
        <p class="visit-lede">Spend a day outdoors at Aroha Retreat. Share vegetarian meals, swim, and walk among the trees with time to explore at your own pace.</p>
        <div class="visit-actions">
          <a class="visit-button" href="/book/">Check dates and prices</a>
          <a class="visit-button visit-button-outline" href="${enquiry}">Enquire on WhatsApp</a>
          <a class="visit-link" href="tel:+${esc(phone)}">Call ${esc(displayPhone(phone))}</a>
        </div>
      </div>
      ${picture(dayVisitImage, "Oxen and a bullock cart at Aroha Retreat", "visit-photo", true)}
    </section>
    <div class="visit-columns">
      <section aria-labelledby="included"><h2 id="included">What’s included</h2>
        <ul>${(dayVisit?.inclusions ?? []).map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
        <p>For an overnight room, <a href="/#cottages">explore Farm Stay</a>.</p>
      </section>
      <section aria-labelledby="your-day"><h2 id="your-day">Your day on the farm</h2>
        <p>Walk through the coconut groves and orchards, meet the oxen and sheep, and settle in for a vegetarian meal.</p>
        <p>Make time for a swim or a quieter afternoon outdoors. It’s a day for families, friends and groups to spend together.</p>
        <a class="visit-link" href="/map/">Explore the Living Map</a>
      </section>
    </div>
    <div class="visit-columns visit-details">
      <section aria-labelledby="plan"><h2 id="plan">Plan your visit</h2>
        <p>Find the current adult and child prices for your dates and group in the booking portal. Ask the hosts about larger groups and special arrangements.</p>
        <p>Choose your date and send a request. The hosts confirm availability personally. Payment is arranged with the hosts.</p>
        <a class="visit-link" href="/book/">Open the booking portal</a>
      </section>
      <section aria-labelledby="directions"><h2 id="directions">Getting here</h2>
        <p>${esc(address)}</p>
        <p>The final stretch is a farm track. Ask the hosts if you need help finding the way.</p>
        <a class="visit-link" href="${esc(mapUrl)}">Open directions in Google Maps</a>
      </section>
    </div>
    <section class="visit-questions" aria-labelledby="questions"><h2 id="questions">Questions</h2>
      <details><summary>Is breakfast included?</summary><p>Yes. The standard Day Visit includes vegetarian breakfast and lunch.</p></details>
      <details><summary>When should we arrive?</summary><p>Check the booking portal for the visit window and confirm arrival and meal times with the hosts.</p></details>
      <details><summary>What should we know before we visit?</summary><p>Aroha is alcohol-free, and meals are strictly vegetarian. Ask the hosts about pool supervision, what to bring, and any questions about your group.</p></details>
    </section>
  </main>`);
}

export function renderNotFoundPage(content) {
  return publicShell(content, '<title>Page not found | Aroha Retreat</title><meta name="robots" content="noindex, follow">', `
    <main id="main" class="visit-width visit-recovery">
      <p class="visit-eyebrow">404 · Page not found</p>
      <h1>This path has moved.</h1>
      <p class="visit-lede">The page you were looking for may have moved or the link may be incomplete.</p>
      <div class="visit-actions"><a class="visit-button" href="/">Back to Aroha</a><a class="visit-button visit-button-outline" href="/map/">Explore the Living Map</a><a class="visit-link" href="/book/">Open the booking portal</a></div>
    </main>`);
}
