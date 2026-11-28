/**
 * The names a script runs with, declared so the recipes here are
 * typechecked with the rest of the code: rename a store method and
 * `npm run typecheck` fails on the recipe that used it, rather than the
 * recipe failing in front of Claude.
 *
 * The names themselves are made in src/agent/script.ts.
 */

import type { ScriptScope } from "../../../../src/agent/script";

declare global {
  const store: ScriptScope["store"];
  const state: ScriptScope["state"];
  const plate: ScriptScope["plate"];
  const brush: ScriptScope["brush"];
  const composite: ScriptScope["composite"];
  const core: ScriptScope["core"];
  const edit: ScriptScope["edit"];
  const group: ScriptScope["group"];
  const layer: ScriptScope["layer"];
  const cell: ScriptScope["cell"];
  const shown: ScriptScope["shown"];
  const inside: ScriptScope["inside"];
  const shape: ScriptScope["shape"];
  const color: ScriptScope["color"];
  const rgb: ScriptScope["rgb"];
  const hex: ScriptScope["hex"];
  const mix: ScriptScope["mix"];
  const gradient: ScriptScope["gradient"];
  const reference: ScriptScope["reference"];
  const select: ScriptScope["select"];
  const mask: ScriptScope["mask"];
  const stroke: ScriptScope["stroke"];
  const log: ScriptScope["log"];
  /** Whatever --args gave. Untyped: a recipe says what it expects in its header. */
  // biome-ignore lint/suspicious/noExplicitAny: it is whatever JSON the caller wrote
  const args: any;
}
