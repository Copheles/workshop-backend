import { Prisma } from "../../../generated/prisma/client";

import { env } from "~/config/env";
import { prisma } from "~/db/client";
import { ConflictError } from "~/errors/http-errors";
import { jwtExpiresInToMs } from "~/features/auth/jwt";

export function superAdminPrincipalKey(username: string): string {
  return `superadmin:${username}`;
}

export function userPrincipalKey(userId: string): string {
  return `user:${userId}`;
}

async function purgeExpiredSessions(principalKey: string): Promise<void> {
  await prisma.authSession.deleteMany({
    where: {
      principalKey,
      expiresAt: { lte: new Date() },
    },
  });
}

async function countActiveSessions(principalKey: string): Promise<number> {
  return prisma.authSession.count({
    where: {
      principalKey,
      expiresAt: { gt: new Date() },
    },
  });
}

/**
 * Creates a session when under the device limit.
 * maxDevices null = unlimited (super admin).
 */
export async function createSessionWithinLimit(
  principalKey: string,
  maxDevices: number | null,
  userAgent?: string | null,
): Promise<string> {
  await purgeExpiredSessions(principalKey);

  if (maxDevices != null) {
    const activeCount = await countActiveSessions(principalKey);
    if (activeCount >= maxDevices) {
      throw new ConflictError(
        "Maximum active devices reached. Log out on another device first.",
      );
    }
  }

  const expiresAt = new Date(
    Date.now() + jwtExpiresInToMs(env.JWT_EXPIRES_IN),
  );

  try {
    const session = await prisma.authSession.create({
      data: { principalKey, expiresAt, userAgent: userAgent ?? null },
    });
    return session.id;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictError(
        "Maximum active devices reached. Log out on another device first.",
      );
    }
    throw error;
  }
}

export async function assertSessionActive(sid: string): Promise<boolean> {
  const session = await prisma.authSession.findUnique({ where: { id: sid } });
  if (!session) return false;

  if (session.expiresAt <= new Date()) {
    await prisma.authSession
      .delete({ where: { id: session.id } })
      .catch(() => undefined);
    return false;
  }

  return true;
}

export async function deleteSessionById(sid: string | undefined): Promise<void> {
  if (!sid) return;
  await prisma.authSession.deleteMany({ where: { id: sid } });
}
