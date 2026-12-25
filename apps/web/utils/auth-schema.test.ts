import { expect, it, vi } from "vitest";
import { betterAuthConfig } from "@/utils/auth";

vi.mock("server-only", () => ({}));

// better-auth rejects every request, including /login, when the Prisma schema
// lacks a column it expects, and nothing else notices before runtime.
it("Prisma schema has every column better-auth needs", async () => {
  const response = await betterAuthConfig.handler(
    new Request("http://localhost:3000/api/auth/ok"),
  );

  expect(response.status).toBe(200);
});
