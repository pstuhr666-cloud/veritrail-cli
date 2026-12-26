// An old Node.js gets a clear message, not a crash. Run: node --test test/*.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MIN_NODE, tooOld } from "../src/node-version.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("an old Node.js is told which version it needs and which it has", () => {
  assert.match(tooOld("18.20.8"), /needs Node\.js 20 or newer\. You have 18\.20\.8\./);
  assert.match(tooOld("9.1.0"), /You have 9\.1\.0/);
  for (const v of ["20.0.0", "24.13.0", "100.0.0"]) assert.equal(tooOld(v), null, v);
});

test("the version is checked before anything else, and matches package.json", () => {
  assert.equal(JSON.parse(read("../package.json")).engines.node, ">=" + MIN_NODE);
  assert.match(read("../bin/veritrail.js").split("\n").find((l) => l.startsWith("import")), /node-version\.js/);
});
