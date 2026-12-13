/**
 * `plates`: the agent bridge from a terminal.
 *
 * Each run is one request. It goes to the running app over its socket,
 * to the window last in front or the one named, and what comes back is
 * printed: text as it is, anything else as JSON. The document the answer
 * is about is named on stderr every time, so stdout stays something a
 * program can read and the wrong window cannot be changed unnoticed.
 *
 * With `--file`, a document is named by its path. If the app has it
 * open the request goes to that window. If not, the same request is
 * answered here against the file itself, with no app at all.
 *
 * What cannot be undone is refused without `--allow-destructive`:
 * writing over a file that is already there (except a picture or an
 * export in a temporary folder), closing a window with unsaved changes,
 * and whatever a script does that replaces a document.
 *
 * Exit codes: 0 done, 1 failed, 2 the window was busy, 3 the document
 * changed since it was read, 4 refused as destructive.
 */

import { copyFileSync, existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { type AgentEnvelope, type AgentTarget, agentSocketPath } from "../electron/agentSocket";
import { Agent, type AgentHost } from "../src/agent/agent";
import type { AgentReply, AgentRequest, ErrorCode } from "../src/agent/protocol";
import type { Rect } from "../src/core/border";
import { deserializePlate, serializePlate } from "../src/core/format";
import { EditorStore } from "../src/state/store";

const USAGE = `plates: read and change Ascii Plates documents from a terminal.

Usage: plates [--window ID | --file PATH] <command> [options]

  --window ID         The window to act on, as \`windows\` lists them.
  --file PATH         A document by its path: its window if it is open,
                      and the file itself if it is not.
  Without either, the window last in front.

Windows
  windows                         List the open documents.
  new                             Open a new, empty window.
  open PATH                       Open a file.
  focus                           Bring the window to the front.
  close                           Close the window.

Reading
  state                           Everything but the cells, as JSON.
  view [--layer L] [--rect X,Y,W,H] [--colors] [--no-rulers]
                                  The canvas as text, with row and column numbers.
  cells --rect X,Y,W,H [--layer L]
                                  Cells exactly: rows of [char, fg, bg, attrs].
  find [--char C]... [--fg N] [--bg N] [--attrs N] [--empty | --drawn]
       [--layer L] [--rect X,Y,W,H]
                                  The cells that match, as runs and regions.
  changed --since REVISION        What differs from an earlier read.
  png OUT.png [--scale 1-4] [--editor]
                                  The canvas as a picture. --editor adds the grid,
                                  numbered margins, splines, selection and reference image.
  screenshot OUT.png              The window as it is on screen.
  reference [OUT]                 Where the reference image sits, and the image itself.
  glyphs TEXT [--bitmap]          How wide each character is, whether it can be drawn,
                                  and where its ink sits: a box as fractions of its cell
                                  (0,0 top left), how much it covers, and whether it spills
                                  out. --bitmap adds the cell as rows of # and ., 8 a column.
  chars [QUERY] [--block NAME | --category NAME] [--limit N] [--skip N] [OUT.png]
                                  Find characters by name, or list a whole Unicode block or
                                  picker category (narrowed by QUERY). OUT.png draws them,
                                  each in its cell and labelled, in the document's font.

Changing
  run SCRIPT.js | -e CODE | -     Run a script as one undo step.
      [--label TEXT]              What the step is called in the Edit menu.
      [--dry-run]                 Run against a copy and say what would change.
      [--if-revision N]           Refuse if the document changed since revision N.
      [--args JSON]               Handed to the script as \`args\`.
  clear [--dry-run] [--if-revision N]
                                  Document ▸ Clear Canvas: one empty layer, no guides,
                                  title or caption. Keeps the sheet and reference image.
  undo [N] [--to CHECKPOINT]      Undo N steps, or back to a checkpoint.
  redo [N]
  checkpoint [NAME]               Mark the history, for \`undo --to\`.
  group --since CHECKPOINT [--label TEXT]
                                  Fold every run since a checkpoint into one undo step.
  prefs status | restore          Put preferences back as they were before a script changed them.
  show X,Y,W,H [--no-reveal]      Outline part of the canvas and scroll to it.
  save [PATH]                     Save the document, to its own file or to PATH.
  export OUT.txt|.utf8ans|.plate [--truecolor]
  commands                        List the menu commands.
  command NAME                    Choose a menu command.
  key KEYS                        Press a key, such as Cmd+Shift+Z or Escape.

  --allow-destructive             Allow what cannot be undone. Ask the person first.
  --socket PATH                   The app's socket, if it is not the usual one.
`;

const EXIT: Record<ErrorCode, number> = {
  busy: 2,
  stale: 3,
  destructive: 4,
  unsupported: 1,
  script: 1,
  "bad-request": 1,
};

/** Flags that take no value. Every other flag takes the word after it. */
const SWITCHES = new Set([
  "colors",
  "no-rulers",
  "empty",
  "drawn",
  "editor",
  "dry-run",
  "no-reveal",
  "truecolor",
  "allow-destructive",
  "bitmap",
  "help",
]);

interface Args {
  positional: string[];
  flags: Map<string, string[]>;
}

class UsageError extends Error {}

function parseArgs(argv: readonly string[]): Args {
  const positional: string[] = [];
  const flags = new Map<string, string[]>();
  const add = (name: string, value: string) => {
    flags.set(name, [...(flags.get(name) ?? []), value]);
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "-e") {
      add("e", argv[++i] ?? "");
    } else if (arg === "-h") {
      add("help", "");
    } else if (arg.startsWith("--")) {
      const [name, inline] = arg.slice(2).split(/=(.*)/s) as [string, string | undefined];
      if (SWITCHES.has(name)) add(name, "");
      else if (inline !== undefined) add(name, inline);
      else {
        const value = argv[++i];
        if (value === undefined) throw new UsageError(`--${name} needs a value.`);
        add(name, value);
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function flag(args: Args, name: string): string | undefined {
  return args.flags.get(name)?.at(-1);
}

function has(args: Args, name: string): boolean {
  return args.flags.has(name);
}

function numberFlag(args: Args, name: string): number | undefined {
  const value = flag(args, name);
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new UsageError(`--${name} must be a number.`);
  return number;
}

function parseRect(text: string): Rect {
  const parts = text.split(",").map((part) => Number(part.trim()));
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    throw new UsageError(`"${text}" is not a rectangle. Write it as X,Y,WIDTH,HEIGHT.`);
  }
  const [x, y, width, height] = parts as [number, number, number, number];
  return { x, y, width, height };
}

function rectFlag(args: Args): Rect | undefined {
  const value = flag(args, "rect");
  return value === undefined ? undefined : parseRect(value);
}

/** A request and the window it is for, when one was named. */
function envelope(
  target: AgentTarget | undefined,
  request: AgentEnvelope["request"],
): AgentEnvelope {
  return target ? { target, request } : { request };
}

/** Leave out what was not given, so a request carries no undefined keys. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

// ---------------------------------------------------------------- socket

class NoApp extends Error {}

/** Send one request to the app and wait for its reply. */
function send(socketPath: string, envelope: AgentEnvelope): Promise<AgentReply> {
  return new Promise((resolve, reject) => {
    const connection = net.createConnection(socketPath);
    let received = "";
    connection.setEncoding("utf8");
    connection.on("connect", () => {
      connection.write(`${JSON.stringify(envelope)}\n`);
    });
    connection.on("data", (chunk: string) => {
      received += chunk;
    });
    connection.on("end", () => {
      try {
        resolve(JSON.parse(received) as AgentReply);
      } catch {
        reject(new Error("The app sent back something that is not a reply."));
      }
    });
    connection.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT" || error.code === "ECONNREFUSED") reject(new NoApp());
      else reject(error);
    });
  });
}

const BUSY_TRIES = 12;
const BUSY_WAIT_MS = 250;

/** Send a request, trying again for a few seconds while the window is busy. */
async function sendPatiently(socketPath: string, envelope: AgentEnvelope): Promise<AgentReply> {
  for (let attempt = 1; ; attempt++) {
    const reply = await send(socketPath, envelope);
    if (reply.ok || reply.code !== "busy" || attempt >= BUSY_TRIES) return reply;
    await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
  }
}

// ------------------------------------------------------------- file mode

/** The requests that need a window: a history, a screen, or something only a page can do. */
const NEEDS_APP = new Set([
  "undo",
  "redo",
  "checkpoint",
  "group",
  "changed",
  "prefs",
  "show",
  "png",
  "reference",
]);

/**
 * Answer a request against a file, with no app.
 *
 * A script that changes the document writes the file back, and the file
 * as it was is kept beside it with `.bak` on the end: there is no Undo
 * here to take the run back with.
 */
async function answerFromFile(
  filePath: string,
  request: AgentRequest,
): Promise<{ reply: AgentReply; note: string }> {
  if (NEEDS_APP.has(request.cmd)) {
    return {
      reply: {
        ok: false,
        code: "unsupported",
        error: `\`${request.cmd}\` needs the app: "${path.basename(filePath)}" is not open in Ascii Plates.`,
      },
      note: "",
    };
  }
  let original: string;
  try {
    original = readFileSync(filePath, "utf8");
  } catch {
    return {
      reply: { ok: false, code: "bad-request", error: `Could not read "${filePath}".` },
      note: "",
    };
  }
  const store = new EditorStore({ storage: null });
  try {
    store.openPlate(deserializePlate(original), path.basename(filePath), filePath);
  } catch {
    return {
      reply: {
        ok: false,
        code: "bad-request",
        error: `"${filePath}" is damaged or is not an Ascii Plates document.`,
      },
      note: "",
    };
  }
  const host: AgentHost = {
    write: async (target, contents) => {
      writeFileSync(target, contents, "utf8");
    },
  };
  const reply = await new Agent(store, host).handle(request);
  let note = "";
  if (reply.ok && store.getState().dirty) {
    const backup = `${filePath}.bak`;
    copyFileSync(filePath, backup);
    writeFileSync(filePath, serializePlate(store.getState().plate), "utf8");
    reply.document.dirty = false;
    note = `Wrote ${filePath}. The file as it was is in ${backup}.`;
  }
  return { reply, note };
}

// ---------------------------------------------------------------- output

function describeDocument(reply: AgentReply): string {
  const document = reply.document;
  if (!document) return "";
  const where = document.filePath ?? document.fileName;
  return `# ${where} · revision ${document.revision}${document.dirty ? " · unsaved changes" : ""}`;
}

/** The widest a value is written on one line before it is opened out. */
const LINE_WIDTH = 100;

/**
 * JSON, opened out only where a value would not fit on a line. A reader
 * paying by the word reads a rectangle as one line, not six.
 */
function format(value: unknown, indent = ""): string {
  const flat = JSON.stringify(value);
  if (flat === undefined) return "null";
  if (typeof value !== "object" || value === null || indent.length + flat.length <= LINE_WIDTH) {
    return flat;
  }
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    return `[\n${value.map((item) => `${inner}${format(item, inner)}`).join(",\n")}\n${indent}]`;
  }
  const entries = Object.entries(value).filter(([, item]) => item !== undefined);
  return `{\n${entries
    .map(([key, item]) => `${inner}${JSON.stringify(key)}: ${format(item, inner)}`)
    .join(",\n")}\n${indent}}`;
}

function print(value: unknown): void {
  if (value === null || value === undefined) return;
  if (typeof value === "string") {
    process.stdout.write(`${value}\n`);
    return;
  }
  // A dry run's picture of the result is text to be read as it is laid
  // out, not a string with its line breaks spelled out.
  const { view, ...rest } = value as { view?: unknown };
  if (typeof view === "string" && !Array.isArray(value)) {
    process.stdout.write(`${format(rest)}\n${view}\n`);
    return;
  }
  process.stdout.write(`${format(value)}\n`);
}

/** Refuse to write over a file that is already there, unless that was allowed. */
function refuseOverwrite(target: string, args: Args): void {
  if (existsSync(target) && !has(args, "allow-destructive")) {
    process.stderr.write(
      `"${target}" already exists, and writing over it cannot be undone. ` +
        "Choose another name, or ask first and use --allow-destructive.\n",
    );
    process.exit(EXIT.destructive);
  }
}

/** The folders the system clears by itself, where nothing is kept for long. */
function temporaryFolders(): string[] {
  const candidates = [os.tmpdir(), process.env.TMPDIR, "/tmp", "/private/tmp"];
  return candidates.flatMap((folder) => {
    if (!folder) return [];
    try {
      return [realpathSync(folder)];
    } catch {
      return [];
    }
  });
}

/** Whether a path is somewhere temporary: a scratch picture, not anyone's work. */
function isTemporary(target: string): boolean {
  let folder: string;
  try {
    folder = realpathSync(path.dirname(target));
  } catch {
    return false;
  }
  return temporaryFolders().some(
    (root) => folder === root || folder.startsWith(`${root}${path.sep}`),
  );
}

/**
 * Where a picture or an export goes. Writing over a file that is there
 * is refused, except in a temporary folder: a render checked, changed and
 * rendered again is the commonest thing a script does, and the file it
 * replaces was its own.
 */
function outputPath(args: Args, what: string): string {
  const target = args.positional[1];
  if (!target) throw new UsageError(`${what} needs a file to write to.`);
  const resolved = path.resolve(target);
  if (!isTemporary(resolved)) refuseOverwrite(resolved, args);
  return resolved;
}

function readScript(args: Args): { code: string; name: string | undefined } {
  const inline = flag(args, "e");
  if (inline !== undefined) return { code: inline, name: undefined };
  const source = args.positional[1];
  if (!source) throw new UsageError("run needs a script: a file, -e CODE, or - for stdin.");
  if (source === "-") return { code: readFileSync(0, "utf8"), name: undefined };
  const name = path
    .basename(source)
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ");
  return { code: readFileSync(source, "utf8"), name };
}

// --------------------------------------------------------------- command

/** What a command sends, and what to do with the answer. */
interface Plan {
  request: AgentEnvelope["request"];
  /** Turn the reply's result into what is printed. Printed as it is when left out. */
  finish?: (result: unknown) => unknown;
}

function writeImage(target: string, result: unknown): unknown {
  const { base64, ...rest } = result as { base64: string };
  writeFileSync(target, Buffer.from(base64, "base64"));
  return { wrote: target, ...rest };
}

function plan(args: Args): Plan {
  const [command, first] = args.positional;
  const layer = flag(args, "layer");
  const allowDestructive = has(args, "allow-destructive") ? true : undefined;
  switch (command) {
    case "windows":
    case "new":
    case "focus":
    case "commands":
    case "state":
    case "info":
      return { request: { cmd: command } };
    case "open":
      if (!first) throw new UsageError("open needs a file.");
      return { request: { cmd: "open", path: path.resolve(first) } };
    case "close":
      return { request: compact({ cmd: "close", allowDestructive }) };
    case "command":
      if (!first) throw new UsageError("command needs the name of a menu command.");
      return { request: { cmd: "command", name: first } };
    case "key":
      if (!first) throw new UsageError("key needs the keys to press.");
      return { request: { cmd: "key", keys: first } };
    case "view":
      return {
        request: compact({
          cmd: "view",
          layer,
          rect: rectFlag(args),
          colors: has(args, "colors") ? true : undefined,
          rulers: has(args, "no-rulers") ? false : undefined,
        }),
      };
    case "cells":
      return { request: compact({ cmd: "cells", layer, rect: rectFlag(args) }) };
    case "find": {
      const chars = args.flags.get("char");
      return {
        request: compact({
          cmd: "find",
          layer,
          rect: rectFlag(args),
          char: chars,
          fg: numberFlag(args, "fg"),
          bg: numberFlag(args, "bg"),
          attrs: numberFlag(args, "attrs"),
          empty: has(args, "empty") ? true : has(args, "drawn") ? false : undefined,
        }),
      };
    }
    case "changed": {
      const since = numberFlag(args, "since");
      if (since === undefined) throw new UsageError("changed needs --since REVISION.");
      return { request: { cmd: "changed", since } };
    }
    case "run": {
      const { code, name } = readScript(args);
      const raw = flag(args, "args");
      let scriptArgs: unknown;
      if (raw !== undefined) {
        try {
          scriptArgs = JSON.parse(raw);
        } catch {
          throw new UsageError("--args must be JSON.");
        }
      }
      return {
        request: compact({
          cmd: "run",
          code,
          label: flag(args, "label") ?? name,
          dryRun: has(args, "dry-run") ? true : undefined,
          ifRevision: numberFlag(args, "if-revision"),
          allowDestructive,
          args: scriptArgs,
        }),
      };
    }
    case "clear":
      // A script of one line, so it reports and undoes as a run does.
      return {
        request: compact({
          cmd: "run",
          code: "store.clearCanvas();",
          label: "Clear canvas",
          dryRun: has(args, "dry-run") ? true : undefined,
          ifRevision: numberFlag(args, "if-revision"),
        }),
      };
    case "undo":
      return {
        request: compact({
          cmd: "undo",
          steps: first === undefined ? undefined : Number(first),
          to: flag(args, "to"),
        }),
      };
    case "redo":
      return {
        request: compact({ cmd: "redo", steps: first === undefined ? undefined : Number(first) }),
      };
    case "checkpoint":
      return { request: compact({ cmd: "checkpoint", name: first }) };
    case "group": {
      const since = flag(args, "since");
      if (!since) throw new UsageError("group needs --since CHECKPOINT.");
      return { request: compact({ cmd: "group", since, label: flag(args, "label") }) };
    }
    case "prefs":
      if (first !== "status" && first !== "restore") {
        throw new UsageError("prefs needs status or restore.");
      }
      return { request: { cmd: "prefs", action: first } };
    case "glyphs":
      if (!first) throw new UsageError("glyphs needs some characters.");
      return {
        request: compact({
          cmd: "glyphs",
          chars: args.positional.slice(1).join(""),
          bitmap: has(args, "bitmap") ? true : undefined,
        }),
      };
    case "chars": {
      const words = args.positional.slice(1);
      // A last word that names a picture is where the sheet goes.
      const picture = words.at(-1)?.toLowerCase().endsWith(".png") ? words.pop() : undefined;
      const block = flag(args, "block");
      const category = flag(args, "category");
      if (block !== undefined && category !== undefined) {
        throw new UsageError("chars takes --block or --category, not both.");
      }
      if (words.length === 0 && block === undefined && category === undefined) {
        throw new UsageError("chars needs something to search for, --block or --category.");
      }
      let target: string | undefined;
      if (picture) {
        const resolved = path.resolve(picture);
        if (!isTemporary(resolved)) refuseOverwrite(resolved, args);
        target = resolved;
      }
      const request = compact({
        cmd: "chars",
        query: words.length > 0 ? words.join(" ") : undefined,
        block,
        category,
        limit: numberFlag(args, "limit"),
        skip: numberFlag(args, "skip"),
        sheet: target ? true : undefined,
      });
      if (!target) return { request };
      const sheetPath = target;
      return {
        request,
        finish: (result) => {
          const { sheet, ...rest } = result as { sheet: { base64: string } };
          const { base64, ...size } = sheet;
          writeFileSync(sheetPath, Buffer.from(base64, "base64"));
          return { wrote: sheetPath, ...size, ...rest };
        },
      };
    }
    case "png": {
      const target = outputPath(args, "png");
      return {
        request: compact({
          cmd: "png",
          scale: numberFlag(args, "scale"),
          editor: has(args, "editor") ? true : undefined,
        }),
        finish: (result) => writeImage(target, result),
      };
    }
    case "screenshot": {
      const target = outputPath(args, "screenshot");
      return { request: { cmd: "screenshot" }, finish: (result) => writeImage(target, result) };
    }
    case "reference": {
      const target = first ? outputPath(args, "reference") : null;
      return {
        request: { cmd: "reference" },
        finish: (result) => {
          if (!result) return "There is no reference image.";
          const { image, ...placement } = result as {
            image: { base64: string; type: string } | null;
          };
          if (!target || !image) return { ...placement, image: image ? image.type : null };
          writeFileSync(target, Buffer.from(image.base64, "base64"));
          return { ...placement, wrote: target, type: image.type };
        },
      };
    }
    case "show": {
      if (!first) throw new UsageError("show needs a rectangle: X,Y,WIDTH,HEIGHT.");
      return {
        request: compact({
          cmd: "show",
          rect: parseRect(first),
          reveal: has(args, "no-reveal") ? false : undefined,
        }),
      };
    }
    case "export": {
      const target = outputPath(args, "export");
      const extension = path.extname(target).toLowerCase();
      const format =
        extension === ".plate"
          ? "plate"
          : extension === ".utf8ans"
            ? has(args, "truecolor")
              ? "ans24"
              : "ans"
            : extension === ".txt"
              ? "txt"
              : null;
      if (!format) throw new UsageError("export writes .txt, .utf8ans or .plate.");
      return {
        request: { cmd: "export", format },
        finish: (result) => {
          writeFileSync(target, (result as { contents: string }).contents, "utf8");
          return { wrote: target };
        },
      };
    }
    case "save":
      return { request: compact({ cmd: "save", path: first ? path.resolve(first) : undefined }) };
    default:
      throw new UsageError(
        command ? `There is no command "${command}".` : "Give a command. --help lists them.",
      );
  }
}

/** The requests the main process answers itself, which a file on its own cannot. */
const APP_ONLY = new Set([
  "windows",
  "new",
  "open",
  "focus",
  "close",
  "commands",
  "command",
  "key",
  "screenshot",
]);

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (has(args, "help") || args.positional.length === 0) {
    process.stdout.write(USAGE);
    return 0;
  }
  const socketPath = flag(args, "socket") ?? agentSocketPath();
  const file = flag(args, "file");
  const filePath = file === undefined ? null : path.resolve(file);
  const window = numberFlag(args, "window");
  const { request, finish } = plan(args);

  // Saving over a file that is there, other than the document's own, is
  // a write an undo cannot take back.
  const saveTo = request.cmd === "save" ? (request.path as string | undefined) : undefined;

  let target: AgentTarget | undefined = window === undefined ? undefined : { window };
  let reply: AgentReply;
  let note = "";
  try {
    if (filePath && window === undefined) {
      // Its window, if the app has it open: writing the file behind an
      // open window would be overwritten by that window's next save.
      const listed = await send(socketPath, { request: { cmd: "windows" } });
      const open =
        listed.ok &&
        (listed.result as { id: number; filePath: string | null }[]).find(
          (entry) => entry.filePath === filePath,
        );
      if (open) target = { window: open.id };
      else throw new NoApp();
    }
    if (saveTo && existsSync(saveTo)) {
      const info = await send(socketPath, envelope(target, { cmd: "info" }));
      if (!info.ok || info.document.filePath !== saveTo) refuseOverwrite(saveTo, args);
    }
    reply = await sendPatiently(socketPath, envelope(target, request));
  } catch (error) {
    if (!(error instanceof NoApp)) throw error;
    if (!filePath || APP_ONLY.has(request.cmd)) {
      process.stderr.write(
        "Ascii Plates is not running, or its bridge is off. Open the app and turn on " +
          "Settings ▸ General ▸ Allow control from other programs.\n",
      );
      return 1;
    }
    if (saveTo && saveTo !== filePath) refuseOverwrite(saveTo, args);
    ({ reply, note } = await answerFromFile(filePath, request as AgentRequest));
  }

  const heading = describeDocument(reply);
  if (heading) process.stderr.write(`${heading}\n`);
  if (!reply.ok) {
    process.stderr.write(`${reply.error}\n`);
    return EXIT[reply.code] ?? 1;
  }
  print(finish ? finish(reply.result) : reply.result);
  if (note) process.stderr.write(`${note}\n`);
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    if (error instanceof UsageError) {
      process.stderr.write(`${error.message}\n`);
    } else {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    }
    process.exitCode = 1;
  },
);
