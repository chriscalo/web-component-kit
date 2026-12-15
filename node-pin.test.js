import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Each Node release ships its own npm, and that npm ships its own glob. These
// are the first releases per major whose bundled npm no longer ships a glob
// affected by CVE-2025-64756 (GHSA-5j98-mcp5-4vw2). Node 20 is end of life and
// never got one, so a floating "20" stays vulnerable.
const FIRST_FIXED = {
  22: "22.22.2",
  24: "24.13.1",
  // Node 26.0.0 bundles npm 11.12.1, which depends on glob ^13.0.6.
  26: "26.0.0",
};

const workflowsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  ".github",
  "workflows",
);

function nodeVersionsInWorkflows() {
  return readdirSync(workflowsDir)
    .filter((name) => /\.ya?ml$/.test(name))
    .flatMap((name) => {
      const text = readFileSync(join(workflowsDir, name), "utf8");
      return [...text.matchAll(/node-version:\s*["']?([\w.]+)["']?/g)]
        .map((match) => ({ workflow: name, version: match[1] }));
    });
}

function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

test("workflows pin a Node whose bundled npm ships a patched glob", () => {
  const pins = nodeVersionsInWorkflows();
  assert.ok(pins.length > 0, "expected at least one node-version in workflows");

  for (const { workflow, version } of pins) {
    const major = Number(version.split(".")[0]);
    const firstFixed = FIRST_FIXED[major];
    assert.ok(
      firstFixed,
      `${workflow}: node-version ${version} is on a major with no patched ` +
        `npm; use one of ${Object.keys(FIRST_FIXED).join(", ")}`,
    );
    // A floating major ("24") resolves to the latest release, which is fixed.
    if (version.includes(".")) {
      assert.ok(
        compareVersions(version, firstFixed) >= 0,
        `${workflow}: node-version ${version} is below ${firstFixed}; its ` +
          "bundled npm ships a glob affected by CVE-2025-64756",
      );
    }
  }
});
