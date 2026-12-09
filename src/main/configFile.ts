import * as fs from "node:fs";
import * as path from "node:path";

export function readConfigFile(
  filePath: string,
): Record<string, unknown> | null {
  if (!fs.existsSync(filePath)) return null;

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return parsed;
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
  }

  const { dir, name, ext } = path.parse(filePath);
  const backupPath = path.join(dir, `${name}.broken-${Date.now()}${ext}`);
  fs.renameSync(filePath, backupPath);
  console.warn(
    `Config file was broken, moved it to ${backupPath} and starting with defaults`,
  );
  return null;
}

export function writeConfigFile(filePath: string, data: unknown): void {
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2));
  fs.renameSync(tempPath, filePath);
}
