import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const dist = join(process.cwd(), "dist");
const manifest = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf8"));
const serviceWorker = readFileSync(join(dist, "sw.js"), "utf8");
const html = readFileSync(join(dist, "index.html"), "utf8");

assert.equal(manifest.display, "standalone");
assert.equal(manifest.start_url, "/");
assert.ok(html.includes('rel="manifest"'));
assert.ok(serviceWorker.includes('request.mode === "navigate"'));
assert.ok(serviceWorker.includes("caches.match(\"/\")"));
assert.ok(serviceWorker.includes('url.pathname.startsWith("/api/")'));

for (const icon of manifest.icons) {
  const iconPath = join(dist, icon.src.slice(1).replaceAll("/", "\\"));
  const header = readFileSync(iconPath).subarray(0, 24);
  assert.equal(header.subarray(1, 4).toString(), "PNG");
  assert.equal(header.readUInt32BE(16), Number(icon.sizes.split("x")[0]));
  assert.equal(header.readUInt32BE(20), Number(icon.sizes.split("x")[1]));
  assert.ok(statSync(iconPath).size > 100);
}

console.log("PWA manifest, offline shell, and install icons passed.");
