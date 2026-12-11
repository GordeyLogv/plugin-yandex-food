import type { Plugin } from "./plugin.js";

import { container, TOKENS } from "./di";

async function main(): Promise<void> {
  const plugin = container.get<Plugin>(TOKENS.Plugin);
  await plugin.run(process.argv.slice(2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
