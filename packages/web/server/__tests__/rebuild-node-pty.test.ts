/**
 * Tests for the root postinstall script `scripts/rebuild-node-pty.js`.
 *
 * DirectTerminal (direct-terminal-ws.ts) needs node-pty's native module. The
 * postinstall script rebuilds it with node-gyp. Outside CI a failed rebuild only
 * warns, so a developer install still completes. In CI it must fail the install,
 * otherwise a broken node-gyp (for example a header download failure) leaves
 * DirectTerminal broken while every job stays green.
 *
 * Each test copies the script into a temporary repo root with a stub node-pty
 * directory, and puts a stub `npx` first on PATH so no real node-gyp runs.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = join(__dirname, "..", "..", "..", "..", "scripts", "rebuild-node-pty.js");

let root: string;

function setUp(npxExitCode: number): void {
  mkdirSync(join(root, "scripts"));
  copyFileSync(SCRIPT, join(root, "scripts", "rebuild-node-pty.js"));
  mkdirSync(join(root, "node_modules/.pnpm/node-pty@1.1.0/node_modules/node-pty"), {
    recursive: true,
  });
  mkdirSync(join(root, "bin"));
  const npx = join(root, "bin", "npx");
  writeFileSync(npx, `#!/bin/sh\nexit ${npxExitCode}\n`);
  chmodSync(npx, 0o755);
}

function run(ci: string | undefined): number | null {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${join(root, "bin")}:${process.env.PATH}`,
  };
  delete env.CI;
  if (ci !== undefined) env.CI = ci;
  const result = spawnSync(process.execPath, [join(root, "scripts", "rebuild-node-pty.js")], {
    env,
    encoding: "utf-8",
    timeout: 30_000,
  });
  return result.status;
}

describe("scripts/rebuild-node-pty.js", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "ao-rebuild-node-pty-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("fails the install when the rebuild fails and CI=true", () => {
    setUp(1);
    expect(run("true")).toBe(1);
  });

  it("does not fail a local install when the rebuild fails", () => {
    setUp(1);
    expect(run(undefined)).toBe(0);
  });

  it("succeeds in CI when the rebuild succeeds", () => {
    setUp(0);
    expect(run("true")).toBe(0);
  });
});
