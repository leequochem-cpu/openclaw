import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listMatrixDirectoryGroupsLive, listMatrixDirectoryPeersLive } from "./directory-live.js";
import { resolveMatrixAuth } from "./matrix/client.js";

const dnsState = vi.hoisted(() => ({
  address: "93.184.216.34",
}));

vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: dnsState.address, family: 4 }],
}));

vi.mock("./matrix/client.js", () => ({
  resolveMatrixAuth: vi.fn(),
}));

describe("matrix directory live", () => {
  const cfg = { channels: { matrix: {} } };

  beforeEach(() => {
    dnsState.address = "93.184.216.34";
    vi.mocked(resolveMatrixAuth).mockReset();
    vi.mocked(resolveMatrixAuth).mockResolvedValue({
      homeserver: "https://matrix.example.org",
      userId: "@bot:example.org",
      accessToken: "test-token",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ results: [] }),
        text: async () => "",
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("passes accountId to peer directory auth resolution", async () => {
    await listMatrixDirectoryPeersLive({
      cfg,
      accountId: "assistant",
      query: "alice",
      limit: 10,
    });

    expect(resolveMatrixAuth).toHaveBeenCalledWith({ cfg, accountId: "assistant" });
  });

  it("passes accountId to group directory auth resolution", async () => {
    await listMatrixDirectoryGroupsLive({
      cfg,
      accountId: "assistant",
      query: "!room:example.org",
      limit: 10,
    });

    expect(resolveMatrixAuth).toHaveBeenCalledWith({ cfg, accountId: "assistant" });
  });

  it("returns no peer results for empty query without resolving auth", async () => {
    const result = await listMatrixDirectoryPeersLive({
      cfg,
      query: "   ",
    });

    expect(result).toEqual([]);
    expect(resolveMatrixAuth).not.toHaveBeenCalled();
  });

  it("returns no group results for empty query without resolving auth", async () => {
    const result = await listMatrixDirectoryGroupsLive({
      cfg,
      query: "",
    });

    expect(result).toEqual([]);
    expect(resolveMatrixAuth).not.toHaveBeenCalled();
  });

  it("preserves original casing for room IDs without :server suffix", async () => {
    const mixedCaseId = "!EonMPPbOuhntHEHgZ2dnBO-c_EglMaXlIh2kdo8cgiA";
    const result = await listMatrixDirectoryGroupsLive({
      cfg,
      query: mixedCaseId,
    });

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(mixedCaseId);
  });

  it("does not send the access token when a public homeserver resolves to link-local", async () => {
    dnsState.address = "169.254.169.254";
    const fetchMock = vi.mocked(fetch);

    await expect(
      listMatrixDirectoryPeersLive({
        cfg,
        query: "alice",
      }),
    ).rejects.toThrow(/Blocked/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not follow a public homeserver redirect onto a link-local address", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      listMatrixDirectoryPeersLive({
        cfg,
        query: "alice",
      }),
    ).rejects.toThrow(/Blocked/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toContain("https://matrix.example.org/");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-token");
    expect(calledUrl).not.toContain("169.254.169.254");
  });

  it("still queries an explicit private homeserver", async () => {
    vi.mocked(resolveMatrixAuth).mockResolvedValue({
      homeserver: "http://192.168.1.20:8008",
      userId: "@bot:example.org",
      accessToken: "test-token",
    });
    const fetchMock = vi.mocked(fetch);

    const result = await listMatrixDirectoryPeersLive({
      cfg,
      query: "alice",
    });

    expect(result).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toContain("http://192.168.1.20:8008/_matrix/client/v3/user_directory/search");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-token");
  });
});
