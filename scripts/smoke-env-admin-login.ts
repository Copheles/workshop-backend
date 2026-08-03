import "dotenv/config";

import { env } from "../src/config/env";
import { loginWithCredentials } from "../src/features/auth/auth.service";
import { prisma } from "../src/db/client";

async function main() {
  const ok = await loginWithCredentials(
    env.ADMIN_USERNAME,
    env.ADMIN_PASSWORD,
    "smoke-test",
  );
  if (ok.user.role !== "superadmin" || ok.user.username !== env.ADMIN_USERNAME) {
    throw new Error("Env admin login did not return superadmin");
  }
  console.log("env admin login: ok");

  try {
    await loginWithCredentials("not-a-real-user", "wrong-password", "smoke-test");
    throw new Error("Non-env login should have failed");
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "Invalid username or password") {
      throw error;
    }
  }
  console.log("non-env login rejected: ok");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
