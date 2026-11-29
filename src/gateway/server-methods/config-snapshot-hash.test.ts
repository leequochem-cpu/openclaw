import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { REDACTED_SENTINEL } from "../../config/redact-snapshot.js";
import type { ConfigFileSnapshot } from "../../config/types.openclaw.js";
import { redactConfigGetSnapshotForClient } from "./config.js";

function hashRaw(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function makeSnapshot(config: ConfigFileSnapshot["config"], raw: string): ConfigFileSnapshot {
  return {
    path: "/tmp/openclaw.json",
    exists: true,
    raw,
    parsed: config,
    resolved: config,
    valid: true,
    config,
    hash: hashRaw(raw),
    issues: [],
    warnings: [],
    legacyIssues: [],
  };
}

describe("redactConfigGetSnapshotForClient", () => {
  const password = "hunter2-gateway-secret";
  const config = {
    gateway: { auth: { mode: "password", password } },
  } as ConfigFileSnapshot["config"];
  const raw = JSON.stringify(config);
  const snapshot = makeSnapshot(config, raw);

  it("omits the raw-file hash for callers who cannot write config", () => {
    for (const scopes of [undefined, ["operator.read"], ["operator.write"]]) {
      const result = redactConfigGetSnapshotForClient(snapshot, undefined, scopes);
      expect(result.hash).toBeUndefined();
      expect(result.raw).toContain(REDACTED_SENTINEL);
      expect(result.raw).not.toContain(password);
      const restored = result.raw?.split(REDACTED_SENTINEL).join(password) ?? "";
      expect(hashRaw(restored)).toBe(snapshot.hash);
    }
  });

  it("keeps the hash for operator.admin config writes", () => {
    const result = redactConfigGetSnapshotForClient(snapshot, undefined, [
      "operator.read",
      "operator.write",
      "operator.admin",
    ]);
    expect(result.hash).toBe(snapshot.hash);
    expect(result.raw).not.toContain(password);
  });
});
