import * as path from "node:path";
import type { WebPreferences } from "electron";

export function lockWebviewPreferences(
  webPreferences: WebPreferences,
  allowedPreload: string,
): void {
  if (
    webPreferences.preload &&
    path.resolve(webPreferences.preload) !== path.resolve(allowedPreload)
  ) {
    delete webPreferences.preload;
  }
  webPreferences.nodeIntegration = false;
  webPreferences.contextIsolation = true;
  webPreferences.sandbox = true;
}
