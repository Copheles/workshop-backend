import { env } from "~/config/env";
import { createApp } from "~/app";

async function main() {
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`Server listening on port ${env.PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
