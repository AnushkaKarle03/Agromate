import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { resources } from "../src/i18n/index.js";

const referenceKeys = Object.keys(resources.en.translation).sort();
const errors = [];
const sourceFiles = [];

function collectSourceFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) collectSourceFiles(path);
    else if (/\.(jsx|js)$/.test(entry.name)) sourceFiles.push(path);
  }
}

collectSourceFiles(join(process.cwd(), "src"));

const referencedKeys = new Set();
for (const path of sourceFiles) {
  const source = readFileSync(path, "utf8");
  for (const match of source.matchAll(/\bt\(\s*["']([^"']+)["']/g)) {
    referencedKeys.add(match[1]);
  }
}

const missingReferences = [...referencedKeys].filter((key) => !(key in resources.en.translation));
if (missingReferences.length) {
  errors.push(`en: missing UI keys [${missingReferences.sort().join(", ")}]`);
}

for (const language of ["hi", "mr"]) {
  const translation = resources[language]?.translation || {};
  const keys = Object.keys(translation).sort();
  const missing = referenceKeys.filter((key) => !(key in translation));
  const extra = keys.filter((key) => !(key in resources.en.translation));
  const empty = referenceKeys.filter((key) => !String(translation[key] || "").trim());

  if (missing.length || extra.length || empty.length) {
    errors.push(`${language}: missing [${missing.join(", ")}], extra [${extra.join(", ")}], empty [${empty.join(", ")}]`);
  }
}

if (errors.length) {
  console.error(`Translation coverage check failed:\n${errors.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`Translation key coverage passed: ${referenceKeys.length} keys in en, hi, and mr.`);
}
