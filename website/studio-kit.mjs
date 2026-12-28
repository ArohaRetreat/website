// esbuild supplies the static Strato parts in the three Studio entrypoints.
// Isolated DOM tests can still exercise handlers without the asset build.
const kit = typeof __AROHA_STUDIO__ === "undefined" ? null : __AROHA_STUDIO__;
const tags = { title:"h1", section:"h2", text:"p", surface:"section", actions:"div" };

export function studioIcon(id) {
  return kit?.icons[id] || "";
}

// Only trusted view templates go in these slots. Escape all values from
// records at the call site, or use studioAction for a plain text label.
export function studioPart(type, content, cls = "", attributes = "") {
  const tag = tags[type] || "button";
  const template = kit?.[type] ??
    `<${tag} class=""${type === "submit" ? ' type="submit"' : tag === "button" ? ' type="button"' : ""}>__CONTENT__</${tag}>`;
  const [before, after] = template.split("__CONTENT__");
  return before.replace('class="', () => attributes + ' class="' + cls + ' ') + content + after;
}

export function studioAction(label, cls = "", variant = "secondary") {
  const template = document.createElement("template");
  template.innerHTML = studioPart(variant, "", cls);
  const button = template.content.firstElementChild;
  (button.querySelector(".strato-button-label") || button).textContent = label;
  return button;
}
