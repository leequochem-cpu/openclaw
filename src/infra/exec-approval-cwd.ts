import fs from "node:fs";
import path from "node:path";

/**
 * Directory identity for a durable allow-always grant.
 * Missing paths, files, and unreadable directories fail closed.
 */
export function canonicalizeApprovalCwd(cwd: string | null | undefined): string | null {
  const trimmed = cwd?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const resolved = path.resolve(trimmed);
    const stat = fs.statSync(resolved);
    if (!stat.isDirectory()) {
      return null;
    }
    return fs.realpathSync(resolved);
  } catch {
    return null;
  }
}
