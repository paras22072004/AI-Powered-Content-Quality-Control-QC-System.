import fs from 'node:fs/promises';
import path from 'node:path';

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function safeRemove(targetPath: string): Promise<void> {
  try {
    await fs.rm(targetPath, { recursive: true, force: true });
  } catch {
    // non-fatal cleanup error
  }
}

export async function cleanupOldFiles(dirPath: string, retentionHours: number): Promise<number> {
  let removed = 0;
  const maxAgeMs = retentionHours * 3600 * 1000;
  const now = Date.now();

  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      try {
        const stat = await fs.stat(full);
        if (now - stat.mtimeMs > maxAgeMs) {
          await fs.rm(full, { recursive: true, force: true });
          removed += 1;
        }
      } catch {
        // skip
      }
    }
  } catch {
    // directory may not exist yet
  }
  return removed;
}
