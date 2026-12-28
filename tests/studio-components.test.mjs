import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { studioComponents } from "../scripts/build-studio.mjs";

test("Studio renders Strato controls with local styles and safe native labels", async () => {
  const { parts, css } = await studioComponents();
  const { outputFiles } = await build({
    entryPoints: ["website/studio-kit.mjs"], format: "iife", globalName: "kit",
    bundle: true, write: false, define: { __AROHA_STUDIO__: JSON.stringify(parts) },
  });
  const dom = new JSDOM("", { runScripts: "outside-only" });
  try {
    const { document } = dom.window;
    const kit = dom.window.eval(outputFiles[0].text + "\nkit;");
    const action = kit.studioAction("<img src=x> $& __CONTENT__", "agent-chip");
    assert.equal(action.type, "button");
    assert.equal(action.dataset.dtComponent, "Button");
    assert.equal(action.textContent, "<img src=x> $& __CONTENT__");
    assert.equal(action.querySelector("img"), null);
    document.body.innerHTML = kit.studioPart("surface",
      kit.studioPart("title", "Visits") + kit.studioPart("submit", "Save", "primary", "data-save"));
    const save = document.querySelector("[data-save]");
    assert.equal(save.type, "submit");
    assert.equal(document.querySelector("h1").dataset.dtComponent, "Heading");
    assert.equal(document.querySelector("section").dataset.dtComponent, "Surface");
    for (const part of [action, save, document.querySelector("h1")]) {
      const classes = [...part.classList].filter(name => name.startsWith("_"));
      assert.ok(classes.length && classes.some(name => css.includes("." + name)));
    }
    assert.match(css, /--dt-spacings-size-32:32px/);
    assert.ok(kit.studioIcon("today").includes("ClockIcon"));
  } finally {
    dom.window.close();
  }
});
