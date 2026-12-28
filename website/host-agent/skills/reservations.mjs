import { visitDateLabel } from "../../booking-visit-label.mjs";

export const queues = {
  review: "Requests to review",
  arrivals: "Arrivals today",
  in_house: "In house",
  departures: "Departures today",
  all: "Bookings",
};
export const actions = {
  overview: "View booking",
  update: "Review changes",
  checkin: "Review check-in",
  checkout: "Review checkout",
  identity: "Upload or review ID",
  payments: "Review payments",
};
const date = (day) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
const caption = (row) =>
  [
    row.reference,
    visitDateLabel(row, date),
    row.status.replaceAll("_", " "),
  ].join(" · ");

export async function reservations(ctx, task, cursor) {
  const { call, say, choose, session } = ctx;
  const { view = "all", reference, customer, action, status } = task;
  const filters = customer
    ? { id: customer.id }
    : { view, ...(reference ? { reference } : {}) };
  const result = await call(
    customer ? "listCustomerReservations" : "searchHostReservations",
    {
      ...filters,
      ...(status ? { status } : {}),
      limit: 8,
      ...(cursor ? { cursor } : {}),
    },
  );
  if (!result.items.length) {
    session.plan = [];
    return say(
      "No matching bookings. Try a different queue or an exact booking reference.",
    );
  }
  if (reference && result.items.length === 1 && !result.nextCursor)
    return selectBooking(ctx, result.items[0], action);
  delete session.booking;
  if (!customer) delete session.customer;
  session.choices = result.items.map(
    (row) => (fresh) => selectBooking(fresh, row, action),
  );
  say("**" + queues[view] + "**\nChoose a booking by number or tap a row.");
  result.items.forEach((row, i) =>
    choose(
      i + 1 + ". " + (row.guestName || customer?.name || "Guest"),
      session.choices[i],
      caption(row),
    ),
  );
  if (result.nextCursor)
    choose("Next page", (fresh) =>
      reservations(fresh, task, result.nextCursor),
    );
}

export async function selectBooking(ctx, row, action = "overview") {
  const { api, say, choose, session, manager, identityEnabled } = ctx;
  const b = await api("reservation-detail", { id: row.id });
  if (b.id !== row.id) throw Error("Selection changed");
  session.choices = [];
  session.booking = { id: b.id, reference: b.reference };
  say("**Selected booking**");
  ctx.facts([
    ["Guest", b.contact?.name || b.guestName || row.guestName || "Guest"],
    ["Reference", b.reference],
    ["Visit", visitDateLabel(b, date)],
    [
      "Status",
      { pending_approval: "Needs review", checked_in: "Checked in" }[
        b.status
      ] || b.status.replaceAll("_", " "),
    ],
    ["Rooms", b.unitNames?.join(", ") || "See booking"],
  ]);
  const allowed = ["overview"];
  if (manager) {
    if (b.status === "checked_in") allowed.unshift("checkout");
    if (b.status === "confirmed") allowed.unshift("checkin");
    if (
      b.status === "pending_approval" ||
      b.changeRequest ||
      action === "update"
    )
      allowed.unshift("update");
    if (identityEnabled) allowed.push("identity");
    allowed.push("payments");
  }
  if (!allowed.includes(action)) {
    session.plan = [];
    say("This action is unavailable for the current visit or your access.");
  } else if (action !== "overview")
    allowed.unshift(...allowed.splice(allowed.indexOf(action), 1));
  for (const section of allowed) {
    if (section === "overview" && allowed.includes("update")) continue;
    choose(actions[section], (fresh, trigger) =>
      fresh.review(b, trigger, section === "update" ? "overview" : section),
    );
  }
  if (manager)
    choose("Loyalty credits", (fresh) =>
      fresh.guest({ query: b.reference, kind: "credits" }),
    );
}

export async function rooms(ctx) {
  const data = await ctx.api("state");
  if (data.actor?.role !== "host" || data.actor.id !== ctx.identity)
    throw Object.assign(Error(), { status: 403 });
  ctx.say(
    "**Room readiness**\nCleaning status is separate from availability for specific dates.",
  );
  ctx.facts(
    data.units.map((room) => [
      room.name,
      !room.active
        ? "Closed"
        : room.ready === false
          ? "Needs cleaning"
          : "Ready",
    ]),
  );
  ctx.choose("Open room calendar", () =>
    ctx.navigate("calendar", { refresh: true }),
  );
  ctx.choose("Cottages & spaces", () =>
    ctx.navigate("inventory", { refresh: true }),
  );
}
