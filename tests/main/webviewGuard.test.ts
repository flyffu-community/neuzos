import { describe, expect, it } from "vitest";
import type { WebPreferences } from "electron";
import { lockWebviewPreferences } from "../../src/main/webviewGuard";

const ownPreload = "/app/out/preload/webview.js";

describe("lockWebviewPreferences", () => {
  it("keeps our own webview preload", () => {
    const prefs: WebPreferences = { preload: ownPreload };
    lockWebviewPreferences(prefs, ownPreload);
    expect(prefs.preload).toBe(ownPreload);
  });

  it("keeps our preload when the path is written differently", () => {
    const prefs: WebPreferences = {
      preload: "/app/out/main/../preload/webview.js",
    };
    lockWebviewPreferences(prefs, ownPreload);
    expect(prefs.preload).toBe("/app/out/main/../preload/webview.js");
  });

  it("removes any other preload", () => {
    const prefs: WebPreferences = { preload: "/tmp/evil.js" };
    lockWebviewPreferences(prefs, ownPreload);
    expect(prefs.preload).toBeUndefined();
  });

  it("leaves webviews without preload alone", () => {
    const prefs: WebPreferences = {};
    lockWebviewPreferences(prefs, ownPreload);
    expect(prefs.preload).toBeUndefined();
  });

  it("turns node integration off and isolation and sandbox on", () => {
    const prefs: WebPreferences = {
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false,
    };
    lockWebviewPreferences(prefs, ownPreload);
    expect(prefs).toMatchObject({
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    });
  });
});
