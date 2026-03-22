/**
 * Packages the dist/ folder into a .ccx file for direct InDesign installation.
 *
 * A .ccx is a ZIP archive with the plugin files at the archive root
 * (manifest.json, index.html, index.js, icons/, etc.).
 *
 * Usage:  node scripts/package-ccx.js
 * Output: lm-design-<version>.ccx in the project root
 */

const fs = require("fs");
const path = require("path");
const archiver = require("archiver");

const distDir = path.resolve(__dirname, "..", "dist");
const manifest = JSON.parse(
  fs.readFileSync(path.join(distDir, "manifest.json"), "utf8"),
);

const version = manifest.version || "0.0.0";
const outName = `lm-design-${version}.ccx`;
const outPath = path.resolve(__dirname, "..", outName);

if (!fs.existsSync(distDir)) {
  console.error("dist/ not found. Run `npm run build` first.");
  process.exit(1);
}

const output = fs.createWriteStream(outPath);
const archive = archiver("zip", { zlib: { level: 9 } });

output.on("close", () => {
  const sizeKB = (archive.pointer() / 1024).toFixed(1);
  console.log(`\n  Created ${outName} (${sizeKB} KB)\n`);
  console.log("  Install in InDesign:");
  console.log("    Double-click the .ccx file, or run:");
  console.log(`    UnifiedPluginInstallerAgent.exe /install "${path.resolve(outPath)}"\n`);
});

archive.on("error", (err) => {
  throw err;
});

archive.pipe(output);
archive.directory(distDir, false);
archive.finalize();
