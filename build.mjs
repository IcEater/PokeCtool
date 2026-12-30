import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.join(__dirname, "src");
const DIST_DIR = path.join(__dirname, "dist");
const OUT_FILE = path.join(DIST_DIR, "pokectool.user.js");

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8"));

const MODULE_ORDER = [
  "constants.js",
  "save.js",
  "taste.js",
  "styles.js",
  "overlay.js",
];

function stripImportsExports(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^\s*export\s+(?=(?:async\s+)?function|const|let|var|class)\b/gm, "")
    .trim();
}

const header = fs
  .readFileSync(path.join(SRC_DIR, "meta.js"), "utf8")
  .replace(/__VERSION__/g, pkg.version)
  .trim();

const bodyParts = MODULE_ORDER.map((filename) => {
  const fullPath = path.join(SRC_DIR, filename);
  const raw = fs.readFileSync(fullPath, "utf8");
  const cleaned = stripImportsExports(raw);
  return `  // --- ${filename} ---\n${cleaned.replace(/^/gm, "  ")}`;
});

const output = `${header}

(() => {
  "use strict";

${bodyParts.join("\n\n")}

  initTasteOverlay();
})();
`;

fs.mkdirSync(DIST_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, output, "utf8");
console.log(`Built ${path.relative(__dirname, OUT_FILE)} (${output.length} bytes)`);
