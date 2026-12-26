// Moving the data folder from its old name (~/.claude-history) to ~/.sessiondex.
import { test, afterAll } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { migrateLegacyHome, dataHome } from "../../services/config";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-home-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

function setup(name: string) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir);
  return { home: path.join(dir, ".sessiondex"), legacy: path.join(dir, ".claude-history") };
}

test("moves the old folder, with its index and config, to the new name", () => {
  const { home, legacy } = setup("move");
  fs.mkdirSync(legacy);
  fs.writeFileSync(path.join(legacy, "index.db"), "db");
  fs.writeFileSync(path.join(legacy, "index.db-wal"), "wal");
  fs.writeFileSync(path.join(legacy, "config.json"), "{}");

  assert.equal(migrateLegacyHome(home, legacy), home);
  assert.equal(fs.existsSync(legacy), false);
  assert.deepEqual(fs.readdirSync(home).sort(), ["config.json", "index.db", "index.db-wal"]);
  assert.equal(fs.readFileSync(path.join(home, "index.db"), "utf8"), "db");
});

test("leaves both folders alone when the new one already exists", () => {
  const { home, legacy } = setup("both");
  fs.mkdirSync(legacy);
  fs.writeFileSync(path.join(legacy, "index.db"), "old");
  fs.mkdirSync(home);
  fs.writeFileSync(path.join(home, "index.db"), "new");

  assert.equal(migrateLegacyHome(home, legacy), home);
  assert.equal(fs.readFileSync(path.join(legacy, "index.db"), "utf8"), "old");
  assert.equal(fs.readFileSync(path.join(home, "index.db"), "utf8"), "new");
});

test("uses the new folder on a fresh install", () => {
  const { home, legacy } = setup("fresh");
  assert.equal(migrateLegacyHome(home, legacy), home);
  assert.equal(fs.existsSync(home), false); // created later, when something is written
});

test("keeps using the old folder if it cannot be moved", () => {
  const { legacy } = setup("blocked");
  fs.mkdirSync(legacy);
  fs.writeFileSync(path.join(legacy, "index.db"), "db");
  const home = path.join(tmp, "blocked", "no-such-parent", ".sessiondex"); // rename fails: parent missing

  assert.equal(migrateLegacyHome(home, legacy), legacy);
  assert.equal(fs.readFileSync(path.join(legacy, "index.db"), "utf8"), "db");
});

test("SESSIONDEX_HOME wins, and the old CLAUDE_HISTORY_HOME still works", () => {
  const saved = { s: process.env.SESSIONDEX_HOME, c: process.env.CLAUDE_HISTORY_HOME };
  try {
    delete process.env.SESSIONDEX_HOME;
    process.env.CLAUDE_HISTORY_HOME = path.join(tmp, "old-env");
    assert.equal(dataHome(), path.join(tmp, "old-env"));
    process.env.SESSIONDEX_HOME = path.join(tmp, "new-env");
    assert.equal(dataHome(), path.join(tmp, "new-env"));
  } finally {
    for (const [k, v] of [["SESSIONDEX_HOME", saved.s], ["CLAUDE_HISTORY_HOME", saved.c]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
