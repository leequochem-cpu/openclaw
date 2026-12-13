import { vi } from "vitest";

vi.mock("node:dns/promises", async () => {
  const actual = await vi.importActual<typeof import("node:dns/promises")>("node:dns/promises");
  return {
    ...actual,
    lookup: vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]),
  };
});

vi.mock("./accounts.js", async () => {
  const { createBlueBubblesAccountsMockModule } = await import("./test-harness.js");
  return createBlueBubblesAccountsMockModule();
});

vi.mock("./probe.js", async () => {
  const { createBlueBubblesProbeMockModule } = await import("./test-harness.js");
  return createBlueBubblesProbeMockModule();
});
