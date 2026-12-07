/**
 * Screenshots of the desktop app, for picking the ones the README uses.
 *
 *   npm run build:all && node scripts/screenshots.ts [out-dir]
 *
 * Whole windows are taken by macOS itself (`screencapture -l`), which
 * gives them the system's rounded corners and shadow. The app's own
 * windows and panels are cut out of the page and given the same frame
 * here. The canvas is left empty throughout.
 *
 * The app's windows appear on screen while this runs, and the terminal
 * needs the Screen Recording permission for the whole-window shots.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium, type Locator } from "@playwright/test";
import { launchApp, sendMenuCommand } from "../e2e/app.ts";

const OUT = path.resolve(process.argv[2] ?? "screenshots");
rmSync(OUT, { recursive: true, force: true });
for (const dir of ["windows", "dialogs", "panels"])
  mkdirSync(path.join(OUT, dir), { recursive: true });

/** The built-in themes and hotkey sets, as their editors list them. */
const THEME_NAMES = [
  "Ink",
  "VGA",
  "XTerm",
  "Monokai",
  "Commodore 64",
  "Macintosh II",
  "PICO-8",
  "Sweetie 16",
  "Island Joy 16",
  "Grayscale",
];
const HOTKEY_SET_NAMES = ["Amiga", "CP437", "PETSCII", "Dingbats", "Roguelike"];

/** A row in the Theme or Hotkey Browser's list, whose label may go on to say it is in use. */
const listRow = (name: string) => dialog().locator(`.themes-row[aria-label^="${name}"]`).first();

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const SIZES: [number, number][] = [
  [780, 620],
  [1024, 768],
  [1280, 800],
  [1440, 900],
  [1680, 1050],
];

process.env.ASCII_PLATES_HEADLESS = "0";
const instance = await launchApp();
const { app, window: page } = instance;
const framer = await chromium.launch();
const framePage = await framer.newPage({ deviceScaleFactor: 2 });

const settle = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));
const menu = async (command: string) => {
  await sendMenuCommand(app, command);
  await settle();
};

async function resize(width: number, height: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const [win] = BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id);
      win?.setBounds({ x: 80, y: 60, width: w, height: h });
      win?.focus();
    },
    [width, height],
  );
  await settle(900);
}

/** The whole window, chrome and shadow, as the system draws it. */
async function windowShot(name: string, which: "first" | "last" = "first"): Promise<void> {
  const id = await app.evaluate(({ BrowserWindow }, pick) => {
    const all = BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id);
    return (pick === "first" ? all[0] : all.at(-1))!.getMediaSourceId();
  }, which);
  const target = path.join(OUT, "windows", `${name}.png`);
  execFileSync("screencapture", ["-x", `-l${id.split(":")[1]}`, target]);
  console.log(`windows/${name}.png`);
}

/** Part of the page, framed with rounded corners and a shadow like a macOS window shot. */
async function elementShot(
  dir: string,
  name: string,
  locator: Locator,
  radius = 10,
): Promise<void> {
  await locator.waitFor({ state: "visible" });
  await settle(300);
  const png = await locator.screenshot({ animations: "disabled", scale: "device" });
  const box = (await locator.boundingBox())!;
  const pad = 56;
  await framePage.setViewportSize({
    width: Math.ceil(box.width + pad * 2),
    height: Math.ceil(box.height + pad * 2 + 16),
  });
  await framePage.setContent(`<style>
    html, body { margin: 0; background: transparent; }
    body { padding: ${pad}px ${pad}px ${pad + 16}px; }
    img {
      display: block; width: ${box.width}px; height: ${box.height}px;
      border-radius: ${radius}px;
      box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.3), 0 22px 44px rgba(0, 0, 0, 0.45);
    }
  </style><img src="data:image/png;base64,${png.toString("base64")}">`);
  await framePage.locator("img").evaluate((img: HTMLImageElement) => img.decode());
  const target = path.join(OUT, dir, `${name}.png`);
  await framePage.screenshot({ path: target, omitBackground: true });
  console.log(`${dir}/${name}.png`);
}

const dialog = () => page.locator(".modal, .panel-floating").last();

async function closeDialogs(): Promise<void> {
  for (let i = 0; i < 4 && (await page.locator(".modal, .panel-floating").count()) > 0; i++) {
    await page.keyboard.press("Escape");
    await settle(250);
  }
  const left = page.locator(".modal .panel-dock, .panel-floating .panel-dock");
  while ((await left.count()) > 0) {
    await left.first().click();
    await settle(250);
  }
}

/** One of the app's own windows, alone and over the whole window. */
async function dialogShot(name: string, target: Locator = dialog()): Promise<void> {
  await elementShot("dialogs", name, target);
  await windowShot(`with-${name}`);
}

/** Open a window of the app's own, shoot it, and close it. */
async function appWindow(
  name: string,
  open: () => Promise<void>,
  { wait = 600, target = dialog, close = closeDialogs } = {},
): Promise<void> {
  await open();
  await settle(wait);
  await dialogShot(name, target());
  await close();
}

/** Drag through points given as fractions of an element's box. */
async function drag(locator: Locator, points: [number, number][]): Promise<void> {
  const box = (await locator.boundingBox())!;
  const at = ([x, y]: [number, number]) => [box.x + x * box.width, box.y + y * box.height] as const;
  await page.mouse.move(...at(points[0]!));
  await page.mouse.down();
  for (const point of points.slice(1)) await page.mouse.move(...at(point), { steps: 8 });
  await page.mouse.up();
}

type Stroke = [number, number][];

/** Points around part of an ellipse. */
function arc(cx: number, cy: number, rx: number, ry: number, from = 0, to = 2 * Math.PI): Stroke {
  return Array.from({ length: 25 }, (_, i): [number, number] => {
    const angle = from + ((to - from) * i) / 24;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  });
}

const PI = Math.PI;

/**
 * Drawings for Character Lookup, in the cell's own terms: u across the
 * cell (both cells, for a wide one) and v down it. Each was tried among
 * many and kept for finding what it looks like; a spiral, a house, a fish,
 * a cloud or a face found nothing much.
 */
const LOOKUP_SHAPES: { name: string; wide: boolean; strokes: Stroke[] }[] = [
  {
    name: "plus",
    wide: false,
    strokes: [
      [
        [0.5, 0.2],
        [0.5, 0.8],
      ],
      [
        [0.1, 0.5],
        [0.9, 0.5],
      ],
    ],
  },
  {
    name: "backslash",
    wide: false,
    strokes: [
      [
        [0.1, 0.1],
        [0.9, 0.9],
      ],
    ],
  },
  {
    name: "tilde",
    wide: false,
    strokes: [
      Array.from({ length: 41 }, (_, i): [number, number] => [
        0.05 + (0.9 * i) / 40,
        0.5 - 0.08 * Math.sin((2 * PI * i) / 40),
      ]),
    ],
  },
  {
    name: "omega",
    wide: false,
    strokes: [
      [
        [0.1, 0.8],
        [0.3, 0.8],
        ...arc(0.5, 0.5, 0.35, 0.28, 0.65 * PI, 2.35 * PI),
        [0.7, 0.8],
        [0.9, 0.8],
      ],
    ],
  },
  {
    name: "triangle",
    wide: false,
    strokes: [
      [
        [0.15, 0.25],
        [0.9, 0.5],
        [0.15, 0.75],
        [0.15, 0.25],
      ],
    ],
  },
  {
    name: "diamond",
    wide: false,
    strokes: [
      [
        [0.5, 0.2],
        [0.9, 0.5],
        [0.5, 0.8],
        [0.1, 0.5],
        [0.5, 0.2],
      ],
    ],
  },
  {
    name: "check",
    wide: false,
    strokes: [
      [
        [0.1, 0.5],
        [0.4, 0.75],
        [0.9, 0.2],
      ],
    ],
  },
  {
    name: "arrow",
    wide: false,
    strokes: [
      [
        [0.05, 0.5],
        [0.95, 0.5],
      ],
      [
        [0.6, 0.35],
        [0.95, 0.5],
        [0.6, 0.65],
      ],
    ],
  },
  { name: "circle", wide: false, strokes: [arc(0.5, 0.5, 0.35, 0.18)] },
  {
    name: "tee",
    wide: false,
    strokes: [
      [
        [0, 0.5],
        [1, 0.5],
      ],
      [
        [0.5, 0.5],
        [0.5, 1],
      ],
    ],
  },
  {
    name: "s",
    wide: false,
    strokes: [
      [
        ...arc(0.5, 0.33, 0.3, 0.17, -0.1 * PI, -1.5 * PI),
        ...arc(0.5, 0.67, 0.3, 0.17, -0.5 * PI, 0.9 * PI),
      ],
    ],
  },
  {
    name: "crescent",
    wide: true,
    strokes: [
      [
        ...arc(0.5, 0.5, 0.35, 0.4, -0.5 * PI, -1.5 * PI),
        ...arc(0.62, 0.5, 0.22, 0.4, 0.5 * PI, 1.5 * PI).slice(1),
      ],
    ],
  },
  {
    name: "heart",
    wide: true,
    strokes: [
      Array.from({ length: 49 }, (_, i): [number, number] => {
        const t = (i / 48) * 2 * PI;
        const x = 16 * Math.sin(t) ** 3;
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        return [0.5 + (0.4 * x) / 17, 0.5 - (0.42 * y) / 17];
      }),
    ],
  },
  {
    name: "star",
    wide: true,
    strokes: [
      Array.from({ length: 11 }, (_, i): [number, number] => {
        const angle = -PI / 2 + (i * 4 * PI) / 5;
        return [0.5 + 0.42 * Math.cos(angle), 0.53 + 0.42 * Math.sin(angle)];
      }),
    ],
  },
  {
    name: "lightning",
    wide: true,
    strokes: [
      [
        [0.65, 0.08],
        [0.3, 0.52],
        [0.62, 0.48],
        [0.35, 0.92],
      ],
    ],
  },
  {
    name: "umbrella",
    wide: true,
    strokes: [
      [...arc(0.5, 0.45, 0.4, 0.3, PI, 2 * PI), [0.1, 0.45]],
      [[0.5, 0.15], [0.5, 0.82], ...arc(0.44, 0.82, 0.06, 0.06, 0, PI)],
    ],
  },
];

/** Draw a shape on the Lookup pad, inside the cell it is sized for. */
async function drawOnPad(pad: Locator, strokes: Stroke[], wide: boolean): Promise<void> {
  const box = (await pad.boundingBox())!;
  // A cell is half as wide as the pad is tall.
  const share = ((box.height / 2) * (wide ? 2 : 1)) / box.width;
  const left = (1 - share) / 2;
  for (const stroke of strokes) {
    await drag(
      pad,
      stroke.map(([u, v]): [number, number] => [left + u * share, v]),
    );
  }
}

/** Load a colour into the open Color dialog by its hex. */
async function typeHex(hex: string): Promise<void> {
  const field = dialog().getByLabel("Hex");
  await field.fill(hex);
  // Enter would press OK and close the dialog.
  await field.press("Tab");
  await settle(200);
}

try {
  // A category with something in it, rather than an empty Recent.
  const category = page.getByLabel("Category", { exact: true });
  await category.selectOption("blocks");
  await settle();

  // The main window at each size.
  for (const [width, height] of SIZES) {
    await resize(width, height);
    await windowShot(`main-${width}x${height}`);
  }

  // With the sidebar folded.
  await resize(1280, 800);
  await menu("toggleSidebar");
  await windowShot("sidebar-collapsed-1280x800");
  await menu("toggleSidebar");

  // Other tools in hand, each with its own options bar.
  for (const tool of ["Brush", "Line", "Spline", "Box", "Fill", "Select", "Crop"]) {
    await page.locator(".toolbar").getByLabel(tool, { exact: true }).click();
    await settle(300);
    await windowShot(`tool-${tool.toLowerCase()}-1280x800`);
    await elementShot(
      "panels",
      `tool-options-${tool.toLowerCase()}`,
      page.locator(".tool-options-line"),
      6,
    );
  }
  await page.locator(".toolbar").getByLabel("Text", { exact: true }).click();

  // The app's own windows.
  await resize(1440, 900);

  await menu("showThemes");
  await dialogShot("theme-editor");
  for (const theme of THEME_NAMES) {
    await listRow(theme).click();
    await settle(400);
    await elementShot("dialogs", `theme-editor-${slug(theme)}`, dialog());
  }
  await closeDialogs();

  await menu("showFonts");
  await settle(1500);
  await dialogShot("font-browser");
  await dialog().getByLabel("Mark missing").check();
  await settle(1000);
  await dialogShot("font-browser-mark-missing");
  await dialog().getByRole("tab", { name: "Characters" }).click();
  await settle(1000);
  await dialogShot("font-browser-characters-mark-missing");
  // The switch is on the other tabs only.
  await dialog().getByRole("tab", { name: "Sample" }).click();
  await dialog().getByLabel("Mark missing").uncheck();
  await dialog().getByRole("tab", { name: "Characters" }).click();
  await settle(1000);
  await dialogShot("font-browser-characters");
  await closeDialogs();

  await menu("showHotkeys");
  await settle();
  await dialogShot("hotkey-editor");
  for (const set of HOTKEY_SET_NAMES) {
    await listRow(set).click();
    await settle(400);
    await elementShot("dialogs", `hotkey-editor-${slug(set)}`, dialog());
  }
  await closeDialogs();

  await menu("showTextStyles");
  await settle();
  await dialogShot("fancy-text");
  const styles = dialog().getByLabel("Styles");
  for (const [name, at] of [
    ["fancy-text-middle", 0.4],
    ["fancy-text-more", 0.7],
    ["fancy-text-end", 1],
  ] as const) {
    await styles.evaluate((list, f) => {
      list.scrollTop = (list.scrollHeight - list.clientHeight) * f;
    }, at);
    await settle(300);
    await dialogShot(name);
  }
  await closeDialogs();

  await menu("toggleLookup");
  {
    const lookup = dialog();
    // Until it has indexed every character, it says so in its footer.
    const indexing = page.getByText(/^Indexing characters/);
    await indexing.waitFor({ timeout: 5_000 }).catch(() => {});
    await indexing.waitFor({ state: "detached", timeout: 180_000 });
    await dialogShot("character-lookup", lookup);

    const pad = lookup.getByLabel("Drawing pad");
    const hoverFirst = async () => {
      await lookup.locator(".lookup-hit").first().hover();
      await settle(300);
    };
    for (const shape of LOOKUP_SHAPES) {
      const clear = lookup.getByLabel("Clear drawing");
      if (await clear.isEnabled()) await clear.click();
      await lookup.getByLabel("Wide characters").setChecked(shape.wide);
      await drawOnPad(pad, shape.strokes, shape.wide);
      await settle(800);
      await hoverFirst();
      const name = `character-lookup-${shape.name}`;
      // The whole window for the first of each width; the rest alone.
      if (shape.name === "plus" || shape.name === "crescent") await dialogShot(name, lookup);
      else await elementShot("dialogs", name, lookup);
    }

    // Found by colour.
    await lookup.getByRole("tab", { name: "Color" }).click();
    await settle(300);
    await drag(lookup.getByLabel("Color", { exact: true }).and(page.locator("canvas")), [
      [0.12, 0.3],
    ]);
    await settle(800);
    await hoverFirst();
    await dialogShot("character-lookup-color", lookup);
  }
  await closeDialogs();

  await appWindow("preview", () => menu("togglePreview"), {
    target: () => page.locator(".preview-window"),
    close: () => menu("togglePreview"),
  });
  await appWindow("settings", () => menu("settings"));
  await appWindow("about", () => menu("showAbout"));
  await appWindow("canvas-size", () => menu("canvasSize"));

  await page.getByLabel("Foreground color", { exact: true }).click();
  await settle();
  await typeHex("#3fa7d6");
  await dialogShot("color-dialog-true-color");
  await dialog().getByRole("tab", { name: "256 Color" }).click();
  await settle();
  await dialogShot("color-dialog-256-color");
  await closeDialogs();

  // The character picker floated out beside the canvas.
  await page.getByLabel("Float the Characters panel").click();
  await settle();
  await elementShot("panels", "characters-floating", page.locator(".panel-floating").last());
  await windowShot("with-characters-floating");
  await page.getByLabel("Dock the Characters panel").click();
  await settle();

  // The pieces of the main window, alone.
  await resize(1280, 800);
  const panel = (title: string) =>
    page.locator(".panel").filter({ has: page.getByLabel(`Float the ${title} panel`) });
  for (const title of ["Colors", "Characters", "Layers"]) {
    await elementShot("panels", title.toLowerCase(), panel(title), 6);
  }
  await elementShot("panels", "document", panel("Document"), 6);
  await elementShot("panels", "toolbar", page.locator(".toolbar"), 6);
  await elementShot("panels", "tool-options", page.locator(".tool-options-line"), 6);
  await elementShot("panels", "hotkey-bar", page.locator(".hotkeybar"), 6);
  await elementShot("panels", "status-bar", page.locator(".statusbar"), 6);

  // The character picker on more of the catalogue, in a taller window.
  await resize(1680, 1050);
  await category.selectOption("emoji");
  await settle();
  await page.locator("#char-skin-tone").selectOption("2");
  await settle();
  // The grid draws only the rows in view, so page down until the section is drawn.
  const grid = panel("Characters").locator(".char-grid");
  const people = grid.getByText("People & Body", { exact: true });
  for (let i = 0; i < 100 && (await people.count()) === 0; i++) {
    await grid.evaluate((element) => {
      element.scrollTop += element.clientHeight;
    });
    await settle(100);
  }
  await people.evaluate((header) => {
    header.scrollIntoView({ block: "start" });
  });
  await settle(500);
  await elementShot("panels", "characters-emoji-skin-tone", panel("Characters"), 6);
  await windowShot("characters-emoji-skin-tone-1680x1050");
  const large = panel("Characters").getByRole("button", { name: "2×" });
  await large.click();
  await settle(500);
  await people.evaluate((header) => {
    header.scrollIntoView({ block: "start" });
  });
  await settle(500);
  await elementShot("panels", "characters-emoji-skin-tone-2x", panel("Characters"), 6);
  await large.click();
  for (const query of ["star", "heart", "arrow"]) {
    await page.getByLabel("Search characters").fill(query);
    await settle(800);
    await elementShot("panels", `characters-search-${query}`, panel("Characters"), 6);
  }
  await windowShot("characters-search-1680x1050");
  await page.getByLabel("Search characters").fill("");
  await page.locator("#char-skin-tone").selectOption("");
  await category.selectOption("blocks");
  await resize(1280, 800);

  // Layers with names of their own. They mark the document unsaved, so late.
  for (const [i, name] of ["Sketch", "Sky", "Mountains", "Trees", "Lettering"].entries()) {
    // The first renames the layer a new document starts with.
    if (i > 0) await menu("newLayer");
    await menu("renameLayer");
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(name);
    await page.keyboard.press("Enter");
    await settle(300);
  }
  await elementShot("panels", "layers-named", panel("Layers"), 6);
  await windowShot("layers-named-1280x800");

  // Colors with swatches kept. They mark the document unsaved, so late.
  for (const hex of [
    "#ff6b6b",
    "#ffa94d",
    "#ffd43b",
    "#69db7c",
    "#38d9a9",
    "#4dabf7",
    "#9775fa",
    "#f783ac",
  ]) {
    await page.getByLabel("Add a color").click();
    await settle(300);
    await typeHex(hex);
    await dialog().getByRole("button", { name: "OK" }).click();
    await settle(300);
  }
  await elementShot("panels", "colors-swatches", panel("Colors"), 6);
  await windowShot("swatches-1280x800");

  // A few built-in themes.
  for (const theme of ["vga", "monokai", "c64", "pico8", "mac2"]) {
    await menu(`theme:${theme}`);
    await windowShot(`theme-${theme}-1280x800`);
  }
} finally {
  await framer.close();
  await instance.close();
}
