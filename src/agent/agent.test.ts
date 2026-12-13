import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BORDER_NONE_ID } from "@/core/border";
import { COLOR_INHERIT } from "@/core/colors";
import { deserializePlate } from "@/core/format";
import { getCell } from "@/core/grid";
import { activeLayer } from "@/core/plate";
import { DEFAULT_BRUSH_CHAR, EditorStore } from "@/state/store";
import { Agent, type AgentHost } from "./agent";
import type { AgentReply, AgentRequest } from "./protocol";

interface Fixture {
  store: EditorStore;
  agent: Agent;
  written: Map<string, string>;
}

function setup(width = 8, height = 4): Fixture {
  const store = new EditorStore({ storage: null });
  store.newDocument(width, height);
  store.setBorderStyle(BORDER_NONE_ID);
  store.setTool("brush");
  const written = new Map<string, string>();
  const host: AgentHost = {
    write: async (path, contents) => {
      written.set(path, contents);
    },
  };
  return { store, agent: new Agent(store, host), written };
}

/** The result of a request that must succeed. */
async function ask<T = Record<string, unknown>>(agent: Agent, request: AgentRequest): Promise<T> {
  const reply = await agent.handle(request);
  if (!reply.ok) throw new Error(`${reply.code}: ${reply.error}`);
  return reply.result as T;
}

async function refused(agent: Agent, request: AgentRequest) {
  const reply = await agent.handle(request);
  if (reply.ok) throw new Error("expected the request to be refused");
  return reply as Extract<AgentReply, { ok: false }>;
}

function charAt(store: EditorStore, x: number, y: number, layer?: string): string {
  const { plate } = store.getState();
  const found = layer ? plate.layers.find((l) => l.name === layer)! : activeLayer(plate);
  return getCell(found.grid, x, y).char;
}

const FILL = `edit((tx, ctx, put) => {
  for (let x = 0; x < plate.width; x++) put(x, 0, { ...brush, char: "#" });
});`;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("reading", () => {
  it("says which document every reply is about", async () => {
    const { agent } = setup();
    const reply = await agent.handle({ cmd: "state" });
    expect(reply.document).toMatchObject({ fileName: "Untitled", filePath: null });
  });

  it("describes the editor without its cells", async () => {
    const { agent, store } = setup();
    store.setSelection(null);
    const state = await ask<{
      canvas: unknown;
      layers: { name: string; active: boolean; cells: number }[];
      tool: string;
      brush: { char: string };
    }>(agent, { cmd: "state" });
    expect(state.canvas).toEqual({ width: 8, height: 4 });
    expect(state.layers).toHaveLength(1);
    expect(state.layers[0]).toMatchObject({ active: true, cells: 0 });
    expect(state.tool).toBe("brush");
    expect(JSON.stringify(state)).not.toContain('"chars"');
  });

  it("shows the canvas as ruled text, and one layer of it", async () => {
    const { agent } = setup(4, 2);
    await ask(agent, { cmd: "run", code: FILL });
    expect(await ask<string>(agent, { cmd: "view" })).toBe(
      ["  0", "  0123", "0│####│", "1│    │"].join("\n"),
    );
    expect(await ask<string>(agent, { cmd: "view", layer: "active", rulers: false })).toBe(
      "####\n    ",
    );
  });

  it("names the layers there are when asked for one there is not", async () => {
    const { agent } = setup();
    const reply = await refused(agent, { cmd: "view", layer: "Sky" });
    expect(reply.code).toBe("bad-request");
    expect(reply.error).toContain("Layer 1");
  });

  it("finds cells and reports them as runs", async () => {
    const { agent } = setup(4, 2);
    await ask(agent, { cmd: "run", code: FILL });
    const found = await ask<{ count: number; runs: number[][] }>(agent, { cmd: "find", char: "#" });
    expect(found.count).toBe(4);
    expect(found.runs).toEqual([[0, 0, 4]]);
  });

  it("says what changed since a revision that was read", async () => {
    const { agent, store } = setup(4, 2);
    const { revision } = (await agent.handle({ cmd: "view" })).document!;
    store.edit("Paint", (tx, ctx) => {
      tx.setCell(ctx.layerId, 3, 1, { char: "x", fg: 1, bg: COLOR_INHERIT });
    });
    const changed = await ask(agent, { cmd: "changed", since: revision });
    expect(changed).toMatchObject({
      cells: 1,
      bounds: { x: 3, y: 1, width: 1, height: 1 },
      rows: [1],
    });
    expect((await refused(agent, { cmd: "changed", since: 9999 })).code).toBe("stale");
  });
});

describe("running a script", () => {
  it("is one undo step, named for the instruction", async () => {
    const { agent, store } = setup();
    const result = await ask(agent, {
      cmd: "run",
      label: "Rule the top",
      code: `${FILL}
store.setPaletteColor(1, "#102030");
store.setPaletteColor(2, "#405060");
return plate.width;`,
    });
    expect(result).toMatchObject({
      result: 8,
      step: "Automation: Rule the top",
      changed: { cells: 8, bounds: { x: 0, y: 0, width: 8, height: 1 } },
    });
    expect(store.undoLabel).toBe("Automation: Rule the top");
    expect(store.getState().message).toBe("Automation: Rule the top");

    store.undo();
    expect(charAt(store, 0, 0)).toBe("");
    expect(store.getState().plate.palette[1]).not.toBe("#102030");
    expect(store.canUndo).toBe(false);
  });

  it("outlines what it changed, for a moment", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "run", code: FILL });
    expect(store.getState().highlight?.rect).toEqual({ x: 0, y: 0, width: 8, height: 1 });
    vi.runAllTimers();
    expect(store.getState().highlight).toBeNull();
  });

  it("paints on a named layer, made if need be, and leaves the active one in hand", async () => {
    const { agent, store } = setup();
    const active = store.getState().plate.activeLayerId;
    const result = await ask<{ layers: { after: string[] } }>(agent, {
      cmd: "run",
      label: "Dither",
      code: `const id = layer("Dither");
edit((tx, ctx, put) => put(1, 1, { ...brush, char: "░" }), { layer: id });`,
    });
    expect(result.layers.after).toEqual(["Layer 1", "Dither"]);
    expect(store.getState().plate.activeLayerId).toBe(active);
    expect(charAt(store, 1, 1, "Dither")).toBe("░");
    expect(charAt(store, 1, 1)).toBe("");

    store.undo();
    expect(store.getState().plate.layers).toHaveLength(1);
    expect(store.canUndo).toBe(false);
  });

  it("sees the plate as it stands after its own changes", async () => {
    const { agent } = setup();
    const result = await ask<{ result: number[] }>(agent, {
      cmd: "run",
      code: `const before = plate.layers.length;
layer("Second");
return [before, plate.layers.length];`,
    });
    expect(result.result).toEqual([1, 2]);
  });

  it("leaves nothing behind when the script throws", async () => {
    const { agent, store } = setup();
    const reply = await refused(agent, {
      cmd: "run",
      code: `${FILL}
store.toggleGrid();
throw new Error("half way");`,
    });
    expect(reply.code).toBe("script");
    expect(reply.error).toContain("half way");
    expect(charAt(store, 0, 0)).toBe("");
    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(false);
    expect(store.getState().prefs.showGrid).toBe(false);
  });

  it("reports a script that cannot be read", async () => {
    const { agent } = setup();
    expect((await refused(agent, { cmd: "run", code: "const = 3;" })).code).toBe("script");
  });

  it("refuses while a drag is under way", async () => {
    const { agent, store } = setup();
    store.set({ drag: { kind: "typePress", from: { x: 0, y: 0 } } });
    expect((await refused(agent, { cmd: "run", code: FILL })).code).toBe("busy");
    expect(charAt(store, 0, 0)).toBe("");
  });

  it("refuses when the document has moved on from the revision it was read at", async () => {
    const { agent, store } = setup();
    const { revision } = (await agent.handle({ cmd: "state" })).document!;
    store.edit("Paint", (tx, ctx) => {
      tx.setCell(ctx.layerId, 0, 3, { char: "x", fg: 1, bg: COLOR_INHERIT });
    });
    const reply = await refused(agent, { cmd: "run", code: FILL, ifRevision: revision });
    expect(reply.code).toBe("stale");
    expect(charAt(store, 0, 0)).toBe("");
  });

  it("honours the selection, and can be told not to", async () => {
    const { agent, store } = setup();
    const clipped = await ask<{ notes: string[] }>(agent, {
      cmd: "run",
      code: `select({ x: 0, y: 0, width: 2, height: 1 });
${FILL}`,
    });
    expect(store.getState().selection?.bounds).toEqual({ x: 0, y: 0, width: 2, height: 1 });
    expect(clipped.notes[0]).toContain("selection at 0,0 (2×1)");
    expect(charAt(store, 1, 0)).toBe("#");
    expect(charAt(store, 2, 0)).toBe("");

    await ask(agent, {
      cmd: "run",
      code: `edit((tx, ctx, put) => put(5, 0, { ...brush, char: "#" }), { clip: false });`,
    });
    expect(charAt(store, 5, 0)).toBe("#");
  });

  it("masks a layer to a set of cells and keeps the selection as it was", async () => {
    const { agent, store } = setup(4, 2);
    await ask(agent, {
      cmd: "run",
      code: `mask("active", [{ x: 1, y: 0 }, { x: 2, y: 1 }]);`,
    });
    const layer = activeLayer(store.getState().plate);
    expect([...layer.mask!]).toEqual([0, 1, 0, 0, 0, 0, 1, 0]);
    expect(store.getState().selection).toBeNull();
  });

  it("draws a stroke as a hand would, and puts the tool back", async () => {
    const { agent, store } = setup();
    store.setTool("select");
    await ask(agent, {
      cmd: "run",
      code: `stroke([{ x: 1, y: 1 }, { x: 4, y: 1 }], { tool: "brush" });`,
    });
    expect(charAt(store, 1, 1)).not.toBe("");
    expect(charAt(store, 4, 1)).not.toBe("");
    expect(store.getState().tool).toBe("select");
    expect(store.getState().drag).toBeNull();
  });

  it("hands back what the script logged and the arguments it was given", async () => {
    const { agent } = setup();
    const result = await ask<{ logs: string[] }>(agent, {
      cmd: "run",
      args: { n: 3 },
      code: `log("n is", args.n, { a: 1 });`,
    });
    expect(result.logs).toEqual(['n is 3 {"a":1}']);
  });
});

describe("what a script is given to work with", () => {
  it("puts a new layer on top, or just above the active one when asked", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "run", code: `layer("Sky"); layer("Ground");` });
    expect(store.getState().plate.layers.map((l) => l.name)).toEqual(["Layer 1", "Sky", "Ground"]);
    await ask(agent, { cmd: "run", code: `layer("Haze", { top: false });` });
    expect(store.getState().plate.layers.map((l) => l.name)).toEqual([
      "Layer 1",
      "Haze",
      "Sky",
      "Ground",
    ]);
  });

  it("draws a shape that fills exactly the box it is given", async () => {
    const { agent, store } = setup(12, 6);
    store.setShapeStyle("fill");
    const result = await ask<{ changed: { bounds: unknown } }>(agent, {
      cmd: "run",
      code: `shape("ellipse", { x: 2, y: 1, width: 7, height: 5 });`,
    });
    expect(result.changed.bounds).toEqual({ x: 2, y: 1, width: 7, height: 5 });
    const box = await ask<{ changed: { cells: number } }>(agent, {
      cmd: "run",
      code: `shape("box", { x: 0, y: 0, width: 3, height: 3 }, { style: "outline", layer: layer("Box") });`,
    });
    expect(box.changed.cells).toBeGreaterThan(0);
    expect(charAt(store, 1, 1, "Box")).toBe("");
    expect(charAt(store, 0, 0, "Box")).toBe(DEFAULT_BRUSH_CHAR);
  });

  it("says what a cell shows, under a layer too, with shades read as a mix", async () => {
    const { agent } = setup();
    const result = await ask<{ result: Record<string, string> }>(agent, {
      cmd: "run",
      code: `
const black = rgb(0, 0, 0), white = rgb(255, 255, 255);
edit((tx, ctx, put) => put(0, 0, { char: "▒", fg: white, bg: black, attrs: 0 }));
edit((tx, ctx, put) => put(0, 0, { char: "▀", fg: rgb(255, 0, 0), bg: -2, attrs: 0 }), { layer: layer("Top") });
const top = shown(0, 0), under = shown(0, 0, { below: "Top" });
return { top: hex(top.top), bottom: hex(top.bottom), tone: hex(under.tone) };`,
    });
    // The ▀'s clear half shows the background under it, not the ▒ on the layer below.
    expect(result.result).toEqual({ top: "#ff0000", bottom: "#000000", tone: "#808080" });
  });

  it("mixes colours and lays gradients, slots included", async () => {
    const { agent, store } = setup();
    store.setPaletteColor(1, "#ff0000");
    const result = await ask<{ result: string[] }>(agent, {
      cmd: "run",
      code: `return [hex(mix(1, "#0000ff", 0.5)), hex(gradient(["#000000", "#ffffff", "#00ff00"], 0.75)), hex(1)];`,
    });
    expect(result.result).toEqual(["#800080", "#80ff80", "#ff0000"]);
  });

  it("reads the reference image's colours by cell", async () => {
    const { store } = setup();
    // Two pixels: red, then blue.
    const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]);
    const agent = new Agent(store, {
      write: async () => {},
      referencePixels: async () => ({ width: 2, height: 1, data }),
    });
    store.setReferenceImage("data:image/png;base64,AA==", 2, 1, 0.5);
    const result = await ask<{ result: (string | null)[] }>(agent, {
      cmd: "run",
      code: `
const r = await reference();
const { x, y, width, height } = r.rect;
return [hex(r.at(x + width * 0.25, y + height / 2)), hex(r.average(x, y, width, height)), r.at(x - 1, y)];`,
    });
    expect(result.result).toEqual(["#ff0000", "#800080", null]);
  });

  it("says reading the reference image needs the app when nothing here can decode it", async () => {
    const { agent, store } = setup();
    store.setReferenceImage("data:image/png;base64,AA==", 2, 1, 0.5);
    expect((await refused(agent, { cmd: "run", code: "await reference();" })).code).toBe(
      "unsupported",
    );
  });

  it("keeps an edit inside the frame when asked, and says when one ran outside it", async () => {
    const { agent, store } = setup(12, 6);
    store.setFrameEnabled(true);
    store.setBorderStyle("single");
    store.setMargin("x", 1);
    store.setMargin("y", 1);
    const row = `for (let x = 0; x < plate.width; x++) put(x, 2, { ...brush, char: "#" });`;
    const kept = await ask<{ result: unknown; changed: { cells: number }; notes?: string[] }>(
      agent,
      { cmd: "run", code: `edit((tx, ctx, put) => { ${row} }, { clip: "frame" }); return inside;` },
    );
    expect(kept.result).toEqual({ x: 2, y: 2, width: 8, height: 2 });
    expect(kept.changed.cells).toBe(8);
    expect(kept.notes).toBeUndefined();
    const over = await ask<{ notes: string[] }>(agent, {
      cmd: "run",
      code: `edit((tx, ctx, put) => { ${row} });`,
    });
    expect(over.notes.join(" ")).toContain("outside the frame");
  });

  it("clears the canvas as one step, without calling the title art outside the frame", async () => {
    const { agent, store } = setup(12, 6);
    store.setFrameEnabled(true);
    store.setBorderStyle("single");
    store.setTextBlock("title", "harbor");
    await ask(agent, { cmd: "run", code: FILL });
    store.addLayer();
    const result = await ask<{ step: string; notes?: string[] }>(agent, {
      cmd: "run",
      code: "store.clearCanvas();",
      label: "Clear canvas",
    });
    expect(result.step).toBe("Automation: Clear canvas");
    expect(result.notes).toBeUndefined();
    const { plate } = store.getState();
    expect(plate.layers).toHaveLength(1);
    expect(plate.title.text).toBe("");
    expect(charAt(store, 0, 0)).toBe("");
  });

  it("leaves the Recent characters alone when it types", async () => {
    const { agent, store } = setup();
    const before = store.getState().prefs.recentChars;
    const result = await ask<{ preferencesChanged?: string[] }>(agent, {
      cmd: "run",
      code: `store.setTool("type"); store.setCursor(0, 0); store.typeText("hi");`,
    });
    expect(charAt(store, 1, 0)).toBe("i");
    expect(store.getState().prefs.recentChars).toBe(before);
    expect(result.preferencesChanged).toBeUndefined();
  });

  it("counts the cells it changed when it also resized the canvas", async () => {
    const { agent } = setup(4, 2);
    const result = await ask<{ changed: Record<string, unknown> }>(agent, {
      cmd: "run",
      code: `store.resize(6, 2); edit((tx, ctx, put) => put(5, 1, { ...brush, char: "#" }));`,
    });
    expect(result.changed).toEqual({
      cells: 1,
      bounds: { x: 5, y: 1, width: 1, height: 1 },
      resized: { width: 6, height: 2 },
    });
  });

  it("gives the default colours as the hex they draw in", async () => {
    const { agent } = setup();
    const state = await ask<{ colors: { defaultColors: { fg: { hex: string } } } }>(agent, {
      cmd: "state",
    });
    expect(state.colors.defaultColors.fg.hex).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("a dry run", () => {
  it("says what would change and changes nothing", async () => {
    const { agent, store } = setup(4, 2);
    const before = store.getState().revision;
    const result = await ask<{ view: string; changed: { cells: number } }>(agent, {
      cmd: "run",
      dryRun: true,
      code: `${FILL}
store.toggleGrid();`,
    });
    expect(result.changed.cells).toBe(4);
    expect(result.view).toBe(["  0", "  0123", "0│####│"].join("\n"));
    expect(result).toMatchObject({ dryRun: true, preferencesChanged: ["showGrid"] });
    expect(charAt(store, 0, 0)).toBe("");
    expect(store.getState().revision).toBe(before);
    expect(store.getState().prefs.showGrid).toBe(false);
    expect(store.canUndo).toBe(false);
  });
});

describe("what an undo cannot bring back", () => {
  it("refuses to replace the document unless that was allowed", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "run", code: FILL });
    const reply = await refused(agent, { cmd: "run", code: "store.newDocument(3, 3);" });
    expect(reply.code).toBe("destructive");
    expect(store.getState().plate.width).toBe(8);
    expect(charAt(store, 0, 0)).toBe("#");

    await ask(agent, { cmd: "run", code: "store.newDocument(3, 3);", allowDestructive: true });
    expect(store.getState().plate.width).toBe(3);
  });

  it("keeps the preferences as they were before a script changed them", async () => {
    const { agent, store } = setup();
    const result = await ask(agent, { cmd: "run", code: "store.toggleGrid();" });
    expect(result).toMatchObject({ preferencesChanged: ["showGrid"], step: null });
    expect((result.notes as string[])[0]).toContain("plates prefs restore");
    expect(store.getState().prefs.showGrid).toBe(true);
    expect(await ask(agent, { cmd: "prefs", action: "status" })).toEqual({
      kept: true,
      wouldRestore: ["showGrid"],
    });

    expect(await ask(agent, { cmd: "prefs", action: "restore" })).toEqual({
      restored: ["showGrid"],
    });
    expect(store.getState().prefs.showGrid).toBe(false);
    expect((await refused(agent, { cmd: "prefs", action: "restore" })).code).toBe("bad-request");
  });
});

describe("the history", () => {
  it("undoes back to a checkpoint however many runs came after it", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "run", label: "Before", code: FILL });
    await ask(agent, { cmd: "checkpoint", name: "start" });
    await ask(agent, { cmd: "run", code: `edit((tx, ctx, put) => put(0, 1, { ...brush }));` });
    await ask(agent, { cmd: "run", code: `edit((tx, ctx, put) => put(0, 2, { ...brush }));` });

    const result = await ask(agent, { cmd: "undo", to: "start" });
    expect(result).toMatchObject({ undone: 2, next: "Automation: Before" });
    expect(charAt(store, 0, 0)).toBe("#");
    expect(charAt(store, 0, 1)).toBe("");
  });

  it("says when a checkpoint is no longer in the history", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "run", code: FILL });
    await ask(agent, { cmd: "checkpoint" });
    store.undo();
    expect((await refused(agent, { cmd: "undo", to: "checkpoint" })).code).toBe("stale");
    expect((await refused(agent, { cmd: "undo", to: "nowhere" })).code).toBe("bad-request");
  });

  it("folds the runs since a checkpoint into one step", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "checkpoint", name: "start" });
    await ask(agent, { cmd: "run", label: "One", code: FILL });
    await ask(agent, {
      cmd: "run",
      label: "Two",
      code: `edit((tx, ctx, put) => put(0, 1, { ...brush, char: "x" }));`,
    });
    const folded = await ask(agent, { cmd: "group", since: "start", label: "Both" });
    expect(folded).toMatchObject({ grouped: 2, step: "Automation: Both" });
    expect(store.undoLabel).toBe("Automation: Both");
    store.undo();
    expect(charAt(store, 0, 0)).toBe("");
    expect(charAt(store, 0, 1)).toBe("");
    expect(store.canUndo).toBe(false);
  });

  it("will not fold in a step the window took itself", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "checkpoint", name: "start" });
    await ask(agent, { cmd: "run", code: FILL });
    store.edit("Paint", (tx, ctx) => {
      tx.setCell(ctx.layerId, 3, 1, { char: "x", fg: 1, bg: COLOR_INHERIT });
    });
    const reply = await refused(agent, { cmd: "group", since: "start" });
    expect(reply.code).toBe("stale");
    expect(reply.error).toContain("Paint");
  });

  it("undoes and redoes by steps", async () => {
    const { agent, store } = setup();
    await ask(agent, { cmd: "run", code: FILL });
    expect(await ask(agent, { cmd: "undo" })).toMatchObject({ undone: 1 });
    expect(charAt(store, 0, 0)).toBe("");
    expect(await ask(agent, { cmd: "redo" })).toMatchObject({ redone: 1 });
    expect(charAt(store, 0, 0)).toBe("#");
  });
});

describe("files", () => {
  it("saves to the document's own file, or says it has none", async () => {
    const { agent, store, written } = setup();
    expect((await refused(agent, { cmd: "save" })).code).toBe("bad-request");

    await ask(agent, { cmd: "run", code: FILL });
    expect(await ask(agent, { cmd: "save", path: "/tmp/rule.plate" })).toEqual({
      saved: "/tmp/rule.plate",
    });
    expect(store.getState()).toMatchObject({
      dirty: false,
      fileName: "rule.plate",
      filePath: "/tmp/rule.plate",
    });
    const saved = deserializePlate(written.get("/tmp/rule.plate")!);
    expect(getCell(activeLayer(saved).grid, 0, 0).char).toBe("#");
  });

  it("exports the canvas as text", async () => {
    const { agent } = setup(4, 2);
    await ask(agent, { cmd: "run", code: FILL });
    expect(await ask(agent, { cmd: "export", format: "txt" })).toEqual({ contents: "####\n\n" });
  });

  it("says a PNG needs the app when nothing here can draw one", async () => {
    const { agent } = setup();
    expect((await refused(agent, { cmd: "png" })).code).toBe("unsupported");
  });
});

describe("characters", () => {
  it("says how many cells each takes", async () => {
    const { agent } = setup();
    const result = await ask<{ glyphs: { char: string; width: number }[] }>(agent, {
      cmd: "glyphs",
      chars: "a漢a",
    });
    expect(result.glyphs.map((g) => [g.char, g.width])).toEqual([
      ["a", 1],
      ["漢", 2],
    ]);
    // Where the ink falls needs a page to draw it.
    expect(result.glyphs[0]).toMatchObject({ ink: null });
  });

  it("finds characters by name", async () => {
    vi.useRealTimers();
    const { agent } = setup();
    const found = await ask<{ chars: { char: string }[] }>(agent, {
      cmd: "chars",
      query: "light shade",
      limit: 5,
    });
    expect(found.chars.map((entry) => entry.char)).toContain("░");
  });

  it("lists a whole block, narrowed by name, a page at a time", async () => {
    vi.useRealTimers();
    const { agent } = setup();
    const all = await ask<{ blocks: string[]; total: number; chars: unknown[] }>(agent, {
      cmd: "chars",
      block: "Box Drawing",
    });
    expect(all.blocks).toEqual(["Box Drawing"]);
    expect(all.chars).toHaveLength(all.total);

    const page = await ask<{ total: number; from: number; to: number; chars: { char: string }[] }>(
      agent,
      { cmd: "chars", block: "Box Drawing", query: "double", skip: 2, limit: 3 },
    );
    expect(page.chars).toHaveLength(3);
    expect([page.from, page.to]).toEqual([2, 5]);
    expect(page.total).toBeGreaterThan(5);
  });

  it("names the blocks there are when the one asked for is not", async () => {
    vi.useRealTimers();
    const { agent } = setup();
    const refusal = await refused(agent, { cmd: "chars", block: "Klingon" });
    expect(refusal.error).toContain("Box Drawing");
  });

  it("says a sheet needs the app when nothing here can draw one", async () => {
    vi.useRealTimers();
    const { agent } = setup();
    expect((await refused(agent, { cmd: "chars", category: "kana", sheet: true })).code).toBe(
      "unsupported",
    );
  });
});
