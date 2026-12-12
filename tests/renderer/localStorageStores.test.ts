import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupActionPadStorage,
  cleanupActionPinsStorage,
  migratePublicWidgetStorage,
  migrateSettingsLocalStorage,
  readActionPadBackgroundTransparency,
  readActionPadRows,
  readActionPadWindowState,
  readActionPinsLatestPins,
  readFcoinCalculatorRate,
  readFloatingSessionWindowState,
  readMiniBrowserFavorites,
  readMiniBrowserWindowState,
  readNotepadState,
  readNotepadWindowState,
  readQuestlogState,
  readTodoState,
  readTodoWindowState,
  writeActionPadRows,
  writeActionPinsLatestPins,
} from "../../src/renderer/src/lib/localStorageStores";

const windowState = {
  x: 10,
  y: 20,
  width: 300,
  height: 400,
  isMinimized: true,
};
const rows = [{ id: "row", name: "Buffs", actionIds: ["a1", "a2"] }];

let items: Map<string, string>;

const store = (key: string, value: unknown) =>
  items.set(key, JSON.stringify(value));
const stored = (key: string) => JSON.parse(items.get(key) ?? "null");

beforeEach(() => {
  items = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return items.size;
      },
      key: (index: number) => [...items.keys()][index] ?? null,
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("migrateSettingsLocalStorage", () => {
  it("merges the old collapsed groups, newer values win", () => {
    store("neuzos.sessionSettings.collapsedGroups", { a: true, b: true });
    store("settings.collapsedGroups", { sessionSettings: { b: false } });
    migrateSettingsLocalStorage();
    expect(stored("settings.collapsedGroups")).toEqual({
      sessionSettings: { a: true, b: false },
    });
    expect(items.has("neuzos.sessionSettings.collapsedGroups")).toBe(false);
  });
});

describe("migratePublicWidgetStorage", () => {
  const storeLegacyWidgets = () => {
    store("widget.builtin.mini_browser.favorites", [
      { url: "https://example.com", title: "Example" },
    ]);
    store("floating-window-widget.builtin.mini_browser", windowState);
    store("widget.builtin.fcoin_calculator.rate", { rate: 200000000 });
    store("widget.builtin.notepad", {
      files: [{ id: "1", content: "note" }],
      tabLayoutMode: "vertical",
    });
    store("floating-window-widget.builtin.notepad", windowState);
    store("todoChecklist", { open: ["daily"] });
    store("todoChecklist:char1", { open: ["weekly"] });
    store("todoChecklist:char2", { open: ["monthly"] });
    store("floating-window-widget.builtin.todo", windowState);
    store("widgets.actionPin.latestPins", { sessionIds: ["1", "2"] });
    store("questPanel", { level: 60 });
  };

  const expectMigratedWidgets = () => {
    expect(readMiniBrowserFavorites()).toEqual([
      { url: "https://example.com", title: "Example" },
    ]);
    expect(readMiniBrowserWindowState()).toEqual(windowState);
    expect(readFcoinCalculatorRate()).toBe(200000000);
    expect(readNotepadState()).toEqual({
      files: [{ id: "1", content: "note" }],
      tabLayoutMode: "vertical",
    });
    expect(readNotepadWindowState()).toEqual(windowState);
    expect(readTodoState(null)).toEqual({ open: ["daily"] });
    expect(readTodoState("char1")).toEqual({ open: ["weekly"] });
    expect(readTodoState("char2")).toEqual({ open: ["monthly"] });
    expect(readTodoWindowState()).toEqual(windowState);
    expect(readActionPinsLatestPins()).toEqual(["1", "2"]);
    expect(readQuestlogState()).toEqual({ level: 60 });
  };

  it("keeps the data of every widget and removes the old keys", () => {
    storeLegacyWidgets();
    migratePublicWidgetStorage();
    expectMigratedWidgets();
    expect([...items.keys()].sort()).toEqual([
      "widget.actionPins",
      "widget.fcoinCalculator",
      "widget.miniBrowser",
      "widget.notepad",
      "widget.questlog",
      "widget.todo",
    ]);
  });

  it("changes nothing when it runs again", () => {
    storeLegacyWidgets();
    migratePublicWidgetStorage();
    const afterFirstRun = new Map(items);
    migratePublicWidgetStorage();
    expect(items).toEqual(afterFirstRun);
  });

  it("does not overwrite new data with old data", () => {
    store("widget.notepad", { files: [{ id: "new" }] });
    store("widget.builtin.notepad", { files: [{ id: "old" }] });
    migratePublicWidgetStorage();
    expect(stored("widget.notepad")).toEqual({ files: [{ id: "new" }] });
  });
});

describe("migrateFloatingSessionStorage", () => {
  it("keeps the old window position", () => {
    const legacyKey =
      "floating-window-widget.builtin.floating_session.session-1";
    store(legacyKey, windowState);
    expect(readFloatingSessionWindowState("1")).toEqual(windowState);
    expect(items.has(legacyKey)).toBe(false);
  });
});

describe("migrateActionPadStorage", () => {
  const rowsKey = "widget.builtin.action_padrows-1";
  const transparencyKey =
    "widget.builtin.action_padsession-1-background-transparency";
  const windowKey = "floating-window-widget.builtin.action_padsession-1";

  it("keeps rows, transparency and window and removes the old keys", () => {
    store(rowsKey, rows);
    items.set(transparencyKey, "40");
    store(windowKey, windowState);
    expect(readActionPadRows("1")).toEqual(rows);
    expect(readActionPadBackgroundTransparency("1")).toBe(40);
    expect(readActionPadWindowState("1")).toEqual(windowState);
    expect([...items.keys()]).toEqual(["widget.actionPad_1"]);
  });

  it("uses the default when no transparency was saved", () => {
    store(rowsKey, rows);
    expect(readActionPadBackgroundTransparency("1")).toBe(100);
  });

  it("keeps a saved transparency of 0", () => {
    store(rowsKey, rows);
    items.set(transparencyKey, "0");
    expect(readActionPadBackgroundTransparency("1")).toBe(0);
  });
});

describe("cleanup of action pads and pins", () => {
  beforeEach(() => {
    writeActionPadRows("1", rows);
    writeActionPadRows("2", rows);
    writeActionPinsLatestPins(["1", "2"]);
  });

  it("removes deleted sessions and actions", () => {
    const sessionActions = [{ sessionId: "1", actions: [{ id: "a1" }] }];
    cleanupActionPadStorage(sessionActions);
    cleanupActionPinsStorage(sessionActions);
    expect(readActionPadRows("1")).toEqual([
      { id: "row", name: "Buffs", actionIds: ["a1"] },
    ]);
    expect(readActionPadRows("2")).toEqual([]);
    expect(readActionPinsLatestPins()).toEqual(["1"]);
  });

  it("keeps everything when there are no session actions", () => {
    cleanupActionPadStorage([]);
    cleanupActionPinsStorage([]);
    expect(readActionPadRows("1")).toEqual(rows);
    expect(readActionPadRows("2")).toEqual(rows);
    expect(readActionPinsLatestPins()).toEqual(["1", "2"]);
  });
});
