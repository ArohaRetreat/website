import { sampleData } from "./sample-data.mjs";
import { mountHostOperations } from "../host-operations.mjs";
import {
  openStudioBooking,
  escape as e,
  mountFrontDesk,
  studioPageHeader,
} from "../frontdesk.mjs";
import { mountStudioDashboard } from "../studio-views.mjs";
import { mountAgent } from "../host-agent/agent.mjs";

// Only the authenticated pre-production entry imports this module. Keep the
// operational navigation and all live callbacks outside the sample workspace.
export function startSamples(workspace, manager, exit, playMotion) {
  const shell = document.createElement("div");
  shell.className =
    "workspace studio-surface agent-shell rail-collapsed sample-studio";
  workspace.replaceWith(shell);
  let source = sampleData(manager);
  const header = document.createElement("header");
  header.className = "topbar";
  header.innerHTML =
    '<strong>Sample data</strong><button type="button" data-swap></button><button type="button" data-restart>Reset</button><button type="button" data-exit>Exit</button>';
  const swap = header.querySelector("[data-swap]");
  const fresh = (node) => {
    shell.replaceChildren(header, node);
    node.tabIndex = -1;
    node.focus({ preventScroll: true });
  };
  const openBooking = (id, trigger, initialSection, onChanged = desk) =>
    openStudioBooking({
      id,
      trigger,
      initialSection,
      onChanged,
      api: source.api,
      call: source.call,
      manager,
      sample: { asOf: source.asOf },
    });
  function chat(initial) {
    const main = document.createElement("main");
    main.id = "main";
    main.dataset.hostAgent = "";
    main.setAttribute("data-dt-mask", "");
    fresh(main);
    swap.textContent = "Front desk";
    swap.onclick = desk;
    mountAgent(main, {
      ...source,
      initial,
      samplePrompts: manager
        ? [
            "Departures then check out",
            "Room status",
            "Loyalty points for Mira then show their bookings",
          ]
        : ["Room status"],
      playMotion,
      openBooking,
      sample: true,
      identityEnabled: false,
    });
  }
  // Never pass a sample destination to the signed-in routing layer.
  const views = new Map([
    ["dashboard", "Front desk"],
    ["today", "Today’s visits"],
    ["overview", "Requests & quotes"],
    ["reservations", "All bookings"],
    ["inventory", "Cottages & spaces"],
    ["offers", "Promotions"],
    ...(manager
      ? [
          ["guests", "Guests & loyalty"],
          ["payments", "Payment ledger"],
          ["feedback", "Private feedback"],
        ]
      : []),
  ]);
  function picker(tab) {
    const label = document.createElement("label");
    label.className = "sample-picker";
    label.textContent = "Browse samples";
    const select = document.createElement("select");
    select.dataset.mdReady = "";
    select.dataset.samplePage = "";
    for (const [key, name] of views) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = name;
      option.selected = tab === key;
      select.append(option);
    }
    select.onchange = () => browse(select.value);
    label.append(select);
    return label;
  }
  function browse(tab) {
    if (!views.has(tab)) return;
    if (tab === "dashboard") return desk();
    const page = document.createElement("div");
    page.className = "page";
    page.dataset.studioPage = tab;
    page.innerHTML = `<main id="main" data-dt-mask>${studioPageHeader(tab)}<div data-examples></div></main>`;
    page.querySelector("main").prepend(picker(tab));
    const area = page.querySelector("[data-examples]");
    fresh(page);
    swap.textContent = "Front desk";
    swap.onclick = desk;
    if (["today", "overview", "reservations"].includes(tab)) {
      area.dataset.frontdesk = "";
      void mountFrontDesk(area, {
        sample: true,
        ...source,
        tab,
        openBooking,
        initialView: {
          today: "arrivals",
          overview: "review",
          reservations: "all",
        }[tab],
      });
    } else if (tab === "payments" || tab === "feedback") {
      area.dataset.hostOperations = "";
      void mountHostOperations(area, { ...source, tab, openBooking });
    } else if (tab === "inventory") {
      area.className = "inventory-grid";
      area.innerHTML = source
        .rooms()
        .map((unit) => {
          const state = !unit.active
            ? "closed"
            : unit.ready
              ? "ready"
              : "cleaning";
          return `<article class="workspace-card cottage-card"><div class="workspace-actions">
          <i class="cottage-door" aria-hidden="true" data-state="${state}"></i>
          <span class="badge ${state === "ready" ? "green" : ""}">${{ closed: "Closed", ready: "Ready", cleaning: "Needs cleaning" }[state]}</span></div>
          <h2>${e(unit.name)}</h2></article>`;
        })
        .join("");
    } else if (tab === "offers") {
      area.className = "offers-grid";
      area.innerHTML = `<article class="offer-card"><small>Sample invitation code</small><h2>FARM15</h2><p>15% off a stay</p></article>
        <article class="offer-card"><small>Sample invitation code</small><h2>RETURN500</h2><p>₹500 off a stay</p></article>`;
    } else if (tab === "guests") {
      area.className = "inventory-grid";
      for (const guest of source.guests()) {
        const card = document.createElement("article");
        card.className = "workspace-card";
        card.innerHTML = `<h2>${e(guest.name)}</h2><p>Loyalty credits · ${guest.creditsAvailable}</p><div class="workspace-actions"></div>`;
        area.append(card);
        void source
          .call("listCustomerReservations", { id: guest.id })
          .then(({ items }) => {
            for (const visit of items) {
              const button = document.createElement("button");
              button.type = "button";
              button.className = "outline-button";
              button.textContent = visit.reference;
              button.onclick = () =>
                openBooking(visit.id, button, "overview", () => browse(tab));
              card.querySelector(".workspace-actions").append(button);
            }
          });
      }
    }
  }

  function desk() {
    const page = document.createElement("div");
    page.className = "page";
    page.innerHTML =
      '<main id="main" data-dt-mask><div data-studio-dashboard></div></main>';
    page.querySelector("main").prepend(picker("dashboard"));
    fresh(page);
    swap.textContent = "Agent";
    swap.onclick = () => chat();
    void mountStudioDashboard(page.querySelector("[data-studio-dashboard]"), {
      ...source,
      openBooking,
      sample: true,
    });
  }
  shell.onclick = (event) => {
    event.stopPropagation();
    const button = event.target.closest("button");
    if (!button) return;
    const { queue, hostTab, prompt } = button.dataset;
    if (!queue && !prompt && views.has(hostTab)) return browse(hostTab);
    const task =
      prompt ||
      {
        arrivals: "Arrivals today",
        departures: "Departures today",
        review: "Review requests",
        in_house: "In house",
      }[queue];
    if (task) chat(task);
  };
  header.querySelector("[data-restart]").onclick = () => {
    source = sampleData(manager);
    desk();
  };
  header.querySelector("[data-exit]").onclick = exit;
  desk();
}
