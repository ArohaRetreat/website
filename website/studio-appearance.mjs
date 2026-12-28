const appearanceChoices = {
  theme: { light:"Light", dark:"Dark", system:"Device" },
  heading: { google:"Google Sans", source:"Source Sans 3", system:"System sans", serif:"Georgia" },
  body: { source:"Source Sans 3", google:"Google Sans", system:"System sans" },
  palette: { forest:"Forest", clay:"Clay", slate:"River slate" },
};
const defaultAppearance = { theme:"light", heading:"google", body:"source", palette:"forest" };
const appearanceKey = (identity) => "aroha-studio-appearance:" + identity;
const validAppearance = (raw) => Object.fromEntries(
  Object.entries(defaultAppearance).map(([key, value]) => [key, Object.hasOwn(appearanceChoices[key], raw?.[key]) ? raw[key] : value]),
);
function readAppearance(identity) {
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

export { readAppearance, appearanceChoices, defaultAppearance, appearanceKey, validAppearance };

// Studio modules are separate same-origin documents. Read only the signed-in
// host's preference and update already mounted modules on a Settings change.
export function followStudioAppearance() {
  let current;
  window.addEventListener("storage", ({ key }) => {
    if (current && (key === null || key === appearanceKey(current))) {
      applyStudioAppearance(current);
    }
  });
  return (identity) => {
    current = identity;
    applyStudioAppearance(current);
  };
}
