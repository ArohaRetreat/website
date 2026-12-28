import { studioPart, studioIcon, studioAction } from "../studio-kit.mjs";
import { plan } from "./planner.mjs";
import { response } from "./render.mjs";
import { guests } from "./skills/guests.mjs";
import { reservations, selectBooking } from "./skills/reservations.mjs";
import { dispatch, instrument, instruction } from "./skills/index.mjs";
import { studioStatus } from "../studio-feedback.mjs";

const prompts = [
  "Arrivals today",
  "In house",
  "Departures today",
  "Review requests",
  "Room status",
  "Daily report",
];
export function mountAgent(target, options) {
  const { manager, identityEnabled, openBooking, openManual, initial } =
    options;
  const buttons = [
    ...prompts,
    ...(manager
      ? [
          "Find guest",
          "Loyalty points",
          ...(openManual ? ["New booking"] : []),
          ...(identityEnabled ? ["Upload ID"] : []),
        ]
      : []),
  ];
  const starters = options.sample ? ["Daily report", ...options.samplePrompts] :
    ["Arrivals today", "Departures today", "Room status", "Daily report"];
  const starterIcons = ["calendar", "today", "inventory", "report"];
  target.innerHTML = `<div class="agent-scroll"><div role="log" aria-label="Chat" aria-live="polite" aria-relevant="additions"></div></div>
  <div class="agent-welcome">
    ${studioPart("title", "")}
    ${studioPart("text", "What would you like to check?", "agent-intro")}
    <div class="agent-starters"></div>
  </div>
  <div class="agent-compose">
    <div role="status"></div>
    <form data-search autocomplete="off">
      <button type="button" data-add aria-label="More actions" aria-expanded="false">${studioIcon("plus")}</button>
      <textarea rows="1" maxlength="320" aria-label="Ask about bookings" placeholder="Ask Aroha"></textarea>
      <button type="button" data-tools aria-expanded="false">Tools ${studioIcon("down")}</button>
      <button class="agent-send" aria-label="Send message" type="submit">${studioIcon("send")}</button>
    </form>
    <div class="agent-switch" role="group" aria-label="Conversation mode">
      <button type="button" data-chat aria-pressed="true">Chat</button>
      <button type="button" data-tasks aria-pressed="false">Tasks</button>
      <button type="button" data-reset aria-label="New chat" title="New chat">${studioIcon("reset")}</button>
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
  if (options.sample) {
    find("h1").textContent = "Explore sample visits";
    find(".agent-note").textContent =
      "Practice only. Reset restores the sample visits.";
  }
  starters.forEach((prompt,index) => {
    const button = studioAction(prompt, "studio-prompt");
    button.dataset.ask = prompt;
    const icon = options.sample ? ["report","today","inventory","guests"][index] : starterIcons[index];
    if (icon) button.insertAdjacentHTML("afterbegin", studioIcon(icon));
    find(".agent-starters").append(button);
  });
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
  // Keep the composer anchored through the welcome ↔ thread change. Never
  // animate keyboard navigation, user scrolling or individual keystrokes.
  const composer = find(".agent-compose");
  function showThread(active) {
    if (target.classList.contains("has-chat") === active) return;
    const previous = composer.getBoundingClientRect().top;
    target.classList.toggle("has-chat", active);
    find(".agent-welcome").hidden = active;
    const offset = previous - composer.getBoundingClientRect().top;
    if (Math.abs(offset) > 1)
      options.playMotion?.(
        "agent-composer",
        composer,
        [{ transform: "translateY(" + offset + "px)" }, { transform: "none" }],
        240,
      );
  }
  function reset() {
    generation++;
    session = {};
    busy = false;
    log.replaceChildren();
    showTools(false);
    showThread(false);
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
  async function run(work, label, tasks = []) {
    if (busy || !target.isConnected) return;
    busy = true;
    const g = ++generation;
    showTools(false);
    showThread(true);
    form.querySelector("[type=submit]").disabled = true;
    const previous = log.querySelectorAll("button:enabled");
    previous.forEach((b) => (b.disabled = true));
    if (label) message(label);
    studioStatus(status, "Checking Studio…", true);
    scroll();
    const view = response(log, run),
      block = log.lastElementChild;
    const state = session;
    const { activity } = view;
    let stopped = false;
    const ctx = {
      ...options,
      ...view,
      session: state,
      choose(...args) {
        // Keep controls with their own step. Earlier shortcuts must not consume a pending choice.
        if (!state.plan?.length || state.choices.length || state.review)
          return view.choose(...args);
      },
      download: view.download.bind(view),
      ...instrument(options, activity, () => current(g)),
      stop(text) {
        state.plan = [];
        stopped = true;
        view.say(text);
      },

      guest: (task) => guests(ctx, task),
      list: (task) => reservations(ctx, task),
      review: (b, trigger, section) =>
        openBooking(
          b.id,
          trigger,
          section,
          (saved) => {
            if (!current(g)) return;
            log.querySelectorAll("button").forEach((button) => {
              button.disabled = true;
              button.onclick = null;
            });
            const update = response(log, run);
            const outcome =
              {
                identity: "ID photo saved for review",
                checkout: "Guest checked out",
                checkin: "Guest checked in",
                payments: "Payments updated",
              }[saved] || "Booking updated";
            update.say("**" + outcome + ".**");
            if (
              session.plan?.length &&
              section === session.review &&
              saved === section
            ) {
              const remaining = session.plan;
              update.choose(
                "Continue · " + instruction(remaining[0]),
                (fresh) => begin(remaining, fresh),
              );
            }
            update.choose("Refresh " + b.reference, (fresh) =>
              selectBooking(fresh, b),
            );
            scroll();
          },
          () => {
            if (current(g)) denied();
          },
        ),
    };

    try {
      if (tasks.length) activity.plan(tasks.map(instruction));
      state.choices = [];
      state.queueChoices = false;
      if (!tasks.length && state.review) {
        // Review controls may open panels but must never start queued reads themselves.
        const pending = state.plan;
        state.plan = [];
        await work(ctx);
        if (current(g) && !block.childNodes.length) state.plan = pending;
        else if (state.review && !state.plan?.length && state.choices.length)
          state.review = null;
      } else {
        await work(ctx);
      }
      while (
        current(g) &&
        state.plan?.length &&
        !state.awaiting &&
        !state.review &&
        block.childNodes.length
      ) {
        // A queue can stay selectable while unrelated operational totals load.
        // Never carry a guest match through a different task.
        const choices = state.choices;
        if (
          choices.length &&
          (!state.queueChoices ||
            !["rooms", "summary", "report"].includes(state.plan[0].kind))
        )
          break;
        view.separate();
        await begin(state.plan, ctx);
        if (choices.length) state.choices = choices;
      }
      if (!current(g)) return;
      const waiting = state.awaiting || state.choices.length;
      activity.finish(
        stopped
          ? "Stopped"
          : waiting
            ? "Your choice"
            : state.review
              ? "Review needed"
              : "Complete",
        (state.plan || []).map(instruction),
      );
      if (!block.childNodes.length) {
        previous.forEach((b) => (b.disabled = false));
      } else {
        previous.forEach((b) => (b.onclick = null));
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
      activity.finish("Stopped", []);
      block.querySelectorAll("button").forEach((b) => {
        b.disabled = true;
        b.onclick = null;
      });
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
  function begin([task, ...rest], ctx) {
    const state = ctx.session;
    state.plan = rest;
    state.choices = [];
    state.awaiting = null;
    state.review = null;
    return dispatch(task, ctx);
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

    return run((ctx) => begin(tasks, ctx), text, tasks);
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
