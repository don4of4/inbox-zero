import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importActual) => ({
  ...(await importActual<typeof import("next/server")>()),
  after: vi.fn(),
}));
vi.mock("@/env", () => ({
  env: { NODE_ENV: "test", GOOGLE_PUBSUB_VERIFICATION_TOKEN: "expected-token" },
}));
vi.mock("@/utils/auth", () => ({ auth: vi.fn() }));
vi.mock("@/utils/prisma");
vi.mock("@/app/api/google/webhook/process-history", () => ({
  processHistoryForUser: vi.fn(),
}));

describe("Google webhook", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects a wrong token without writing it to the logs", async () => {
    const logSpies = (["log", "warn", "error"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );

    const response = await POST(
      new NextRequest(
        "http://localhost/api/google/webhook?token=presented-token",
        { method: "POST" },
      ),
      { params: Promise.resolve({}) },
    );

    const logged = logSpies.flatMap((spy) => spy.mock.calls.flat()).join(" ");
    expect(response.status).toBe(403);
    expect(logged).toContain("Invalid verification token");
    expect(logged).not.toContain("presented-token");
  });
});
