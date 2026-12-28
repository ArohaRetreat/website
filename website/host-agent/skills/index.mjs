import { guests, profile } from "./guests.mjs";
import {
  reservations,
  rooms,
  selectBooking,
  queues,
  actions,
} from "./reservations.mjs";
import { report } from "./reports.mjs";
import { privateSkills } from "../planner.mjs";

// The runner dispatches only these reads. Writes belong to the existing Studio panels.
const reads = new Map([
  ["lookupCustomers", ["Guests", "Match guest profiles", "call"]],
  ["getStudioGuest", ["Guests", "Read loyalty and visit history", "call"]],
  [
    "listCustomerReservations",
    ["Reservations", "Find visits for the selected guest", "call"],
  ],
  [
    "searchHostReservations",
    ["Reservations", "Find matching bookings", "call"],
  ],
  [
    "reservation-detail",
    ["Reservations", "Verify the booking and its current status", "api"],
  ],
  ["state", ["Reservations", "Check room readiness", "api"]],
  ["getStudioDashboard", ["Reports", "Read today’s totals", "call"]],
  [
    "getHostBookingSummary",
    ["Reports", "Count all bookings by status", "call"],
  ],
]);
export function instrument(options, activity, current) {
  const bind =
    (channel) =>
    async (operation, ...args) => {
      const spec = reads.get(operation);
      if (!spec || spec[2] !== channel || !current())
        throw Error("Invalid read");
      const finish = activity.start(spec[0], spec[1]);
      const data = await options[channel](operation, ...args);
      if (!current()) throw Error("Session changed");
      if (
        operation === "state" &&
        (data.actor?.role !== "host" || data.actor.id !== options.identity)
      )
        throw Object.assign(Error(), { status: 403 });
      const count = data.items?.length;
      if (count != null) finish(count + (count === 1 ? " match" : " matches"));
      else if (operation === "state") {
        const ready = data.units.filter(
          (room) => room.active && room.ready !== false,
        ).length;
        finish(ready + " of " + data.units.length + " ready");
      } else if (operation === "getStudioDashboard") finish("Today in India");
      else if (operation === "getHostBookingSummary") finish("All dates");
      else if (operation === "getStudioGuest") finish("Profile retrieved");
      else finish("Booking retrieved");
      return data;
    };
  return { call: bind("call"), api: bind("api") };
}

export function instruction(task) {
  if (task.action && task.action !== "overview") return actions[task.action];
  return (
    {
      list: task.related
        ? "Find this guest’s bookings"
        : task.reference
          ? "Verify booking"
          : queues[task.view],
      rooms: "Check room readiness",
      guest: "Find guest",
      credits: "Check loyalty credits",
      visits: "Find guest visits",
      summary: "Summarise booking history",
      payments: "Check payments",
      report: "Prepare daily report",
      new: "Start a booking",
    }[task.kind] || "Check request"
  );
}
function guestTask(ctx, task) {
  const { session } = ctx;
  if (!task.query && task.kind === "credits") {
    if (session.customer) return profile(ctx);
    if (session.booking)
      return guests(ctx, { ...task, query: session.booking.reference });
  }
  return guests(ctx, task);
}
function bookingTask(ctx, task) {
  const { session } = ctx;
  if (task.related && session.customer)
    return reservations(ctx, { ...task, customer: session.customer });
  if (task.related && session.booking)
    return guests(ctx, { kind: "visits", query: session.booking.reference });
  if (task.related) return ctx.stop("Find and select a guest first.");
  delete session.booking;
  delete session.customer;
  return reservations(ctx, task);
}
function prepare(ctx, task) {
  const { session } = ctx;
  if (session.booking) return selectBooking(ctx, session.booking, task.action);
  if (session.customer)
    return reservations(ctx, { ...task, customer: session.customer });
  if (["checkin", "checkout"].includes(task.action))
    return reservations(ctx, {
      ...task,
      view: task.action === "checkin" ? "arrivals" : "in_house",
    });
  session.awaiting = { kind: "visits", action: task.action };
  ctx.say("Which booking? Enter an exact AR- reference or a guest name.");
}
const handlers = {
  guest: guestTask,
  visits: guestTask,
  credits: guestTask,
  list: bookingTask,
  action: prepare,
  rooms,
  report: (ctx) => report(ctx, "report"),
  payments: (ctx) => report(ctx, "payments"),
  summary: (ctx) => report(ctx, "summary"),
  new(ctx) {
    if (!ctx.openManual)
      return ctx.stop("Creating bookings is unavailable with sample data.");
    ctx.session.review = true;
    ctx.say(
      "Choose a guest and review the quote before confirming the walk-in.",
    );
    ctx.choose("Start booking", () => ctx.openManual());
  },
};
export function dispatch(task, ctx) {
  if (
    (privateSkills.has(task.kind) ||
      task.related ||
      (task.action && task.action !== "overview")) &&
    !ctx.manager
  )
    return ctx.stop(
      "Only booking managers can do that. You can read bookings, room status and reports.",
    );
  if (task.action === "identity" && !ctx.identityEnabled)
    return ctx.stop(
      "Private ID upload is unavailable in this environment. Keep documents out of chat.",
    );
  if (
    task.reference ||
    task.query ||
    ["guest", "new", "visits"].includes(task.kind)
  ) {
    delete ctx.session.booking;
    delete ctx.session.customer;
  }
  if (Object.hasOwn(handlers, task.kind)) return handlers[task.kind](ctx, task);
  if (task.kind === "period")
    return ctx.stop(
      "Reports cover today in India, seven days of verified payments or all booking statuses. Use the calendar for other dates.",
    );
  if (task.kind === "clarify")
    return ctx.stop(
      "Choose one booking and one action at a time. Separate up to four steps with **then**.",
    );
  ctx.stop(
    "## Try a workflow\n1. Ask for **departures today**.\n2. Choose a booking by number.\n3. Review checkout in Studio.\n\n### More examples\n- Room status then daily report\n- Booking summary by status" +
      (ctx.manager
        ? "\n- Loyalty points for a guest then show their bookings\n\n> Changes need your confirmation in Studio."
        : ""),
  );
}
