import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("manifest is installable", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, ".");
  assert.equal(m.scope, ".");
  const sizes = m.icons.map((i) => i.sizes + ":" + i.purpose);
  assert.ok(sizes.includes("192x192:any"));
  assert.ok(sizes.includes("512x512:any"));
  assert.ok(sizes.includes("512x512:maskable"));
});

test("icons and favicons exist", () => {
  for (const f of ["favicon.ico", "favicon-32.png", "apple-touch-icon.png",
    "icon-192.png", "icon-512.png", "maskable-512.png"]) {
    assert.ok(existsSync(new URL("../" + f, import.meta.url)), f);
  }
});

test("index wires manifest, install meta, versioned assets", () => {
  const html = read("index.html");
  assert.match(html, /rel="manifest"/);
  assert.match(html, /apple-mobile-web-app-capable/);
  assert.match(html, /Install on your phone/);
  assert.match(html, /Add to Home Screen/);
  const versions = [...html.matchAll(/\?v=([\w-]+)/g)].map((m) => m[1]);
  assert.ok(versions.length >= 4);
  assert.ok(versions.every((v) => v === versions[0]), "one shared asset version");
});

test("service worker precaches shell with matching version", () => {
  const sw = read("sw.js");
  const html = read("index.html");
  const v = html.match(/\?v=([\w-]+)/)[1];
  assert.ok(sw.includes(v), "sw cache tied to asset version");
  for (const f of ["index.html", "manifest.webmanifest", "src/app.js", "src/engine.js", "icon-512.png"]) {
    assert.ok(sw.includes(f), f);
  }
});

test("unified pointer input with drag paint, hover gated", () => {
  const app = read("src/app.js");
  assert.match(app, /pointerdown/);
  assert.match(app, /pointermove/);
  assert.match(app, /setPointerCapture/);
  assert.match(app, /contextmenu/);
  const css = read("src/styles/app.css");
  assert.match(css, /touch-action:\s*none/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(css, /overflow-x:\s*hidden/);
});
