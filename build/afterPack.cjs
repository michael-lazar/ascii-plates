/**
 * Ad-hoc sign the bundle when no certificate is available.
 *
 * Without this, electron-builder leaves the app with only the linker's
 * ad-hoc signature on the inner binary: the signature identifier is
 * "Electron" rather than the app's, and the Info.plist is not covered by
 * it. Ad-hoc signing the whole bundle produces a well-formed app that
 * launches cleanly on Apple silicon.
 *
 * This does nothing when a real identity is configured -- electron-builder
 * signs properly in that case, and this must not undo it.
 */

const { execFileSync } = require("node:child_process");
const path = require("node:path");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") return;

  // The universal build packs each architecture into a temporary directory
  // first; only the merged output is worth signing.
  if (context.appOutDir.includes("-temp")) return;

  const configured =
    process.env.CSC_LINK ||
    process.env.CSC_NAME ||
    process.env.CSC_IDENTITY_AUTO_DISCOVERY === "true";
  if (configured) return;

  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${appName}.app`);
  const entitlements = path.join(__dirname, "entitlements.mac.plist");

  execFileSync(
    "codesign",
    [
      "--force",
      "--deep",
      "--sign",
      "-", // ad-hoc
      "--options",
      "runtime",
      "--entitlements",
      entitlements,
      "--identifier",
      context.packager.appInfo.id,
      appPath,
    ],
    { stdio: "inherit" },
  );

  console.log(`  • ad-hoc signed  file=${appPath}`);
};
