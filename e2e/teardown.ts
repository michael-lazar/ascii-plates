/**
 * Last-ditch cleanup after the whole run.
 *
 * Each launch records its process id; a clean teardown kills its own app,
 * but a test that fails in an unexpected place can still slip one past.
 * Only ids this run wrote are signalled, so an app the user is running
 * themselves is left alone.
 *
 * Electron spawns helper processes, and killing the one Playwright started
 * orphans them rather than taking them down, so the whole subtree goes.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { PID_LOG } from "./app";

/** Every descendant of the given pids, deepest last. */
function descendants(roots: number[]): number[] {
  let table = "";
  try {
    table = execFileSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" });
  } catch {
    return [];
  }

  const children = new Map<number, number[]>();
  for (const line of table.split("\n")) {
    const [pid, parent] = line.trim().split(/\s+/).map(Number);
    if (!pid || parent === undefined) continue;
    children.set(parent, [...(children.get(parent) ?? []), pid]);
  }

  const found: number[] = [];
  const queue = [...roots];
  while (queue.length > 0) {
    const pid = queue.shift()!;
    for (const child of children.get(pid) ?? []) {
      found.push(child);
      queue.push(child);
    }
  }
  return found;
}

export default function teardown(): void {
  if (!existsSync(PID_LOG)) return;

  const roots = readFileSync(PID_LOG, "utf8")
    .split("\n")
    .map((line) => Number(line.trim()))
    .filter((pid) => Number.isInteger(pid) && pid > 0);

  // Children first, so nothing is reparented away mid-sweep.
  for (const pid of [...descendants(roots).reverse(), ...roots]) {
    try {
      // Signal 0 only asks whether it is still there.
      process.kill(pid, 0);
      process.kill(pid, "SIGKILL");
      console.log(`e2e: killed leaked Electron ${pid}`);
    } catch {
      // Already gone, which is the normal case.
    }
  }
  rmSync(PID_LOG, { force: true });
}
