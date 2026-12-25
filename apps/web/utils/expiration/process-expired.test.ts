import { beforeEach, describe, expect, it, vi } from "vitest";
import prisma from "@/utils/__mocks__/prisma";
import { archiveThread } from "@/utils/gmail/label";
import { createScopedLogger } from "@/utils/logger";
import { createEmailProvider } from "@/utils/email/provider";
import { cleanupExpiredEmails } from "./process-expired";

vi.mock("server-only", () => ({}));
vi.mock("@/utils/prisma");
vi.mock("@/utils/email/provider");
vi.mock("@inboxzero/tinybird", () => ({
  publishArchive: vi.fn().mockResolvedValue(undefined),
}));

const logger = createScopedLogger("test");
const modifyThread = vi.fn();

describe("cleanupExpiredEmails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    modifyThread.mockResolvedValue({ data: {} });

    prisma.emailExpirationSettings.findMany.mockResolvedValue([
      {
        emailAccountId: "account-1",
        applyLabel: false,
        emailAccount: { email: "user@example.com" },
      },
    ] as any);
    prisma.emailMessage.findMany.mockResolvedValue([
      getExpiredEmail("1"),
      getExpiredEmail("2"),
    ] as any);

    // Runs the real archiveThread so errors have the shape Gmail calls produce.
    vi.mocked(createEmailProvider).mockResolvedValue({
      archiveThreadWithLabel: (threadId: string, ownerEmail: string) =>
        archiveThread({
          gmail: { users: { threads: { modify: modifyThread } } } as any,
          threadId,
          ownerEmail,
          actionSource: "user",
        }),
    } as any);
  });

  it("archives expired emails and logs them", async () => {
    const result = await cleanupExpiredEmails(logger);

    expect(result).toEqual({ totalArchived: 2, totalErrors: 0 });
    expect(prisma.expiredEmailLog.create).toHaveBeenCalledTimes(2);
  });

  it("stops retrying a thread that Gmail no longer has", async () => {
    modifyThread.mockRejectedValueOnce(
      getGmailError(404, "Requested entity was not found."),
    );

    const result = await cleanupExpiredEmails(logger);

    expect(prisma.emailMessage.update).toHaveBeenCalledWith({
      where: { id: "email-1" },
      data: { inbox: false, expiredAt: expect.any(Date) },
    });
    // Nothing was archived, so the audit log only has the other email.
    expect(prisma.expiredEmailLog.create).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ totalArchived: 1, totalErrors: 0 });
  });

  it("leaves other failures to be retried on the next run", async () => {
    modifyThread.mockRejectedValueOnce(getGmailError(401, "Invalid grant"));

    const result = await cleanupExpiredEmails(logger);

    expect(prisma.emailMessage.update).toHaveBeenCalledTimes(1);
    expect(prisma.emailMessage.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "email-2" } }),
    );
    expect(result).toEqual({ totalArchived: 1, totalErrors: 1 });
  });
});

function getExpiredEmail(id: string) {
  return {
    id: `email-${id}`,
    messageId: `message-${id}`,
    threadId: `thread-${id}`,
    from: "sender@example.com",
    expiresAt: new Date("2026-01-01"),
    expirationReason: null,
  };
}

function getGmailError(status: number, message: string) {
  return Object.assign(new Error(message), {
    status,
    errors: [{ message, reason: status === 404 ? "notFound" : "authError" }],
  });
}
