export function bookingLoading(message) {
  return `<div class="loading" role="status">
    <span class="booking-loading-mark" aria-hidden="true"></span>
    <span>${message}</span>
  </div>`;
}

export const bookingPortalShell = `
  <div class="website-return"><a href="/">← Back to website</a></div>
  <header class="header">
    <a href="#plan" id="home" aria-label="Plan a visit at Aroha"><img id="logo" src="/assets/brand/logo-forest.svg" alt="Aroha Retreat"></a>
    <nav aria-label="Your account">
      <button id="help" disabled>Need a hand?</button>
      <button id="visits" disabled>Your visits</button>
      <button id="credits" disabled>Your credits</button>
      <button id="profile" disabled>Profile</button>
      <button id="atmosphere" aria-pressed="false" disabled>Sunset</button>
      <button id="account" disabled>Opening…</button>
    </nav>
    <div id="booking-activity" aria-hidden="true"></div>
    <span id="booking-activity-status" role="status"></span>
  </header>
  <aside id="pending-request"></aside>
  <main id="main" tabindex="-1">
    <div class="wrap">${bookingLoading("Opening your booking portal…")}</div>
  </main>
  <div id="mobile-action"></div>
  <div id="toast" role="status" aria-live="polite"></div>
  <dialog id="sheet" aria-label="Booking details"><button class="close" aria-label="Close dialog">×</button><div id="sheet-content"></div></dialog>
  <footer><img src="/assets/brand/logo-forest.svg" alt=""><span>Small enough to feel personal.<br>Aroha Retreat · Kanakapura</span><a href="/">Explore Aroha ↗</a><a href="/admin/#bookings">Host Studio ↗</a></footer>
`;
