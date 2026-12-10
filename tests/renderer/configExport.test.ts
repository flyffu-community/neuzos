import { describe, expect, it } from "vitest";
import type { ConfigExportPayloadV2 } from "../../src/renderer/src/lib/types";
import { sanitizeConfigForExport } from "../../src/renderer/src/lib/configExport";

const payload = (rest: Record<string, unknown>): ConfigExportPayloadV2 =>
  ({
    schemaVersion: 2,
    exportedAt: "2026-12-09T00:00:00.000Z",
    categories: [],
    ...rest,
  }) as ConfigExportPayloadV2;

describe("sanitizeConfigForExport", () => {
  it("keeps a config without local paths as it is", () => {
    const input = payload({
      sessions: [
        { id: "1", name: "Main", srcOverwrite: "https://universe.flyff.com" },
      ],
    });
    const result = sanitizeConfigForExport(input);
    expect(result.sanitized).toBe(false);
    expect(result.payload).toEqual(input);
  });

  it("empties strings with local paths", () => {
    const result = sanitizeConfigForExport(
      payload({
        sessions: [
          {
            id: "1",
            name: "/home/someone/flyff",
            icon: "C:\\Users\\someone\\icon.png",
          },
        ],
      }),
    );
    expect(result.sanitized).toBe(true);
    expect(result.payload._sanitized).toBe(true);
    expect(result.payload.sessions).toEqual([{ id: "1", name: "", icon: "" }]);
  });

  it("drops partitionOverwrite and a local srcOverwrite", () => {
    const result = sanitizeConfigForExport(
      payload({
        sessions: [
          {
            id: "1",
            partitionOverwrite: "persist:x",
            srcOverwrite: "/Users/someone/index.html",
          },
        ],
      }),
    );
    expect(result.sanitized).toBe(true);
    expect(result.payload.sessions).toEqual([{ id: "1" }]);
  });

  it("does not change the payload it gets", () => {
    const input = payload({ sessions: [{ id: "1", name: "/home/someone" }] });
    sanitizeConfigForExport(input);
    expect(input.sessions).toEqual([{ id: "1", name: "/home/someone" }]);
  });
});
