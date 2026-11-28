#!/usr/bin/env node
/**
 * The `plates` command: see cli/plates.ts.
 *
 * This is only the way in. The command is built to dist-cli/ by
 * `npm run build:cli`, and this says so when it has not been.
 */

import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const built = fileURLToPath(new URL("../dist-cli/plates.cjs", import.meta.url));
if (!existsSync(built)) {
  process.stderr.write(
    "The plates command has not been built. Run `npm run build:cli` in the Ascii Plates repository.\n",
  );
  process.exit(1);
}
// Node has a localStorage of its own, which warns when it is looked at
// with no file behind it. The editor's store looks, to find a browser's.
// There is none here and nothing is kept, so there is none to find.
Object.defineProperty(globalThis, "localStorage", { value: undefined, configurable: true });
createRequire(import.meta.url)(built);
