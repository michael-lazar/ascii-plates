import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import type { Plugin } from "vite";

/**
 * Writes licenses/npm-packages.txt into the build: the name, version,
 * license and license text of every npm package whose code ended up in
 * the bundle, so MIT's and the like's "include this notice" travels with
 * the app as dependencies change. Hand-written notices for what is not an
 * npm package (the tool icons, the homepage link's font) sit beside it in
 * public/licenses. A bundled package with no license file stops the build,
 * so a notice is never silently missing.
 */
export function licenses(): Plugin {
  return {
    name: "licenses",
    apply: "build",
    generateBundle(_options, bundle) {
      const roots = new Set<string>();
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        for (const [id, module] of Object.entries(output.modules)) {
          if (module.renderedLength === 0) continue;
          const root = packageRoot(id);
          if (root) roots.add(root);
        }
      }

      const entries = [...roots].map(describe).sort((a, b) => a.name.localeCompare(b.name));
      const missing = entries.filter((entry) => !entry.text);
      if (missing.length > 0) {
        this.error(`No license file found for ${missing.map((entry) => entry.name).join(", ")}`);
      }

      const body = entries
        .map((entry) =>
          [
            `${entry.name} ${entry.version}`,
            `License: ${entry.license}`,
            ...(entry.url ? [entry.url] : []),
            "",
            entry.text.trim(),
          ].join("\n"),
        )
        .join(`\n\n${"-".repeat(72)}\n\n`);

      this.emitFile({
        type: "asset",
        fileName: "licenses/npm-packages.txt",
        source: `The npm packages bundled into Ascii Plates, and their licenses.\n\n${"=".repeat(72)}\n\n${body}\n`,
      });
    },
  };
}

/** The folder of the package a bundled file belongs to, if it is from node_modules. */
function packageRoot(id: string): string | null {
  const file = id.replace(/^\0/, "").split("?")[0] ?? "";
  const marker = `${sep}node_modules${sep}`;
  const at = file.lastIndexOf(marker);
  if (at === -1) return null;
  const rest = file.slice(at + marker.length).split(sep);
  const depth = rest[0]?.startsWith("@") ? 2 : 1;
  const root = file.slice(0, at + marker.length) + rest.slice(0, depth).join(sep);
  return existsSync(join(root, "package.json")) ? root : findUp(dirname(file));
}

/** The nearest folder at or above `dir` with a named package.json. */
function findUp(dir: string): string | null {
  for (let current = dir; current !== dirname(current); current = dirname(current)) {
    const manifest = join(current, "package.json");
    if (existsSync(manifest) && JSON.parse(readFileSync(manifest, "utf8")).name) return current;
  }
  return null;
}

function describe(root: string): {
  name: string;
  version: string;
  license: string;
  url: string;
  text: string;
} {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const repository =
    typeof manifest.repository === "string" ? manifest.repository : manifest.repository?.url;
  const file = readdirSync(root).find((name) => /^(licen[cs]e|copying)(\.|$)/i.test(name));
  return {
    name: manifest.name,
    version: manifest.version,
    license: typeof manifest.license === "string" ? manifest.license : "see below",
    url: manifest.homepage ?? repository ?? "",
    text: file ? readFileSync(join(root, file), "utf8") : "",
  };
}
