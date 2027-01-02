export const appearanceChoices = {
  theme: { light:"Light", dark:"Dark", system:"Match device" },
  heading: { google:"Google Sans", source:"Source Sans 3", system:"System sans", serif:"Georgia" },
  body: { source:"Source Sans 3", google:"Google Sans", system:"System sans" },
  palette: { forest:"Forest", clay:"Clay", slate:"River slate" },
};
export const defaultAppearance = { theme:"light", heading:"google", body:"source", palette:"forest" };
export const appearanceKey = (identity) => "aroha-studio-appearance:" + identity;
export const validAppearance = (raw) => Object.fromEntries(
  Object.entries(defaultAppearance).map(([key, value]) => [key, Object.hasOwn(appearanceChoices[key], raw?.[key]) ? raw[key] : value]),
);
export function readAppearance(identity) {
  try {
    return validAppearance(JSON.parse(localStorage.getItem(appearanceKey(identity))));
  } catch {
    return defaultAppearance;
  }
}
export function applyStudioAppearance(identity, settings = readAppearance(identity)) {
  const data = document.documentElement.dataset;
  if (!identity) {
    for (const key of ["studioTheme", "studioHeading", "studioBody", "studioPalette"]) delete data[key];
    return;
  }
  data.studioTheme = settings.theme;
  data.studioHeading = settings.heading;
  data.studioBody = settings.body;
  data.studioPalette = settings.palette;
}

// The outer Studio and editor are separate documents. Only use the current
// authenticated account's preferences, including changes in a sibling frame.
export function watchStudioAppearance() {
  const root = document.documentElement;
  window.addEventListener("pointerdown", () => root.setAttribute("data-studio-pointer", ""), true);
  window.addEventListener("keydown", () => root.removeAttribute("data-studio-pointer"), true);
  let current;
  window.addEventListener("storage", (event) => {
    if (current && (event.key === null || event.key === appearanceKey(current)))
      applyStudioAppearance(current);
  });
  return (uid) => {
    current = uid;
    applyStudioAppearance(current);
  };
}
