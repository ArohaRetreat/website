import { sampleData } from "./sample-data.mjs";
import { openStudioBooking } from "../frontdesk.mjs";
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
  function desk() {
    const page = document.createElement("div");
    page.className = "page";
    page.innerHTML =
      '<main id="main" data-dt-mask><div data-studio-dashboard></div></main>';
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
    const task =
      prompt ||
      {
        arrivals: "Arrivals today",
        departures: "Departures today",
        review: "Review requests",
        in_house: "In house",
      }[queue] ||
      { reservations: "All bookings", guests: "Find guest" }[hostTab];
    if (task) chat(task);
  };
  header.querySelector("[data-restart]").onclick = () => {
    source = sampleData(manager);
    desk();
  };
  header.querySelector("[data-exit]").onclick = exit;
  desk();
}
