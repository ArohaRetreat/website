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
  const icon = (body) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${body}</svg>`;
  const plus = icon('<path d="M3 12h18M12 3v18"/>');
  const arrow = icon('<path d="M12 20V4M5 11l7-7 7 7"/>');
  const resetIcon = icon(
    '<path d="M13 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-7M10 14l1-4 8-8 3 3-8 8z"/>',
  );
  target.innerHTML = `<div class="agent-scroll"><div role="log" aria-label="Chat" aria-live="polite" aria-relevant="additions"></div></div>
  <div class="agent-welcome"><h1></h1><div class="agent-starters"><button type="button" data-ask="Daily report">Daily report</button></div></div>
  <div class="agent-compose">
    <div role="status"></div>
    <form data-search autocomplete="off">
      <button type="button" data-add aria-label="More actions" aria-expanded="false">${plus}</button>
      <textarea rows="1" maxlength="320" aria-label="Ask about bookings" placeholder="Ask Aroha"></textarea>
      <button type="button" data-tools aria-expanded="false">Tools ${icon('<path d="M6 9l6 6 6-6"/>')}</button>
      <button class="agent-send" aria-label="Send message" type="submit">${arrow}</button>
    </form>
    <div class="agent-switch" role="group" aria-label="Conversation mode">
      <button type="button" data-chat aria-pressed="true">Chat</button>
      <button type="button" data-tasks aria-pressed="false">Tasks</button>
      <button type="button" data-reset aria-label="New chat" title="New chat">${resetIcon}</button>
    </div>
    <div class="agent-tool-list" hidden aria-label="Booking tasks">
      ${buttons.map((label) => `<button type="button" data-ask="${label}">${label}</button>`).join("")}
    </div>
  </div>
  <small class="agent-note">${manager ? "Review changes before confirming." : "Read-only access."} Keep ID details out of chat.</small>`;
  const find = (s) => target.querySelector(s);
  const log = find('[role="log"]'),
    status = find('[role="status"]'),
    form = find("form"),
    input = find("textarea");
  find("h1").textContent = options.firstName
    ? "Hello, " + options.firstName
    : "How can I help?";
  const tools = find(".agent-tool-list");
  function showTools(open, shortcuts = false) {
    tools.hidden = !open;
    tools
      .querySelectorAll("button")
      .forEach(
        (button) =>
          (button.hidden =
            shortcuts &&
            ![
              "New booking",
              "Upload ID",
              "Find guest",
              "Review requests",
              "Room status",
            ].includes(button.dataset.ask)),
      );
    find("[data-chat]").setAttribute("aria-pressed", String(!open));
    find("[data-tasks]").setAttribute("aria-pressed", String(open));
    find("[data-tools]").setAttribute(
      "aria-expanded",
      String(open && !shortcuts),
    );
    find("[data-add]").setAttribute("aria-expanded", String(open && shortcuts));
    if (open)
      tools
        .querySelector("button:not([hidden])")
        ?.focus({ preventScroll: true });
  }
  find("[data-tools]").onclick = find("[data-tasks]").onclick = () =>
    showTools(tools.hidden);
  find("[data-chat]").onclick = () => {
    showTools(false);
    input.focus();
  };
  find("[data-add]").onclick = () => showTools(tools.hidden, true);
  target.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !tools.hidden) {
      showTools(false);
      input.focus();
    }
  });
  target.addEventListener("pointerdown", (event) => {
    if (
      !tools.hidden &&
      !event.target.closest(
        ".agent-tool-list,[data-tasks],[data-add],[data-tools]",
      )
    )
      showTools(false);
  });
  target.addEventListener("focusout", (event) => {
    if (
      !tools.hidden &&
      event.relatedTarget &&
      !target.contains(event.relatedTarget)
    )
      showTools(false);
  });
  input.oninput = () => {
    const hasText = !!input.value.trim();
    form.classList.toggle("has-text", hasText);
    form
      .querySelector("[type=submit]")
      .setAttribute("aria-label", hasText ? "Send message" : "Show tasks");
  };
  input.oninput();
  let session = {},
    generation = 0,
    busy = false;
  const current = (g) => target.isConnected && generation === g;
  function reset() {
    generation++;
    session = {};
    busy = false;
    log.replaceChildren();
    showTools(false);
    target.classList.remove("has-chat");
    find(".agent-welcome").hidden = false;
    form.reset();
    input.oninput();
    form.querySelector("[type=submit]").disabled = false;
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
    showTools(false);
    target.classList.add("has-chat");
    find(".agent-welcome").hidden = true;
    form.querySelector("[type=submit]").disabled = true;
    const previous = log.querySelectorAll("button:enabled");
    previous.forEach((b) => (b.disabled = true));
    if (label) message(label);
    studioStatus(status, "Checking Studio…", true);
    scroll();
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
        form.querySelector("[type=submit]").disabled = false;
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
    input.oninput();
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
    if (input.value.trim()) void ask(input.value.trim());
    else showTools(true);
  };
  input.onkeydown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  };
  target
    .querySelectorAll("[data-ask]")
    .forEach((button) => (button.onclick = () => void ask(button.dataset.ask)));
  if (initial) void ask(initial);
}
