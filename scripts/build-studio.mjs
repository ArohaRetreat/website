import postcss from "postcss";
import { build, transform } from "esbuild";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import tokens from "@dynatrace/strato-design-tokens/variables";

export async function studioComponents() {
  const work = await mkdtemp(join(tmpdir(), "aroha-studio-"));
  const output = join(work, "studio.cjs");
  try {
    await build({
      entryPoints: [fileURLToPath(new URL("./studio-components.jsx", import.meta.url))],
      outfile: output, bundle: true, platform: "node", format: "cjs", jsx: "automatic",
      mainFields: ["module", "main"], define: { "process.env.NODE_ENV": '"production"' },
    });
    const { default: { default: parts } } = await import(pathToFileURL(output).href);
    // These are static fragments. Keep their complete class rules (including
    // hover/focus states) and omit unused variants and layout utilities.
    const markup = [...Object.values(parts).filter(part => typeof part === "string"),
      ...Object.values(parts.icons)].join("");
    const classes = new Set([...markup.matchAll(/class="([^"]+)"/g)]
      .flatMap(match => match[1].split(/\s+/)));
    const styles = postcss.parse(await readFile(join(work, "studio.css"), "utf8"));
    styles.walkRules(rule => {
      const names = [...rule.selector.matchAll(/\.([\w-]+)/g)];
      if (names.length && !names.some(([, name]) => classes.has(name))) rule.remove();
    });
    const css = styles.toString();
    const theme = await readFile(new URL("../website/studio-theme.css", import.meta.url), "utf8");
    // Retain Strato dimensions, type, spacing and motion. Aroha supplies the
    // colour roles and font families, including saved appearance preferences.
    const properties = Object.entries(tokens)
      .filter(([key]) => /^--dt-(?:spacings|borders-radius|typography|timings|easings)-/.test(key)
        && !key.endsWith("-family") && (css.includes(key) || theme.includes(key)))
      .map(([name, value]) => name + ":" + value).join(";");
    const { code } = await transform(css + "\n:root{" + properties + "}\n" + theme, {
      loader: "css", minify: true, target: "es2022",
    });
    return { parts, css: code };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
