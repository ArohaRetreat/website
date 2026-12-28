import { plan, privateSkills } from "./planner.mjs";
import { response } from "./render.mjs";
import { guests, profile } from "./skills/guests.mjs";
import { reservations, rooms, selectBooking } from "./skills/reservations.mjs";
import { report } from "./skills/reports.mjs";
import { studioStatus } from "../studio-feedback.mjs";

const prompts = [
  "Arrivals today",
  "In house",
  "Departures today",
  "Review requests",
  "Room status",
  "Daily report",
];
const help =
  "**Try these requests**\n- Show arrivals then check in\n- Find booking AR-…\n- Room status\n- Booking summary by status\n- Daily report";
export function mountAgent(target, options) {
  const { manager, identityEnabled, openBooking, openManual, initial } =
    options;
  const buttons = [
    ...prompts,
    ...(manager
      ? [
          "Find guest",
          "Loyalty points",
          "New booking",
          ...(identityEnabled ? ["Upload ID"] : []),
        ]
      : []),
  ];
  target.innerHTML = `<header class="agent-head"><button type="button" data-return>← Desk</button><strong>Agent mode</strong><button type="button" data-reset>New chat</button></header>
 <div class="agent-scroll"><div class="agent-welcome"><div class="agent-mark" aria-hidden="true">✧</div><h1>What needs your attention?</h1>
 <p>Search visits, check rooms or get a report.${manager ? " You review every change." : " You have read-only access."}</p>
 <div class="agent-starters">${buttons.map((label) => `<button type="button">${label}</button>`).join("")}</div></div>
 <div role="log" aria-label="Chat" aria-live="polite" aria-relevant="additions"></div></div>
 <div class="agent-compose"><div role="status"></div><form data-search autocomplete="off">
 <textarea rows="1" maxlength="320" aria-label="Ask about bookings" placeholder="Ask about bookings…"></textarea>
 <button class="primary" aria-label="Send message" type="submit">↑</button></form>
 <small>Guided chat · Cleared on exit · Keep ID photos and numbers out of chat.</small></div>`;
  const find = (s) => target.querySelector(s);
  const log = find('[role="log"]'),
    status = find('[role="status"]'),
    form = find("form"),
    input = find("textarea");
  let session = {},
    generation = 0,
    busy = false;
  const current = (g) => target.isConnected && generation === g;
  function reset() {
    generation++;
    session = {};
    busy = false;
    log.replaceChildren();
    find(".agent-welcome").hidden = false;
    form.reset();
    form.querySelector("button").disabled = false;
    studioStatus(status, "");
    input.focus();
  }
  function denied() {
    reset();
    studioStatus(
      status,
      "Access changed. Reopen Studio to verify your session.",
    );
  }
  find("[data-reset]").onclick = reset;
  find("[data-return]").onclick = options.back;
  function next(task, ctx) {
    if (
      (privateSkills.has(task.kind) ||
        (task.action && task.action !== "overview")) &&
      !manager
    ) {
      session.plan = [];
      return ctx.say(
        "Only booking managers can do that. You can read bookings, room status and reports.",
      );
    }
    if (task.action === "identity" && !identityEnabled) {
      session.plan = [];
      return ctx.say(
        "Private ID upload is unavailable in this environment. Keep documents out of chat.",
      );
    }
    if (
      task.reference ||
      task.query ||
      task.kind === "guest" ||
      task.kind === "new" ||
      task.kind === "visits"
    ) {
      delete session.booking;
      delete session.customer;
    }
    switch (task.kind) {
      case "rooms":
        return rooms(ctx);
      case "summary":
      case "report":
      case "payments":
        return report(ctx, task.kind);
      case "guest":
      case "credits":
      case "visits":
        if (!task.query && task.kind === "credits") {
          if (session.customer) return profile(ctx);
          if (session.booking) task.query = session.booking.reference;
        }
        return ctx.guest(task);
      case "new":
        ctx.say(
          "Choose a guest and review the quote before confirming the walk-in.",
        );
        return ctx.choose("Start booking", () => openManual());
      case "action":
        if (session.booking)
          return selectBooking(ctx, session.booking, task.action);
        if (session.customer)
          return ctx.list({ ...task, customer: session.customer });
        if (["checkin", "checkout"].includes(task.action))
          return ctx.list({
            ...task,
            view: task.action === "checkin" ? "arrivals" : "in_house",
          });
        session.awaiting = { kind: "visits", action: task.action };
        return ctx.say(
          "Which booking? Enter an exact AR- reference or a guest name.",
        );
      case "list":
        if (task.related && session.booking && !session.customer)
          return ctx.guest({
            kind: "visits",
            query: session.booking.reference,
          });
        if (task.related && session.customer)
          return ctx.list({ ...task, customer: session.customer });
        if (task.related) return ctx.say("Find and select a guest first.");
        delete session.booking;
        delete session.customer;
        return ctx.list(task);
      case "period":
        return ctx.say(
          "Reports cover today in India, seven days of verified payments or all booking statuses. Use the calendar for other dates.",
        );
      case "clarify":
        return ctx.say(
          "Choose one booking and one action at a time. Separate steps with **then**.",
        );
      default:
        return ctx.say(
          help +
            (manager ? "\n- Loyalty points for a guest\n- Check out AR-…" : ""),
        );
    }
  }
  function message(text) {
    const el = document.createElement("p");
    el.className = "agent-question";
    el.textContent = text;
    log.append(el);
  }
  function scroll() {
    const area = find(".agent-scroll");
    area.scrollTop = Math.max(
      0,
      Math.min(
        area.scrollHeight - area.clientHeight,
        (log.lastElementChild?.offsetTop || 0) - 56,
      ),
    );
  }
  async function run(work, label) {
    if (busy || !target.isConnected) return;
    busy = true;
    const g = generation;
    find(".agent-welcome").hidden = true;
    form.querySelector("button").disabled = true;
    const previous = log.querySelectorAll("button:enabled");
    previous.forEach((b) => (b.disabled = true));
    if (label) message(label);
    studioStatus(status, "Checking Studio…", true);
    const view = response(log, run),
      block = log.lastElementChild;
    const ctx = {
      ...options,
      ...view,
      session,

      guest: (task) => guests(ctx, task),
      list: (task) => reservations(ctx, task),
      review: (b, trigger, section) =>
        openBooking(
          b.id,
          trigger,
          section,
          () => {
            if (!current(g)) return;
            previous.forEach((b) => (b.disabled = true));
            const update = response(log, run);
            update.say(
              "**Booking updated.** Check the latest status before continuing.",
            );
            update.choose("Refresh " + b.reference, (fresh) =>
              selectBooking(fresh, b),
            );
            if (session.plan?.length) {
              const remaining = session.plan;
              update.choose("Continue · " + remaining[0].label, (fresh) =>
                execute(remaining, fresh),
              );
            }
            scroll();
          },
          () => {
            if (current(g)) denied();
          },
        ),
    };

    try {
      session.choices = [];
      await work(ctx);
      if (!current(g)) return;
      if (!block.childNodes.length) {
        previous.forEach((b) => (b.disabled = false));
      } else {
        previous.forEach((b) => (b.onclick = null));
      }
      if (
        session.plan?.length &&
        !session.awaiting &&
        !session.choices?.length &&
        block.childNodes.length
      ) {
        const remaining = session.plan;
        view.choose("Continue · " + remaining[0].label, (fresh) =>
          execute(remaining, fresh),
        );
      }
    } catch (error) {
      if (!current(g)) return;
      if (
        [401, 403].includes(error.status) ||
        error.code === "SESSION_CHANGED"
      ) {
        denied();
        return;
      }
      session = {};
      view.say(
        error.status === 429
          ? "Too many requests. Wait before trying again."
          : "That lookup could not finish. Check your search or try again.",
      );
    } finally {
      if (current(g)) {
        if (!block.childNodes.length) block.remove();
        while (log.children.length > 36) log.firstElementChild.remove();
        busy = false;
        form.querySelector("button").disabled = false;
        studioStatus(status, "");
        scroll();
      }
    }
  }
  function execute(tasks, ctx) {
    const [task, ...rest] = tasks;
    session.plan = ["help", "period", "clarify", "new"].includes(task.kind)
      ? []
      : rest;
    session.choices = [];
    session.awaiting = null;
    if (tasks.length > 1)
      ctx.say(
        "**" +
          tasks.length +
          " steps** · Review each result before continuing.",
      );
    return next(task, ctx);
  }

  function ask(text) {
    if (!text || busy) return;
    if (text.length > 320) {
      studioStatus(status, "Use a shorter request.");
      return;
    }
    input.value = "";
    if (/^(clear|reset|new chat)$/i.test(text)) return reset();
    const selected =
      /^[1-8]$/.test(text) && session.choices?.[Number(text) - 1];
    if (selected) return run(selected, text);
    if (session.choices?.length && /^\d+$/.test(text)) {
      studioStatus(status, "Choose a number in the current list.");
      return;
    }
    const tasks = plan(text);
    if (tasks[0].kind === "help" && session.awaiting && /^help$/i.test(text))
      session.awaiting = null;
    if (
      session.awaiting &&
      (tasks[0].kind === "help" ||
        (tasks[0].reference && tasks[0].action === "overview"))
    ) {
      const pending = session.awaiting;
      tasks[0] =
        tasks[0].reference && pending.action
          ? { ...tasks[0], action: pending.action }
          : { ...pending, query: text };
      if (tasks.length === 1) tasks.push(...(session.plan || []));
    }

    return run((ctx) => execute(tasks, ctx), text);
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    void ask(input.value.trim());
  };
  input.onkeydown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  };
  find(".agent-starters").onclick = (event) => {
    if (event.target.matches("button")) void ask(event.target.textContent);
  };
  if (initial) void ask(initial);
  else if (
    !target.ownerDocument.defaultView.matchMedia?.("(pointer: coarse)").matches
  )
    input.focus({ preventScroll: true });
}
