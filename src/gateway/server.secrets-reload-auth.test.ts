import fs from "node:fs/promises";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import {
  connectOk,
  connectReq,
  installGatewayTestHooks,
  rpcReq,
  startServerWithClient,
  testState,
  trackConnectChallengeNonce,
} from "./test-helpers.js";

installGatewayTestHooks({ scope: "suite" });

const SECRET_ENV = "OPENCLAW_TEST_GATEWAY_AUTH_TOKEN";

async function openOperatorSocket(port: number): Promise<WebSocket> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  trackConnectChallengeNonce(ws);
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
  return ws;
}

describe("gateway auth after SecretRef rotation", () => {
  let server: Awaited<ReturnType<typeof startServerWithClient>>["server"] | undefined;

  afterEach(async () => {
    await server?.close({ reason: "secrets reload auth test done" });
    server = undefined;
    delete process.env[SECRET_ENV];
  });

  it("rejects the previous bearer token after secrets.reload", async () => {
    process.env[SECRET_ENV] = "old-token";
    const configPath = process.env.OPENCLAW_CONFIG_PATH;
    if (!configPath) {
      throw new Error("OPENCLAW_CONFIG_PATH is not set");
    }
    await fs.writeFile(
      configPath,
      JSON.stringify(
        {
          secrets: {
            providers: {
              default: { source: "env" },
            },
          },
        },
        null,
        2,
      ),
      "utf-8",
    );
    testState.gatewayAuth = {
      mode: "token",
      token: { source: "env", provider: "default", id: SECRET_ENV },
    };

    const started = await startServerWithClient();
    server = started.server;
    await connectOk(started.ws, { token: "old-token" });

    process.env[SECRET_ENV] = "new-token";
    const reloaded = await rpcReq<{ warningCount: number }>(started.ws, "secrets.reload", {});
    expect(reloaded.ok).toBe(true);

    const stale = await openOperatorSocket(started.port);
    const staleRes = await connectReq(stale, { token: "old-token" });
    expect(staleRes.ok).toBe(false);
    stale.close();

    const rotated = await openOperatorSocket(started.port);
    const rotatedRes = await connectReq(rotated, { token: "new-token" });
    expect(rotatedRes.ok).toBe(true);
    rotated.close();
  });
});
