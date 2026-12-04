/**
 * The agent bridge, end to end: the real `plates` command talking to the
 * real app over its socket.
 *
 * What the unit tests cannot see is the wiring: that the socket is where
 * the command looks for it, that a request reaches the right window's
 * page and comes back, and that what the command writes to disk is what
 * the page drew.
 */

import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { type LaunchedApp, launchApp, sendMenuCommand } from "./app";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLATES = path.join(ROOT, "bin", "plates.js");

/** Short, since a Unix socket's path may be no longer than about a hundred characters. */
const SOCKET = path.join(tmpdir(), `ap-agent-${process.pid}.sock`);

let instance: LaunchedApp;

interface Ran {
  code: number;
  stdout: string;
  stderr: string;
}

/** Run the command. Never rejects: a refusal is an exit code to look at. */
function plates(...args: string[]): Promise<Ran> {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [PLATES, "--socket", SOCKET, ...args],
      { encoding: "utf8" },
      (error, stdout, stderr) => {
        const code = error ? (typeof error.code === "number" ? error.code : 1) : 0;
        resolve({ code, stdout, stderr });
      },
    );
  });
}

/** Run the command and read what it printed as JSON. Fails the test if it was refused. */
async function ask<T = Record<string, unknown>>(...args: string[]): Promise<T> {
  const ran = await plates(...args);
  expect(ran.stderr, ran.stderr).not.toContain("not running");
  expect(ran.code, ran.stderr).toBe(0);
  return JSON.parse(ran.stdout) as T;
}

async function launch(bridge = true): Promise<void> {
  process.env.ASCII_PLATES_SOCKET = SOCKET;
  if (bridge) process.env.ASCII_PLATES_AGENT = "1";
  else delete process.env.ASCII_PLATES_AGENT;
  instance = await launchApp();
}

const RULE = `edit((tx, ctx, put) => {
  for (let x = 2; x < 8; x++) put(x, 1, { ...brush, char: "#" });
});`;

test.afterEach(async () => {
  await instance?.close();
  delete process.env.ASCII_PLATES_AGENT;
  delete process.env.ASCII_PLATES_SOCKET;
});

test.describe("with the bridge on", () => {
  test.beforeEach(async () => {
    await launch();
  });

  test("lists the open document and describes it", async () => {
    const windows = await ask<{ fileName: string; front: boolean }[]>("windows");
    expect(windows).toHaveLength(1);
    expect(windows[0]).toMatchObject({ fileName: "Untitled", front: true });

    const state = await ask<{ canvas: { width: number }; layers: unknown[]; tool: string }>(
      "state",
    );
    expect(state.canvas.width).toBeGreaterThan(0);
    expect(state.layers).toHaveLength(1);
  });

  test("runs a script as one step the window can undo", async () => {
    const ran = await plates("run", "-e", RULE, "--label", "Rule a line");
    expect(ran.code, ran.stderr).toBe(0);
    expect(ran.stderr).toContain("Untitled");
    expect(JSON.parse(ran.stdout)).toMatchObject({
      step: "Automation: Rule a line",
      changed: { cells: 6, bounds: { x: 2, y: 1, width: 6, height: 1 } },
    });
    await expect(instance.window.locator(".status-message").first()).toHaveText(
      "Automation: Rule a line",
    );

    const drawn = await plates("view", "--layer", "active", "--rect", "0,1,10,1", "--no-rulers");
    expect(drawn.stdout).toBe("  ######  \n");

    await sendMenuCommand(instance.app, "undo");
    await expect
      .poll(
        async () =>
          (await plates("view", "--layer", "active", "--rect", "0,1,10,1", "--no-rulers")).stdout,
      )
      .toBe("          \n");
  });

  test("reads the reference image's colours in the page", async () => {
    // Red on the left half, blue on the right.
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10">' +
      '<rect width="10" height="10" fill="#ff0000"/><rect x="10" width="10" height="10" fill="#0000ff"/></svg>';
    const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    await ask(
      "run",
      "--args",
      JSON.stringify({ src }),
      "-e",
      `
store.setReferenceImage(args.src, 20, 10, 0.5);`,
    );
    const ran = await ask<{ result: string[] }>(
      "run",
      "-e",
      `
const r = await reference();
const { x, y, width, height } = r.rect;
return [hex(r.at(x + width * 0.25, y + height / 2)), hex(r.at(x + width * 0.75, y + height / 2))];`,
    );
    expect(ran.result).toEqual(["#ff0000", "#0000ff"]);
  });

  test("folds the runs since a checkpoint into one step", async () => {
    await ask("checkpoint", "start");
    await ask("run", "-e", RULE, "--label", "One");
    await ask("run", "-e", RULE.replace("put(x, 1", "put(x, 2"), "--label", "Two");
    const folded = await ask<{ grouped: number }>("group", "--since", "start", "--label", "Both");
    expect(folded.grouped).toBe(2);
    const state = await ask<{ history: { undo: string | null } }>("state");
    expect(state.history.undo).toBe("Automation: Both");
  });

  test("renders again over its own picture in a temporary folder", async () => {
    const out = path.join(instance.tempDir, "again.png");
    await ask("png", out);
    await ask("png", out);
    expect(existsSync(out)).toBe(true);
  });

  test("leaves nothing behind when a script fails, and says why", async () => {
    const ran = await plates("run", "-e", `${RULE}\nthrow new Error("half way");`);
    expect(ran.code).toBe(1);
    expect(ran.stderr).toContain("half way");
    expect(ran.stderr).toContain("nothing was changed");
    const state = await ask<{ history: { undo: string | null } }>("state");
    expect(state.history.undo).toBeNull();
  });

  test("refuses a script once the document has changed since it was read", async () => {
    const before = await plates("info");
    const revision = Number(/revision (\d+)/.exec(before.stderr)?.[1]);
    await plates("run", "-e", RULE);
    const ran = await plates("run", "-e", RULE, "--if-revision", String(revision));
    expect(ran.code).toBe(3);
  });

  test("writes the canvas as a picture, with and without the editor's marks", async () => {
    await plates("run", "-e", RULE);
    const plain = path.join(instance.tempDir, "plain.png");
    const marked = path.join(instance.tempDir, "marked.png");
    const shot = path.join(instance.tempDir, "window.png");
    const first = await ask<{ width: number; height: number }>("png", plain);
    const second = await ask<{ width: number; height: number }>("png", marked, "--editor");
    await ask("screenshot", shot);

    const PNG = Buffer.from([137, 80, 78, 71]);
    for (const file of [plain, marked, shot]) {
      expect(readFileSync(file).subarray(0, 4)).toEqual(PNG);
    }
    // The numbered margins make the editor's view the larger of the two.
    expect(second.width).toBeGreaterThan(first.width);
    expect(second.height).toBeGreaterThan(first.height);

    // Outside a temporary folder, a file that is there is someone's work.
    const kept = path.join(ROOT, "test-results", `agent-kept-${process.pid}.png`);
    mkdirSync(path.dirname(kept), { recursive: true });
    writeFileSync(kept, "mine");
    try {
      const again = await plates("png", kept);
      expect(again.code).toBe(4);
      expect(again.stderr).toContain("already exists");
      expect(readFileSync(kept, "utf8")).toBe("mine");
    } finally {
      rmSync(kept, { force: true });
    }
  });

  test("saves to a path, and the window takes the file as its own", async () => {
    await plates("run", "-e", RULE);
    const target = path.join(instance.tempDir, "ruled.plate");
    expect(await ask("save", target)).toEqual({ saved: target });
    expect(readFileSync(target, "utf8")).toContain('"format"');

    await expect
      .poll(async () => (await ask<{ filePath: string; dirty: boolean }[]>("windows"))[0])
      .toMatchObject({ filePath: target, dirty: false });

    // By its path, it is the window that answers, not the file.
    await plates("--file", target, "run", "-e", RULE.replace("1,", "2,"));
    const windows = await ask<{ dirty: boolean }[]>("windows");
    expect(windows[0]!.dirty).toBe(true);
    expect(existsSync(`${target}.bak`)).toBe(false);
  });

  test("will not close a window with unsaved changes unless told it may", async () => {
    await plates("new");
    await expect.poll(async () => (await ask<unknown[]>("windows")).length).toBe(2);
    await expect.poll(async () => (await plates("run", "-e", RULE)).code).toBe(0);

    const refused = await plates("close");
    expect(refused.code).toBe(4);
    expect(refused.stderr).toContain("unsaved changes");
    expect(await ask<unknown[]>("windows")).toHaveLength(2);

    expect((await plates("close", "--allow-destructive")).code).toBe(0);
    await expect.poll(async () => (await ask<unknown[]>("windows")).length).toBe(1);
  });

  test("chooses a menu command and presses a key", async () => {
    const commands = await ask<{ command: string; label: string }[]>("commands");
    expect(commands.map((entry) => entry.command)).toContain("newLayer");

    await ask("command", "newLayer");
    await expect
      .poll(async () => (await ask<{ layers: unknown[] }>("state")).layers.length)
      .toBe(2);
    expect((await plates("command", "noSuchCommand")).code).toBe(1);

    // Under the Text tool a bare key is typed where the cursor is.
    await ask("key", "q");
    await expect
      .poll(async () => (await plates("view", "--rect", "0,0,1,1", "--no-rulers")).stdout)
      .toBe("q\n");
    // And a key with a modifier is the shortcut it is everywhere else.
    await ask("key", "Accel+Z");
    await expect
      .poll(async () => (await plates("view", "--rect", "0,0,1,1", "--no-rulers")).stdout)
      .toBe(" \n");
  });

  test("measures where a glyph's ink sits in its cell", async () => {
    const result = await ask<{
      glyphs: {
        char: string;
        ink: {
          box: { left: number; top: number; right: number; bottom: number } | null;
          bitmap?: string[];
        };
      }[];
    }>("glyphs", "ﾟ█ ", "--bitmap");
    const [mark, block] = result.glyphs;
    // The halfwidth sound mark is small, high and to the left.
    expect(mark!.ink.box!.bottom).toBeLessThan(0.5);
    expect(mark!.ink.box!.right - mark!.ink.box!.left).toBeLessThan(0.8);
    // The full block, which the app draws, fills its cell edge to edge.
    expect(block!.ink.box).toEqual({ left: 0, top: 0, right: 1, bottom: 1 });
    expect(block!.ink.bitmap!.every((row) => /^#{8}$/.test(row))).toBe(true);
  });

  test("draws a block of characters as a sheet", async () => {
    const out = path.join(instance.tempDir, "sheet.png");
    const sheet = await ask<{ wrote: string; width: number; blocks: string[]; chars: unknown[] }>(
      "chars",
      "--block",
      "Halfwidth Katakana",
      out,
    );
    expect(sheet.wrote).toBe(out);
    expect(sheet.blocks).toEqual(["Halfwidth and Fullwidth Forms"]);
    expect(sheet.chars.length).toBeGreaterThan(50);
    const png = readFileSync(out);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(sheet.width);
  });

  test("reports no page errors along the way", async () => {
    await plates("run", "-e", RULE);
    await plates("view", "--colors");
    await plates("glyphs", "#░漢");
    await plates("chars", "light", "shade");
    await plates("glyphs", "ヨメ", "--bitmap");
    await plates("chars", "--category", "box", path.join(instance.tempDir, "box.png"));
    expect(instance.errors).toEqual([]);
  });
});

test.describe("with the bridge off", () => {
  test("does not listen until Settings turns it on", async () => {
    await launch(false);
    const off = await plates("windows");
    expect(off.code).toBe(1);
    expect(off.stderr).toContain("Allow control from other programs");

    await sendMenuCommand(instance.app, "settings");
    await instance.window.getByRole("tab", { name: "General" }).click();
    await instance.window.getByLabel("Allow control from other programs").check();
    await instance.window.getByRole("button", { name: "OK", exact: true }).click();

    await expect.poll(async () => (await plates("windows")).code).toBe(0);
  });

  test("answers for a file with no app to ask", async () => {
    await launch(false);
    const saved = path.join(instance.tempDir, "closed.plate");
    // A document to work on, made by the app and then let go of.
    instance.planDialogs({ savePath: saved });
    await sendMenuCommand(instance.app, "save");
    await expect.poll(() => existsSync(saved)).toBe(true);
    const original = readFileSync(saved, "utf8");

    const ran = await plates("--file", saved, "run", "-e", RULE, "--label", "Rule");
    expect(ran.code, ran.stderr).toBe(0);
    expect(ran.stderr).toContain(`${saved}.bak`);
    expect(readFileSync(`${saved}.bak`, "utf8")).toBe(original);

    const drawn = await plates(
      "--file",
      saved,
      "view",
      "--layer",
      "active",
      "--rect",
      "0,1,10,1",
      "--no-rulers",
    );
    expect(drawn.stdout).toBe("  ######  \n");
    expect((await plates("--file", saved, "undo")).code).toBe(1);

    writeFileSync(saved, "not a document");
    expect((await plates("--file", saved, "state")).stderr).toContain("damaged");
  });
});
