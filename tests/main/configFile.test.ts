import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readConfigFile, writeConfigFile } from "../../src/main/configFile";

let dir: string;
let file: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "neuzos-config-"));
  file = path.join(dir, "config.json");
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("readConfigFile", () => {
  it("returns null when the file does not exist", () => {
    expect(readConfigFile(file)).toBeNull();
  });

  it("returns the parsed object", () => {
    fs.writeFileSync(file, '{"sessions":[{"id":"1"}]}');
    expect(readConfigFile(file)).toEqual({ sessions: [{ id: "1" }] });
  });

  it("moves a truncated file aside and returns null", () => {
    fs.writeFileSync(file, '{"sessions": [{"id": "1", "na');
    expect(readConfigFile(file)).toBeNull();
    expect(fs.existsSync(file)).toBe(false);
    const backups = fs
      .readdirSync(dir)
      .filter((name) => name.startsWith("config.broken-"));
    expect(backups).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, backups[0]), "utf8")).toBe(
      '{"sessions": [{"id": "1", "na',
    );
  });

  it("treats valid JSON that is not an object as broken", () => {
    for (const content of ["null", "[]", "42", ""]) {
      fs.writeFileSync(file, content);
      expect(readConfigFile(file)).toBeNull();
      expect(fs.existsSync(file)).toBe(false);
    }
  });
});

describe("writeConfigFile", () => {
  it("writes formatted JSON that reads back", () => {
    writeConfigFile(file, { a: 1 });
    expect(fs.readFileSync(file, "utf8")).toBe('{\n  "a": 1\n}');
    expect(readConfigFile(file)).toEqual({ a: 1 });
  });

  it("replaces an existing file and leaves no temp file behind", () => {
    fs.writeFileSync(file, '{"old":true}');
    writeConfigFile(file, { new: true });
    expect(readConfigFile(file)).toEqual({ new: true });
    expect(fs.readdirSync(dir)).toEqual(["config.json"]);
  });

  it("keeps the old file when the data cannot be serialized", () => {
    fs.writeFileSync(file, '{"old":true}');
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => writeConfigFile(file, circular)).toThrow();
    expect(readConfigFile(file)).toEqual({ old: true });
  });
});
